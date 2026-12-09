import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FabricasDeVideo } from "../src/lib/video/fabricasDeVideo";
import { GravadorDeVideo, LIMITE_DA_CAMERA_MS, type LojaDeVideos, type PedidoDeVideo } from "../src/lib/video/gravadorDeVideo";
import { qualidadePadrao } from "../src/lib/video/formato";

// Caracterização do GravadorDeVideo: a ORDEM de cada chamada aos dublês (câmera, faixas, MediaRecorder e banco), num diário só. Prende o comportamento
// para a extração dos colaboradores (Q4): qualquer mudança de ordem, chamada a mais ou a menos aparece aqui.

let diario: string[] = [];
const anotar = (s: string) => void diario.push(s);

class Faixa {
  readyState = "live";
  constructor(
    readonly nome: string,
    readonly kind: "audio" | "video",
  ) {}
  ouvintes = new Map<string, Set<() => void>>();
  addEventListener(n: string, f: () => void) {
    anotar(`${this.nome}.addEventListener(${n})`);
    if (!this.ouvintes.has(n)) this.ouvintes.set(n, new Set());
    this.ouvintes.get(n)!.add(f);
  }
  removeEventListener(n: string, f: () => void) {
    anotar(`${this.nome}.removeEventListener(${n})`);
    this.ouvintes.get(n)?.delete(f);
  }
  emitir(n: string) {
    [...(this.ouvintes.get(n) ?? [])].forEach((f) => f());
  }
  stop() {
    anotar(`${this.nome}.stop`);
    this.readyState = "ended";
  }
}
class Fluxo {
  constructor(readonly faixas: Faixa[]) {}
  getTracks() {
    return this.faixas;
  }
  getVideoTracks() {
    return this.faixas.filter((f) => f.kind === "video");
  }
  getAudioTracks() {
    return this.faixas.filter((f) => f.kind === "audio");
  }
}
class Gravador {
  state = "inactive";
  mimeType = "video/webm;codecs=vp8,opus";
  private _dados: ((e: { data: Blob }) => void) | null = null;
  private _erro: (() => void) | null = null;
  private _parou: (() => void) | null = null;
  constructor(readonly nome: string) {}
  get ondataavailable() {
    return this._dados;
  }
  set ondataavailable(f) {
    anotar(`${this.nome}.ondataavailable=${f ? "f" : "null"}`);
    this._dados = f;
  }
  get onerror() {
    return this._erro;
  }
  set onerror(f) {
    anotar(`${this.nome}.onerror=${f ? "f" : "null"}`);
    this._erro = f;
  }
  get onstop() {
    return this._parou;
  }
  set onstop(f) {
    anotar(`${this.nome}.onstop=${f ? "f" : "null"}`);
    this._parou = f;
  }
  start(fatia?: number) {
    anotar(`${this.nome}.start(${fatia})`);
    this.state = "recording";
  }
  stop() {
    anotar(`${this.nome}.stop`);
    this.state = "inactive";
    queueMicrotask(() => {
      this._dados?.({ data: new Blob(["fim"]) });
      this._parou?.();
    });
  }
  pedaco(texto: string) {
    this._dados?.({ data: new Blob([texto]) });
  }
}

/** O banco falso: anota cada escrita quando ela RODA (não quando entra na fila); `falhar` faz a próxima chamada daquele nome falhar. */
function lojaQueAnota(falhar = new Set<string>()): LojaDeVideos {
  const passo = (nome: string, texto: string) => {
    anotar(`loja.${texto}`);
    if (falhar.delete(nome)) return Promise.reject(new Error(nome));
    return Promise.resolve();
  };
  return {
    iniciarVideo: (id, { tipo, inicioDoVideoMs: atraso }) => passo("iniciarVideo", `iniciarVideo(${id},${tipo},${atraso})`),
    gravarPedaco: async ({ id, n, dados: b }) => passo("gravarPedaco", `gravarPedaco(${id},${n},${await b.text()})`),
    finalizarVideo: (id, parcial) => passo("finalizarVideo", `finalizarVideo(${id},${parcial})`),
    apagarVideo: (id) => passo("apagarVideo", `apagarVideo(${id})`),
    limparVideos: (l, manter) => passo("limparVideos", `limparVideos(${l.bytes},${l.dias},[${manter}])`).then(() => []),
    definirZeroDoVideo: (id, ms) => passo("definirZeroDoVideo", `definirZeroDoVideo(${id},${ms})`),
  };
}

type Cenario = { formato?: string | null; temCamera?: boolean; camera?: () => Promise<Fluxo>; gravadorFalha?: boolean; falhar?: Set<string> };

function montar(c: Cenario = {}) {
  const gravadores: Gravador[] = [];
  const cameras: Fluxo[] = [];
  const fabricas = {
    temCamera: () => (anotar("temCamera"), c.temCamera ?? true),
    formato: () => (anotar("formato"), c.formato === undefined ? "video/webm;codecs=vp8,opus" : c.formato),
    abrirCamera: async () => {
      anotar("abrirCamera");
      const f = c.camera ? await c.camera() : new Fluxo([new Faixa(`cam${cameras.length + 1}`, "video")]);
      cameras.push(f);
      return f;
    },
    compor: (faixas: Faixa[]) => (anotar(`compor(${faixas.map((f) => f.nome)})`), new Fluxo(faixas)),
    gravador: (_f: Fluxo, tipo: string) => {
      anotar(`gravador(${tipo})`);
      if (c.gravadorFalha) throw new Error("NotSupportedError");
      const g = new Gravador(`rec${gravadores.length + 1}`);
      gravadores.push(g);
      return g;
    },
    agora: () => 1250,
  } as unknown as FabricasDeVideo;
  const v = new GravadorDeVideo(lojaQueAnota(c.falhar), fabricas, 0);
  const microfone = new Fluxo([new Faixa("mic", "audio")]);
  const pedido: PedidoDeVideo = { id: "t1", audio: microfone as unknown as MediaStream, camera: "traseira", qualidade: qualidadePadrao(), inicioDoAudioMs: 1000 };
  return { v, gravadores, cameras, pedido };
}

const previa = (nome = "prev") => new Fluxo([new Faixa(nome, "video")]) as unknown as MediaStream;
/** Deixa a fila do banco andar até o fim (cada escrita leva algumas microtarefas). */
const assentar = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  diario = [];
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("GravadorDeVideo, caracterização: ordem das chamadas", () => {
  it("câmera própria: iniciar, pedaços (o vazio some), parar", async () => {
    const { v, gravadores, pedido } = montar();
    expect(await v.iniciar(pedido)).toBeNull();
    ["a", "", "b"].forEach((t) => gravadores[0].pedaco(t));
    await v.parar();
    expect(diario).toMatchSnapshot();
  });

  it("prévia emprestada: não abre câmera nem para a faixa; nova tentativa apaga a anterior não salva", async () => {
    const { v, gravadores, pedido } = montar();
    const f = previa();
    await v.iniciar({ ...pedido, fluxoDaPrevia: () => f });
    gravadores[0].pedaco("a");
    await v.parar();
    await v.iniciar({ ...pedido, id: "t2", fluxoDaPrevia: () => f });
    await v.cancelar();
    await assentar();
    expect(diario).toMatchSnapshot();
  });

  it("a faixa cai no meio: interrompe (parcial); o parar do fim só espera", async () => {
    const { v, cameras, gravadores, pedido } = montar();
    await v.iniciar(pedido);
    gravadores[0].pedaco("a");
    cameras[0].faixas[0].emitir("ended");
    await v.parar();
    expect(diario).toMatchSnapshot();
  });

  it("o gravador acusa erro: interrompe; um segundo erro não faz nada", async () => {
    const { v, gravadores, pedido } = montar();
    await v.iniciar(pedido);
    gravadores[0].onerror!();
    gravadores[0].onerror?.();
    await v.interromper();
    expect(diario).toMatchSnapshot();
  });

  it("escrita de pedaço que falha: o vídeo para como parcial", async () => {
    const { v, gravadores, pedido } = montar({ falhar: new Set(["gravarPedaco"]) });
    await v.iniciar(pedido);
    gravadores[0].pedaco("a");
    await vi.waitFor(() => expect(v.gravando).toBe(false));
    await v.parar();
    expect(diario).toMatchSnapshot();
  });

  it("iniciarVideo que falha: interrompe", async () => {
    const { v, pedido } = montar({ falhar: new Set(["iniciarVideo"]) });
    await v.iniciar(pedido);
    await vi.waitFor(() => expect(v.gravando).toBe(false));
    await v.parar();
    expect(diario).toMatchSnapshot();
  });

  it("confirmar: o zero vai à fila já, a limpeza pela faxina; o vídeo confirmado não é apagado depois", async () => {
    const { v, pedido } = montar();
    await v.iniciar(pedido);
    await v.parar();
    await v.confirmar({ id: "t1", limites: { bytes: 100, dias: 7 }, zeroNoAudioS: 1.2344 });
    await v.confirmar({ id: "t1", limites: { bytes: 100, dias: null } });
    await v.cancelar();
    await assentar(); // a retenção vai pela faxina (A6), depois de uma espera sem gravação
    await assentar();
    expect(diario).toMatchSnapshot();
  });

  it("cancelada enquanto a câmera abria", async () => {
    let chegar!: (f: Fluxo) => void;
    const { v, pedido } = montar({ camera: () => new Promise<Fluxo>((ok) => (chegar = ok)) });
    const p = v.iniciar(pedido);
    await Promise.resolve();
    await v.cancelar();
    chegar(new Fluxo([new Faixa("tarde", "video")]));
    expect(await p).toBe("falhou");
    expect(diario).toMatchSnapshot();
  });

  it("falhas antes de gravar: sem formato, sem câmera, gravador que não abre", async () => {
    expect(await montar({ formato: null }).v.iniciar(montar().pedido)).toBe("sem_formato");
    expect(await montar({ temCamera: false }).v.iniciar(montar().pedido)).toBe("sem_camera");
    const r = montar({ gravadorFalha: true });
    expect(await r.v.iniciar(r.pedido)).toBe("falhou");
    expect(await r.v.iniciar({ ...r.pedido, fluxoDaPrevia: () => previa() })).toBe("falhou");
    expect(diario).toMatchSnapshot();
  });

  it("câmera que não responde: desiste no limite e solta a que chegar; a que chega antes limpa o relógio", async () => {
    vi.useFakeTimers();
    let chegar!: (f: Fluxo) => void;
    const lenta = montar({ camera: () => new Promise<Fluxo>((ok) => (chegar = ok)) });
    const p = lenta.v.iniciar(lenta.pedido);
    await vi.advanceTimersByTimeAsync(LIMITE_DA_CAMERA_MS - 1);
    expect(lenta.v.gravando).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await p).toBe("falhou");
    chegar(new Fluxo([new Faixa("tarde", "video")]));
    await vi.runAllTimersAsync();
    const rapida = montar();
    expect(await rapida.v.iniciar(rapida.pedido)).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
    expect(diario).toMatchSnapshot();
  });

  it("câmera recusada antes do limite: o motivo dela e nenhum relógio sobra", async () => {
    vi.useFakeTimers();
    const r = montar({ camera: () => Promise.reject(Object.assign(new Error("x"), { name: "NotAllowedError" })) });
    expect(await r.v.iniciar(r.pedido)).toBe("negada");
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
  });
});
