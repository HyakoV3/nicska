import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "svelte/server";
import DiagnosticoDaCamera from "../src/lib/DiagnosticoDaCamera.svelte";
import { medirQuadrosDaTrilha } from "../src/lib/video/cameraTrilha";
import { esperarPrimeiroQuadro } from "../src/lib/video/cameraPrevia";
import { medirComGravacao } from "../src/lib/video/cameraGravacao";
import { rodarDiagnostico } from "../src/lib/video/cameraDiagnostico";
import { executarTeste } from "../src/lib/video/cameraTeste";
import type { PedidoDeTeste } from "../src/lib/video/cameraEstrategias";

// Os dublês do ciclo de vida do diagnóstico da câmera (R1 a R5 e R15): nada de câmera, faixa, MediaRecorder ou VideoFrame fica aberto ao cancelar ou concluir.

const PEDIDO = { id: "a", largura: 1280, altura: 720, fps: 60, estrategia: "ideal", gravador: false } as unknown as PedidoDeTeste;

type Quadro = { close: ReturnType<typeof vi.fn>; timestamp: number };
const quadro = (timestamp: number): Quadro => ({ close: vi.fn(), timestamp });

const fluxoCom = () => {
  const parar = vi.fn();
  const trilha = { stop: parar };
  return { parar, fluxo: { getTracks: () => [trilha], getVideoTracks: () => [trilha] } as unknown as MediaStream };
};

const videoFalso = (comRvfc = true) => {
  const video = new EventTarget() as EventTarget & Record<string, unknown>;
  const ouvintes = new Set<unknown>();
  const adicionar = video.addEventListener.bind(video);
  const remover = video.removeEventListener.bind(video);
  video.addEventListener = ((t: string, f: EventListenerOrEventListenerObject) => (ouvintes.add(f), adicionar(t, f))) as typeof video.addEventListener;
  video.removeEventListener = ((t: string, f: EventListenerOrEventListenerObject) => (ouvintes.delete(f), remover(t, f))) as typeof video.removeEventListener;
  video.play = () => Promise.resolve();
  video.srcObject = null;
  if (comRvfc) {
    video.requestVideoFrameCallback = vi.fn(() => 7);
    video.cancelVideoFrameCallback = vi.fn();
  }
  return { video: video as unknown as HTMLVideoElement, ouvintes, bruto: video };
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("R2: o VideoFrame que chega depois do fim é fechado", () => {
  it("a leitura pendente que resolve depois do abort fecha o quadro", async () => {
    const tardio = quadro(0);
    let entregar: (v: { done: boolean; value?: Quadro }) => void = () => {};
    const leitor = { read: vi.fn(() => new Promise<{ done: boolean; value?: Quadro }>((ok) => (entregar = ok))), cancel: vi.fn(() => Promise.resolve()) };
    vi.stubGlobal("MediaStreamTrackProcessor", class { readable = { getReader: () => leitor }; });
    const ctrl = new AbortController();
    const { fluxo } = fluxoCom();
    const medida = medirQuadrosDaTrilha({ fluxo, ms: 1000, limiarMs: 33, signal: ctrl.signal });
    ctrl.abort();
    await medida;
    entregar({ done: false, value: tardio });
    await new Promise((ok) => setTimeout(ok, 0));
    expect(tardio.close).toHaveBeenCalledTimes(1);
    expect(leitor.cancel).toHaveBeenCalled();
  });
});

describe("R15: o instante vem do timestamp do quadro", () => {
  it("quadros lidos de uma vez, mas espaçados 16,67 ms no timestamp, não viram intervalos ~0", async () => {
    const quadros = Array.from({ length: 9 }, (_, i) => quadro(Math.round((i * 1e6) / 60)));
    const leitor = {
      read: vi.fn(() => Promise.resolve(quadros.length ? { done: false, value: quadros.shift() } : { done: true })),
      cancel: vi.fn(() => Promise.resolve()),
    };
    vi.stubGlobal("MediaStreamTrackProcessor", class { readable = { getReader: () => leitor }; });
    const { fluxo } = fluxoCom();
    const r = await medirQuadrosDaTrilha({ fluxo, ms: 100, limiarMs: 33 });
    expect(r?.p50Ms).toBeCloseTo(16.67, 1);
    expect(r?.maxMs).toBeLessThan(17);
    expect(r?.lentos).toBe(0);
  });
});

describe("R3 e R4: a espera do primeiro quadro", () => {
  it("sem requestVideoFrameCallback, o loadeddata resolve (antes lançava TypeError)", async () => {
    const { video, bruto } = videoFalso(false);
    const espera = esperarPrimeiroQuadro(video);
    (bruto as EventTarget).dispatchEvent(new Event("loadeddata"));
    await expect(espera).resolves.toBe(true);
  });
  it("no prazo de 4 s, remove o loadeddata e cancela o callback do rVFC", async () => {
    vi.useFakeTimers();
    const { video, ouvintes, bruto } = videoFalso();
    const espera = esperarPrimeiroQuadro(video);
    await vi.advanceTimersByTimeAsync(4000);
    await expect(espera).resolves.toBe(false);
    expect(ouvintes.size).toBe(0);
    expect(bruto.cancelVideoFrameCallback).toHaveBeenCalledWith(7);
  });
  it("o abort resolve na hora e também limpa", async () => {
    const { video, ouvintes } = videoFalso();
    const ctrl = new AbortController();
    const espera = esperarPrimeiroQuadro(video, ctrl.signal);
    ctrl.abort();
    await expect(espera).resolves.toBe(false);
    expect(ouvintes.size).toBe(0);
  });
});

describe("R5: pararGravador não lança nem trava", () => {
  const gravadorFalso = (estado: string) => {
    const g = { state: estado, stop: vi.fn(() => { throw new Error("InvalidStateError"); }), start: vi.fn(), ondataavailable: null as unknown, onstop: null as unknown, onerror: null as unknown };
    vi.stubGlobal("MediaRecorder", Object.assign(function () { return g; }, { isTypeSupported: () => true }));
    return g;
  };
  const pedidoGravando = { ...PEDIDO, gravador: true } as PedidoDeTeste;

  it("gravador já inativo: não chama stop() e a medição feita é mantida", async () => {
    const g = gravadorFalso("inactive");
    const r = await medirComGravacao({ pedido: pedidoGravando, fluxo: {} as MediaStream }, () => Promise.resolve({ video: null, trilha: null }));
    expect(g.stop).not.toHaveBeenCalled();
    expect(r.medida).toEqual({ video: null, trilha: null });
  });
  it("onstop que nunca vem: segue depois de 3 s", async () => {
    vi.useFakeTimers();
    const g = gravadorFalso("recording");
    g.stop = vi.fn();
    const r = medirComGravacao({ pedido: pedidoGravando, fluxo: {} as MediaStream }, () => Promise.resolve({ video: null, trilha: null }));
    await vi.advanceTimersByTimeAsync(3000);
    await expect(r).resolves.toMatchObject({ gravacao: null });
    expect(g.stop).toHaveBeenCalled();
  });
});

describe("R1: cancelamento da varredura", () => {
  beforeEach(() => {
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: vi.fn() } });
  });

  it("executarTeste cancelado solta a câmera, desliga o <video> e rejeita", async () => {
    const { fluxo, parar } = fluxoCom();
    (navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>).mockResolvedValue(fluxo);
    const { video } = videoFalso();
    const ctrl = new AbortController();
    const feito = executarTeste({ pedido: PEDIDO, video, duracaoMs: 2000, signal: ctrl.signal });
    ctrl.abort();
    await expect(feito).rejects.toBeDefined();
    expect(parar).toHaveBeenCalled();
    expect(video.srcObject).toBeNull();
  });

  it("rodarDiagnostico para entre pedidos, sem abrir a câmera de novo", async () => {
    const { fluxo, parar } = fluxoCom();
    const abrir = navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>;
    abrir.mockResolvedValue(fluxo);
    const { video } = videoFalso();
    const ctrl = new AbortController();
    const progresso = vi.fn(() => ctrl.abort());
    await expect(rodarDiagnostico({ roteiro: "rapido", camera: "traseira", duracaoMs: 2000, video, signal: ctrl.signal }, progresso)).rejects.toBeDefined();
    expect(abrir.mock.calls.length).toBeLessThanOrEqual(1);
    expect(abrir.mock.calls.length).toBe(parar.mock.calls.length);
  });

  it("sem cancelar, executarTeste continua devolvendo erro em vez de lançar", async () => {
    (navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>).mockRejectedValue(new Error("negado"));
    const { video } = videoFalso();
    const r = await executarTeste({ pedido: PEDIDO, video, duracaoMs: 2000 });
    expect(r.ok).toBe(false);
    expect(r.erro).toContain("negado");
  });
});

describe("a tela do diagnóstico", () => {
  it("só mostra o Cancelar durante a varredura (parada, não há botão)", () => {
    const { body } = render(DiagnosticoDaCamera);
    expect(body).toContain('class="botao primario"');
    expect(body).not.toContain("Cancelar");
  });
});
