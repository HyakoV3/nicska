// A8: o medidor de quadros entregues não fica preso ao <video> do começo da medição (a prévia abre depois, ou o `{#if fluxo}` recria o elemento).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { depsDoNavegador } from "../src/lib/video/desempenhoNavegador";
import { observarReligando, type VideoObservavel } from "../src/lib/video/desempenhoReligar";
import { MedidorDeDesempenho, ambienteDoAparelho, type ContextoDoRelatorio, type DepsDoMedidor } from "../src/lib/video/desempenho";
import { laboratorioPadrao, overlayPadrao } from "../src/lib/preferencias";

/** Um <video> de mentira: guarda os callbacks pedidos e entrega um quadro a quem está pendente. */
class VideoFalso implements VideoObservavel {
  pendentes = new Map<number, (agora: number, meta: { mediaTime?: number }) => void>();
  cancelados: number[] = [];
  private proximo = 1;
  constructor(public srcObject: unknown = {}) {}
  requestVideoFrameCallback(cb: (agora: number, meta: { mediaTime?: number }) => void): number {
    const id = this.proximo++;
    this.pendentes.set(id, cb);
    return id;
  }
  cancelVideoFrameCallback(id: number): void {
    this.cancelados.push(id);
    this.pendentes.delete(id);
  }
  /** Entrega um quadro: cada callback pendente roda uma vez (e pede o próximo). */
  quadro(agora: number, mediaTime?: number): void {
    const cbs = [...this.pendentes.values()];
    this.pendentes.clear();
    cbs.forEach((cb) => cb(agora, { mediaTime }));
  }
}

function vigiaManual() {
  let verificar: (() => void) | null = null;
  let parado = false;
  return {
    vigiar: (f: () => void) => ((verificar = f), () => void (parado = true)),
    conferir: () => verificar?.(),
    parado: () => parado,
  };
}

describe("observarReligando", () => {
  it("a prévia que abre depois do começo passa a contar, e a ligação tardia é avisada", () => {
    let atual: VideoFalso | null = null;
    const vigia = vigiaManual();
    const chegou: number[] = [];
    let trocas = 0;
    observarReligando({ video: () => atual, vigiar: vigia.vigiar }, { quadro: (ms) => chegou.push(ms), aoTrocar: () => trocas++ });
    atual = new VideoFalso();
    atual.quadro(1); // ainda não religou: não conta
    vigia.conferir();
    atual.quadro(2);
    atual.quadro(3);
    expect(chegou).toEqual([2, 3]);
    expect(trocas).toBe(1);
  });
  it("o <video> recriado: solta o velho, liga no novo; o mesmo elemento com outro fluxo também religa", () => {
    const a = new VideoFalso();
    let atual: VideoFalso = a;
    const vigia = vigiaManual();
    const chegou: [number, number | null][] = [];
    let trocas = 0;
    observarReligando({ video: () => atual, vigiar: vigia.vigiar }, { quadro: (ms, mt) => chegou.push([ms, mt]), aoTrocar: () => trocas++ });
    a.quadro(1, 0.5);
    vigia.conferir(); // nada mudou
    expect(trocas).toBe(0);
    const b = new VideoFalso();
    atual = b;
    vigia.conferir();
    expect(a.pendentes.size).toBe(0);
    a.quadro(2); // o velho não conta mais
    b.quadro(3);
    b.srcObject = {};
    vigia.conferir();
    expect(b.pendentes.size).toBe(1);
    b.quadro(4);
    expect(chegou).toEqual([[1, 0.5], [3, null], [4, null]]);
    expect(trocas).toBe(2);
  });
  it("parar solta o callback pendente e o vigia; a prévia que some e volta no mesmo elemento e fluxo religa sem contar troca", () => {
    const a = new VideoFalso();
    let atual: VideoFalso | null = a;
    const vigia = vigiaManual();
    let n = 0;
    let trocas = 0;
    const vinculos: boolean[] = [];
    const parar = observarReligando({ video: () => atual, vigiar: vigia.vigiar }, { quadro: () => n++, aoTrocar: () => trocas++, aoVincular: (l) => vinculos.push(l) });
    atual = null;
    vigia.conferir();
    expect(a.pendentes.size).toBe(0);
    atual = a;
    vigia.conferir();
    a.quadro(1);
    parar();
    a.quadro(2);
    expect(n).toBe(1);
    expect(trocas).toBe(0);
    expect(vinculos).toEqual([false, true]);
    expect(vigia.parado()).toBe(true);
    expect(a.pendentes.size).toBe(0);
  });
  it("a prévia sem imagem (srcObject nulo no mesmo <video>) fica sem vínculo e não é troca; começar sem <video> avisa já", () => {
    const fluxo = {};
    const a = new VideoFalso(fluxo);
    let atual: VideoFalso | null = null;
    const vigia = vigiaManual();
    let trocas = 0;
    const vinculos: boolean[] = [];
    observarReligando({ video: () => atual, vigiar: vigia.vigiar }, { quadro: () => {}, aoTrocar: () => trocas++, aoVincular: (l) => vinculos.push(l) });
    expect(vinculos).toEqual([false]);
    atual = a;
    vigia.conferir(); // abriu depois do começo: troca
    a.srcObject = null;
    vigia.conferir();
    expect(a.pendentes.size).toBe(0);
    a.srcObject = fluxo;
    vigia.conferir(); // a imagem voltou: mesmo elemento e fluxo
    expect(vinculos).toEqual([false, true, false, true]);
    expect(trocas).toBe(1);
  });
});

describe("depsDoNavegador: quadros entregues (A8)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("HTMLVideoElement", class { requestVideoFrameCallback() { return 0; } });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  it("sem <video> no começo, a medição não sai nula: liga quando a prévia abre", () => {
    let atual: VideoFalso | null = null;
    const d = depsDoNavegador({ video: () => atual as unknown as HTMLVideoElement | null, fluxo: () => null });
    const chegou: number[] = [];
    let trocas = 0;
    const parar = d.observarQuadrosEntregues!((ms) => chegou.push(ms), { aoTrocar: () => trocas++ });
    expect(parar).not.toBeNull();
    atual = new VideoFalso();
    vi.advanceTimersByTime(1000);
    atual.quadro(10);
    expect(chegou).toEqual([10]);
    expect(trocas).toBe(1);
    parar!();
  });
  it("sem requestVideoFrameCallback no navegador, nulo", () => {
    vi.stubGlobal("HTMLVideoElement", class {});
    const d = depsDoNavegador({ video: () => null, fluxo: () => null });
    expect(d.observarQuadrosEntregues!(() => {})).toBeNull();
  });
});

const contexto = (): ContextoDoRelatorio => ({
  app: "teste",
  ambiente: ambienteDoAparelho({}),
  qualidadePedida: { altura: 720, fps: 30 },
  cameraPedida: "traseira",
  overlay: overlayPadrao(),
  laboratorio: laboratorioPadrao(),
});

describe("o relatório anota as trocas do <video>", () => {
  it("conta as religações e não mede o intervalo que cruza a troca", () => {
    let agora = 0;
    let cb: (ms: number, mt: number | null) => void = () => {};
    let trocou: () => void = () => {};
    const deps: DepsDoMedidor = {
      pedirQuadro: () => 1,
      cancelarQuadro: () => {},
      agora: () => agora,
      agoraIso: () => "2026-12-09T10:00:00.000Z",
      observarQuadrosEntregues: (f, a) => ((cb = f), (trocou = a?.aoTrocar ?? (() => {})), () => {}),
    };
    const m = new MedidorDeDesempenho(deps);
    m.iniciar(contexto());
    cb(0, 1.0);
    cb(33, 1.033);
    trocou();
    cb(2000, 0.0); // fluxo novo: mediaTime recomeça; sem a troca, o intervalo sairia de 1967 ms
    cb(2033, 0.033);
    agora = 3000;
    const r = m.parar()!;
    expect(r.cameraEntregue!.trocasDoVideo).toBe(1);
    expect(r.cameraEntregue!.standby).toMatchObject({ n: 4, lentos: 0 });
    expect(r.cameraEntregue!.standby.maxMs).toBeLessThan(40);
  });
  it("sem troca, zero", () => {
    let cb: (ms: number, mt: number | null) => void = () => {};
    const m = new MedidorDeDesempenho({ pedirQuadro: () => 1, cancelarQuadro: () => {}, agora: () => 0, agoraIso: () => "x", observarQuadrosEntregues: (f) => ((cb = f), () => {}) });
    m.iniciar(contexto());
    cb(0, null);
    expect(m.parar()!.cameraEntregue!.trocasDoVideo).toBe(0);
  });
  it("o tempo sem <video> fica fora da duração: a prévia que abre na metade da fase dá o fps do tempo ligado", () => {
    let agora = 0;
    let cb: (ms: number, mt: number | null) => void = () => {};
    let vincular: (l: boolean) => void = () => {};
    const m = new MedidorDeDesempenho({
      pedirQuadro: () => 1, cancelarQuadro: () => {}, agora: () => agora, agoraIso: () => "x",
      observarQuadrosEntregues: (f, a) => ((cb = f), (vincular = a!.aoVincular!), vincular(false), () => {}),
    });
    m.iniciar(contexto());
    agora = 5000;
    vincular(true);
    for (let i = 0; i < 150; i++) cb(5000 + i * 33.3, null);
    agora = 10000;
    m.marcarFase("correndo");
    agora = 11000;
    vincular(false); // sem imagem na corrida
    agora = 14000;
    const r = m.parar()!.cameraEntregue!;
    expect(r.standby).toMatchObject({ n: 150, duracaoMs: 5000, fps: 30 });
    expect(r.correndo).toMatchObject({ n: 0, duracaoMs: 1000 });
  });
});
