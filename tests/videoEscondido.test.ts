import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { abrirVideoEscondido, tocarAteOFim, type VideoEscondido } from "../src/lib/video/videoEscondido";

// Caracterização (Q6) do <video> escondido da exportação: abrir (metadados, erro, cancelar, sem imagem) e o laço de quadros (fila cheia, app escondido,
// fim, erro, cancelar, travar), com a ordem exata das chamadas ao elemento, ao documento e às URLs. Escrito antes da refatoração.

let log: unknown[][] = [];
const anota = (...x: unknown[]) => void log.push(x);

class Alvo extends EventTarget {
  constructor(private readonly nome: string) {
    super();
  }
  // tezcat:ignore Clean/Params assinatura imposta pelo EventTarget.addEventListener do DOM (tipo, ouvinte, opções)
  override addEventListener(tipo: string, f: EventListenerOrEventListenerObject | null, o?: AddEventListenerOptions | boolean): void {
    anota(this.nome, "add", tipo, typeof o === "object" ? !!o.once : false);
    super.addEventListener(tipo, f, o);
  }
  override removeEventListener(tipo: string, f: EventListenerOrEventListenerObject | null): void {
    anota(this.nome, "remove", tipo);
    super.removeEventListener(tipo, f);
  }
  disparar(tipo: string): void {
    this.dispatchEvent(new Event(tipo));
  }
}

class VideoFalso extends Alvo {
  videoWidth = 0;
  videoHeight = 0;
  duration = Number.NaN;
  paused = true;
  ended = false;
  error: { code: number } | null = null;
  quadro: ((agora: number, meta: { mediaTime: number }) => void) | null = null;
  private pedidos = 0;
  play = vi.fn(() => {
    anota("el", "play");
    this.paused = false;
    return this.tocar;
  });
  tocar: Promise<void> = Promise.resolve();
  constructor() {
    super("el");
  }
  set currentTime(t: number) {
    anota("el", "currentTime", t);
  }
  set muted(v: boolean) {
    anota("el", "muted", v);
  }
  set playsInline(v: boolean) {
    anota("el", "playsInline", v);
  }
  set preload(v: string) {
    anota("el", "preload", v);
  }
  set src(v: string) {
    anota("el", "src", v);
  }
  pause(): void {
    anota("el", "pause");
    this.paused = true;
  }
  load(): void {
    anota("el", "load");
  }
  removeAttribute(n: string): void {
    anota("el", "removeAttribute", n);
  }
  requestVideoFrameCallback(cb: (agora: number, meta: { mediaTime: number }) => void): number {
    this.quadro = cb;
    anota("el", "rVFC", ++this.pedidos);
    return this.pedidos;
  }
  cancelVideoFrameCallback(h: number): void {
    anota("el", "cancelVFC", h);
  }
  entregar(mediaTime: number): void {
    const cb = this.quadro;
    this.quadro = null;
    cb?.(0, { mediaTime });
  }
}

let el: VideoFalso;
let doc: Alvo & { hidden: boolean; createElement: (t: string) => VideoFalso };

beforeEach(() => {
  log = [];
  el = new VideoFalso();
  doc = Object.assign(new Alvo("doc"), { hidden: false, createElement: (t: string) => (anota("doc", "createElement", t), el) });
  vi.stubGlobal("document", doc);
  vi.spyOn(URL, "createObjectURL").mockImplementation(() => (anota("url", "criar"), "blob:x"));
  vi.spyOn(URL, "revokeObjectURL").mockImplementation((u) => anota("url", "revogar", u));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const tique = () => new Promise((r) => setTimeout(r, 0));
const blob = new Blob(["v"]);

async function aberto(): Promise<VideoEscondido> {
  const p = abrirVideoEscondido(blob, { mudo: true, sinal: new AbortController().signal });
  Object.assign(el, { videoWidth: 640, videoHeight: 360, duration: 12.5 });
  el.disparar("loadedmetadata");
  const v = await p;
  log = [];
  return v;
}

describe("abrirVideoEscondido", () => {
  it("espera os metadados e devolve medidas e duração; soltar libera elemento e URL", async () => {
    const p = abrirVideoEscondido(blob, { mudo: false, sinal: new AbortController().signal });
    Object.assign(el, { videoWidth: 1280, videoHeight: 720, duration: 30 });
    el.disparar("loadedmetadata");
    const v = await p;
    expect({ largura: v.largura, altura: v.altura, duracaoS: v.duracaoS, el: v.el === (el as unknown) }).toEqual({ largura: 1280, altura: 720, duracaoS: 30, el: true });
    v.soltar();
    expect(log).toMatchSnapshot();
  });

  it("duração infinita (WebM sem índice) vira nula", async () => {
    const p = abrirVideoEscondido(blob, { mudo: true, sinal: new AbortController().signal });
    Object.assign(el, { videoWidth: 2, videoHeight: 2, duration: Number.POSITIVE_INFINITY });
    el.disparar("loadedmetadata");
    expect((await p).duracaoS).toBeNull();
  });

  it("sem imagem: rejeita e solta", async () => {
    const p = abrirVideoEscondido(blob, { mudo: true, sinal: new AbortController().signal });
    el.disparar("loadedmetadata");
    await expect(p).rejects.toThrow("exportar: vídeo sem imagem");
    expect(log).toMatchSnapshot();
  });

  it("erro do elemento: rejeita com o código e solta", async () => {
    const p = abrirVideoEscondido(blob, { mudo: true, sinal: new AbortController().signal });
    el.error = { code: 4 };
    el.disparar("error");
    await expect(p).rejects.toThrow("exportar: o vídeo não abriu (4)");
    expect(log).toMatchSnapshot();
  });

  it("cancelar: AbortError e solta", async () => {
    const c = new AbortController();
    const p = abrirVideoEscondido(blob, { mudo: true, sinal: c.signal });
    c.abort();
    await expect(p).rejects.toMatchObject({ name: "AbortError", message: "exportação cancelada" });
    expect(log).toMatchSnapshot();
  });
});

describe("tocarAteOFim", () => {
  it("já cancelado: joga na hora, sem tocar", async () => {
    const v = await aberto();
    const c = new AbortController();
    c.abort();
    expect(() => tocarAteOFim(v, () => {}, c.signal)).toThrow("exportação cancelada");
    expect(log).toEqual([]);
  });

  it("quadros novos, repetidos ignorados, fila cheia pausa e retoma, fim cumpre", async () => {
    const v = await aberto();
    const quadros: number[] = [];
    let soltarFila: () => void = () => {};
    const avisos = { pausou: () => anota("aviso", "pausou"), retomou: () => anota("aviso", "retomou") };
    const fim = tocarAteOFim(
      v,
      (t) => {
        quadros.push(t);
        anota("aoQuadro", t);
        if (t === 0.2) return new Promise<void>((ok) => (soltarFila = ok));
      },
      new AbortController().signal,
      avisos,
    );
    el.entregar(0.1);
    el.entregar(0.1);
    el.entregar(0.2);
    soltarFila();
    await tique();
    el.entregar(0.3);
    el.disparar("ended");
    await fim;
    expect(quadros).toEqual([0.1, 0.2, 0.3]);
    expect(log).toMatchSnapshot();
  });

  it("app escondido pausa; ao voltar retoma; escondido no começo não toca", async () => {
    const v = await aberto();
    doc.hidden = true;
    const avisos = { pausou: () => anota("aviso", "pausou"), retomou: () => anota("aviso", "retomou") };
    const fim = tocarAteOFim(v, () => {}, new AbortController().signal, avisos);
    doc.hidden = false;
    doc.disparar("visibilitychange");
    doc.hidden = true;
    doc.disparar("visibilitychange");
    el.disparar("ended");
    await fim;
    expect(log).toMatchSnapshot();
  });

  it("erro do elemento rejeita com o código e solta tudo", async () => {
    const v = await aberto();
    const fim = tocarAteOFim(v, () => {}, new AbortController().signal);
    el.error = { code: 3 };
    el.disparar("error");
    await expect(fim).rejects.toThrow("exportar: o vídeo falhou ao tocar (3)");
    expect(log).toMatchSnapshot();
  });

  it("cancelar rejeita com AbortError; o motor que joga num quadro também termina", async () => {
    const v = await aberto();
    const c = new AbortController();
    const fim = tocarAteOFim(v, () => {}, c.signal);
    c.abort();
    await expect(fim).rejects.toMatchObject({ name: "AbortError" });
    const v2 = await aberto();
    const fim2 = tocarAteOFim(v2, () => {
      throw new Error("codificador caiu");
    }, new AbortController().signal);
    el.entregar(0.5);
    await expect(fim2).rejects.toThrow("codificador caiu");
    expect(log).toMatchSnapshot();
  });

  it("fila que falha termina; play rejeitado com AbortError é só a pausa, outro erro termina", async () => {
    const v = await aberto();
    const fim = tocarAteOFim(v, () => Promise.reject(new Error("flush falhou")), new AbortController().signal);
    el.entregar(0.1);
    await expect(fim).rejects.toThrow("flush falhou");
    el.tocar = Promise.reject(new DOMException("pausou", "AbortError"));
    const fim2 = tocarAteOFim(v, () => {}, new AbortController().signal);
    await tique();
    el.tocar = Promise.reject(new Error("NotAllowed"));
    el.paused = true;
    doc.disparar("visibilitychange");
    await expect(fim2).rejects.toThrow("NotAllowed");
    expect(log).toMatchSnapshot();
  });

  it("tocando, à vista e sem quadro por mais de 15 s: desiste", async () => {
    vi.useFakeTimers({ now: 1_000_000 });
    const v = await aberto();
    const fim = tocarAteOFim(v, () => {}, new AbortController().signal);
    const pego = fim.catch((e: Error) => e.message);
    vi.advanceTimersByTime(15_000);
    anota("15 s");
    vi.advanceTimersByTime(1_000);
    expect(await pego).toBe("exportar: o vídeo parou de mandar quadros");
    expect(log).toMatchSnapshot();
  });

  it("pausado não conta como travado", async () => {
    vi.useFakeTimers({ now: 1_000_000 });
    const v = await aberto();
    const fim = tocarAteOFim(v, () => {}, new AbortController().signal);
    el.paused = true;
    vi.advanceTimersByTime(60_000);
    el.disparar("ended");
    await fim;
    expect(log.filter((x) => x[0] === "el" && x[1] === "remove")).toHaveLength(2);
  });
});
