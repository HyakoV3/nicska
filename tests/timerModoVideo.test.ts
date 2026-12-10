import { describe, expect, it, vi } from "vitest";
import type { VideoLike } from "../src/lib/timer";
import { timerPadrao } from "../src/lib/preferencias";
import { MICROFONE, montar, nl } from "./timerFalsos";

// O Timer no modo vídeo (V1b e V1c): o gravador de vídeo falso liga e para junto com a escuta. Os falsos estão em tests/timerFalsos.ts.

describe("Timer: modo vídeo (V1b)", () => {
  const VIDEO = { camera: "traseira" as const, qualidade: { altura: 720 as const, fps: 30 as const } };
  const falso = (motivo: Awaited<ReturnType<VideoLike["iniciar"]>> = null) => ({
    iniciar: vi.fn(async (_p: Parameters<VideoLike["iniciar"]>[0]) => motivo),
    parar: vi.fn(async () => {}),
    cancelar: vi.fn(async () => {}),
  });

  it("o vídeo nasce com o id da tentativa e o áudio do microfone, depois do microfone; para junto no fim; o resultado leva o id", async () => {
    const video = falso();
    const { t, r, escuta, evento } = montar({ sorteio: 0, video });
    await t.iniciar(timerPadrao(), VIDEO);
    await nl();
    expect(video.iniciar).toHaveBeenCalledWith({ id: "t1", audio: MICROFONE, ...VIDEO });
    expect(escuta.iniciar.mock.invocationCallOrder[0]).toBeLessThan(video.iniciar.mock.invocationCallOrder[0]);
    expect(t.instantaneo.estado).toBe("atraso");
    expect(t.instantaneo.semVideo).toBeUndefined();
    await r.avancar(1000);
    evento("apito", 11.02);
    evento("disparo", 12);
    await t.parar();
    expect(video.parar).toHaveBeenCalledTimes(1);
    expect(t.instantaneo.resultado!.id).toBe("t1");
    expect(t.instantaneo.resultado!.disparosMs).toEqual([980]); // o zero e as medições seguem só pelo áudio
  });

  it("a parada do vídeo rejeita: o áudio segue e a tentativa vira resultado em vez de travar", async () => {
    const video = { ...falso(), parar: vi.fn(async () => Promise.reject(new Error("falha ao parar"))) };
    const { t, r, evento } = montar({ sorteio: 0, video });
    await t.iniciar(timerPadrao(), VIDEO);
    await nl();
    await r.avancar(1000);
    evento("apito", 11.02);
    evento("disparo", 12);
    await t.parar();
    expect(t.instantaneo.estado).toBe("resultado");
    expect(t.instantaneo.resultado!.disparosMs).toEqual([980]);
  });

  it("câmera negada: a tentativa segue só com áudio e o instantâneo diz por quê", async () => {
    const video = falso("negada");
    const { t, apito } = montar({ video });
    await t.iniciar(timerPadrao(), VIDEO);
    await nl();
    expect(t.instantaneo.semVideo).toBe("negada");
    expect(t.instantaneo.estado).toBe("atraso");
    expect(apito.agendar).toHaveBeenCalled();
  });

  it("sem opções de vídeo (modo só áudio) a câmera não abre, mas um vídeo anterior não salvo é descartado", async () => {
    const video = falso();
    const { t } = montar({ video });
    await t.iniciar(timerPadrao());
    expect(video.iniciar).not.toHaveBeenCalled();
    expect(video.cancelar).toHaveBeenCalled();
  });

  it("cancelar, erro ou descartar o resultado chamam o cancelar do vídeo (que apaga o não salvo)", async () => {
    const video = falso();
    const { t } = montar({ video });
    await t.iniciar(timerPadrao(), VIDEO);
    video.cancelar.mockClear();
    t.cancelar();
    expect(video.cancelar).toHaveBeenCalledTimes(1);
  });

  it("cancelada enquanto a câmera abria: não arma o apito", async () => {
    let abrir!: (m: null) => void;
    const video = { ...falso(), iniciar: vi.fn(() => new Promise<null>((ok) => (abrir = ok))) };
    const { t, apito } = montar({ video });
    const p = t.iniciar(timerPadrao(), VIDEO);
    await nl();
    t.cancelar();
    abrir(null);
    await p;
    await nl();
    expect(apito.agendar).not.toHaveBeenCalled();
    expect(t.instantaneo.estado).toBe("parado");
  });
});

describe("Timer: modo vídeo (V1c)", () => {
  it("passa ao vídeo quando o áudio começou a gravar (para o alinhamento) e o fluxo da prévia", async () => {
    const video = { iniciar: vi.fn(async (_p: Parameters<VideoLike["iniciar"]>[0]) => null), parar: vi.fn(async () => {}), cancelar: vi.fn(async () => {}) };
    const { t, escuta } = montar({ sorteio: 0, video });
    Object.assign(escuta, { inicioDaGravacaoMs: 1234.5 });
    const previa = { previa: true } as unknown as MediaStream;
    await t.iniciar(timerPadrao(), { camera: "frontal", qualidade: { altura: 720, fps: 30 }, fluxoDaPrevia: () => previa });
    await nl();
    expect(video.iniciar).toHaveBeenCalledWith(expect.objectContaining({ id: "t1", inicioDoAudioMs: 1234.5, fluxoDaPrevia: expect.any(Function), camera: "frontal" }));
  });
});
