import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Caracterização (Q6b) do motor A da exportação (WebCodecs + mp4-muxer) com dublês do VideoEncoder, AudioEncoder, VideoFrame, AudioData, WebAudio, muxer,
// <video> escondido e desenho: a ordem exata das chamadas (configurar, codificar, esvaziar a fila, sonda da configuração, flush, fechar, soltar) e o arquivo
// montado. Escrito antes da refatoração: uma mudança de ordem, de quantas vezes algo é chamado ou dos números passados quebra aqui.

let log: unknown[][] = [];
const anota = (...x: unknown[]) => void log.push(x);

type Cenario = {
  largura?: number;
  altura?: number;
  duracaoS?: number | null;
  quadros?: number[];
  codecsDeVideo?: string[];
  codecsDeAudio?: string[];
  decodifica?: boolean;
  canais?: number;
  amostras?: number;
  configNoPrimeiro?: boolean;
  /** O instante (s) de cada pedaço de vídeo que o codificador entrega; sem isso o pedaço é só o rótulo. */
  instantes?: number[];
  erroDeVideoNoQuadro?: number;
  erroDeAudioNoPedaco?: number;
  abortarNoQuadro?: number;
  abortarNoPedaco?: number;
  /** O `encode` desse codificador joga na hora (codificador já fechado por erro). */
  encodeJoga?: TipoDeCodificador;
};
let c: Cenario = {};
let controle = new AbortController();

vi.mock("../src/lib/video/videoEscondido", () => ({
  abrirVideoEscondido: async (blob: Blob, { mudo, sinal }: { mudo: boolean; sinal: AbortSignal }) => {
    anota("abrirVideo", blob.size, mudo, sinal === controle.signal);
    return { el: "el", largura: c.largura ?? 1920, altura: c.altura ?? 1080, duracaoS: c.duracaoS === undefined ? 1 : c.duracaoS, soltar: () => anota("video.soltar") };
  },
  tocarAteOFim: async (_v: unknown, aoQuadro: (t: number) => void | Promise<void>, sinal: AbortSignal) => {
    anota("tocar", sinal === controle.signal);
    for (const t of c.quadros ?? [0, 0.25, 0.5, 0.75, 1]) {
      if (sinal.aborted) throw new DOMException("parou", "AbortError");
      const r = aoQuadro(t);
      anota("quadro.devolveu", r instanceof Promise ? "promessa" : String(r));
      await r;
      if (c.abortarNoQuadro === t) controle.abort();
    }
    anota("tocar.fim");
  },
}));

vi.mock("../src/lib/video/quadroComOverlay", () => ({
  criarTela: ({ largura: l, altura: a }: { largura: number; altura: number }, fora: boolean) => (anota("criarTela", l, a, fora), { canvas: "canvas", largura: l, altura: a }),
  criarDesenhista: (tela: { canvas: string }, d: unknown) => (anota("criarDesenhista", tela.canvas, d === DESENHO), (el: unknown, t: number) => anota("desenhar", el, t)),
}));

vi.mock("mp4-muxer", () => ({
  // O MP4 sai pelo `onData` do StreamTarget (A5); o falso entrega os mesmos 3 bytes do antigo ArrayBufferTarget no `finalize`.
  StreamTarget: class {
    constructor(readonly options: { onData: (d: Uint8Array, p: number) => void }) {}
  },
  Muxer: class {
    alvo: { options: { onData: (d: Uint8Array, p: number) => void } };
    constructor(o: Record<string, unknown>) {
      anota("Muxer", { ...o, target: typeof o.target });
      this.alvo = o.target as never;
    }
    addVideoChunk(q: unknown, m: unknown) {
      anota("mux.video", q, m);
    }
    addAudioChunk(q: unknown, m: unknown) {
      anota("mux.audio", q, m);
    }
    finalize() {
      anota("mux.finalize");
      this.alvo.options.onData(new Uint8Array([1, 2, 3]), 0);
    }
  },
}));

const DESENHO = { desenho: true };

type TipoDeCodificador = "video" | "audio";
type SaidaDoCodificador = { output: (q: unknown, m: unknown) => void; error: (e: unknown) => void };

/** A sonda `isConfigSupported` falsa: anota, recusa o codec "rejeita" com erro e aceita só os codecs da lista. */
async function sondaFalsa(tipo: { nome: TipoDeCodificador; aceitos: () => string[] }, config: { codec: string }) {
  anota(`${tipo.nome}.suporta?`, config);
  if (config.codec === "rejeita") throw new Error("não");
  return { supported: tipo.aceitos().includes(config.codec) };
}

/** Um codificador falso: `encode` enfileira; cada item sai (output) num setTimeout 0; `flush` espera a fila sair. */
class CodificadorFalso {
  state = "unconfigured";
  fila: (() => void)[] = [];
  n = 0;
  constructor(
    private readonly nome: TipoDeCodificador,
    private readonly cb: SaidaDoCodificador,
  ) {
    anota(`${nome}.novo`);
  }
  get encodeQueueSize() {
    return this.fila.length;
  }
  configure(cfg: unknown) {
    anota(`${this.nome}.configure`, cfg);
    this.state = "configured";
  }
  encode(x: { rotulo: unknown }, o?: unknown) {
    const i = this.n++;
    anota(`${this.nome}.encode`, x.rotulo, o);
    if (c.encodeJoga === this.nome) throw new DOMException(`${this.nome} fechado`, "InvalidStateError");
    const erroEm = this.nome === "video" ? c.erroDeVideoNoQuadro : c.erroDeAudioNoPedaco;
    const item = () => this.sair(i, erroEm === i);
    this.fila.push(item);
    setTimeout(item, 0);
  }
  /** Tira um item da fila e o entrega: o erro combinado, ou o pedaço (o primeiro quadro de vídeo leva a config do decodificador). */
  sair(i: number, falha: boolean) {
    this.fila.shift();
    if (falha) return this.cb.error(new DOMException(`${this.nome} caiu`, "EncodingError"));
    const meta = this.nome === "video" && i === 0 && c.configNoPrimeiro !== false ? { decoderConfig: { codec: "avc" } } : undefined;
    const instante = this.nome === "video" ? c.instantes?.[i] : undefined;
    this.cb.output(instante === undefined ? `${this.nome}#${i}` : { timestamp: instante * 1e6 }, meta);
  }
  async flush() {
    anota(`${this.nome}.flush`, this.fila.length);
    while (this.fila.length) await new Promise((r) => setTimeout(r, 0));
    anota(`${this.nome}.flush.fim`);
  }
  close() {
    anota(`${this.nome}.close`);
    this.state = "closed";
  }
}

/** A classe global (`VideoEncoder` ou `AudioEncoder`) feita do codificador falso, com a sonda dela. */
function codificadorFalso(nome: TipoDeCodificador, aceitos: () => string[]) {
  return class extends CodificadorFalso {
    static isConfigSupported = (config: { codec: string }) => sondaFalsa({ nome, aceitos }, config);
    constructor(cb: SaidaDoCodificador) {
      super(nome, cb);
    }
  };
}

beforeEach(() => {
  log = [];
  controle = new AbortController();
  vi.stubGlobal("VideoEncoder", codificadorFalso("video", () => c.codecsDeVideo ?? ["avc1.4d0028"]));
  vi.stubGlobal("AudioEncoder", codificadorFalso("audio", () => c.codecsDeAudio ?? ["mp4a.40.2"]));
  vi.stubGlobal(
    "VideoFrame",
    class {
      rotulo: unknown;
      constructor(fonte: unknown, o: { timestamp: number }) {
        this.rotulo = [fonte, o.timestamp];
        anota("VideoFrame", fonte, o);
      }
      close() {
        anota("VideoFrame.close");
      }
    },
  );
  vi.stubGlobal(
    "AudioData",
    class {
      rotulo: unknown;
      constructor(o: { data: Float32Array } & Record<string, unknown>) {
        this.rotulo = { ...o, data: [o.data.length, Array.from(o.data.slice(0, 3)), Array.from(o.data.slice(-2))] };
        anota("AudioData", this.rotulo);
      }
      close() {
        anota("AudioData.close");
      }
    },
  );
  vi.stubGlobal(
    "OfflineAudioContext",
    class {
      constructor(...a: unknown[]) {
        anota("OfflineAudioContext", ...a);
      }
      async decodeAudioData(b: ArrayBuffer) {
        anota("decodeAudioData", b.byteLength);
        if (c.decodifica === false) throw new Error("formato");
        const canais = c.canais ?? 1;
        const length = c.amostras ?? 72_000;
        return { length, numberOfChannels: canais, getChannelData: (k: number) => Float32Array.from({ length }, (_, i) => k * 1000 + (i % 1000)) };
      }
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  c = {};
});

async function rodar(cenario: Cenario) {
  c = cenario;
  const { motorWebCodecs } = await import("../src/lib/video/motorWebCodecs");
  const entrada = { video: new Blob([new Uint8Array(250_000)]), desenho: DESENHO as never };
  let fim: unknown;
  try {
    const blob = await motorWebCodecs.exportar({ entrada, aoProgresso: (f) => anota("progresso", f), sinal: controle.signal });
    fim = ["blob", blob.type, blob.size];
  } catch (e) {
    fim = ["jogou", e instanceof Error || e instanceof DOMException ? `${(e as Error).name}: ${(e as Error).message}` : e];
  }
  return { fim, log };
}

describe("caracterização do motor WebCodecs", () => {
  const casos: [string, Cenario][] = [
    ["vídeo curto, AAC mono, sonda no 5º quadro", {}],
    ["estéreo, Opus, fila cheia no áudio e no vídeo", { canais: 2, amostras: 300_000, codecsDeAudio: ["opus"], quadros: Array.from({ length: 12 }, (_, i) => i * 0.3), duracaoS: 3 }],
    ["menos quadros que a sonda, sem duração, 4K reduzido", { quadros: [0, 2.5], duracaoS: null, largura: 3840, altura: 2160, codecsDeVideo: ["avc1.42e028"] }],
    ["codificador sem configuração do vídeo", { configNoPrimeiro: false }],
    ["H.264 não aceita a resolução", { codecsDeVideo: [] }],
    ["som não decodifica", { decodifica: false }],
    ["sem codificador de áudio", { codecsDeAudio: [] }],
    ["erro do codificador de áudio", { amostras: 200_000, erroDeAudioNoPedaco: 1 }],
    ["erro do codificador de vídeo", { erroDeVideoNoQuadro: 1 }],
    ["cancelado no áudio", { amostras: 200_000, abortarNoPedaco: 0 }],
    ["cancelado no vídeo", { abortarNoQuadro: 0.5 }],
  ];
  for (const [nome, cenario] of casos) {
    it(nome, async () => {
      if (cenario.abortarNoPedaco !== undefined) {
        const original = globalThis.AudioData;
        vi.stubGlobal(
          "AudioData",
          class extends (original as unknown as new (o: never) => object) {
            constructor(o: never) {
              super(o);
              controle.abort();
            }
          },
        );
      }
      expect(await rodar(cenario)).toMatchSnapshot();
    });
  }
});

describe("duração do exportado", () => {
  it("o codificador para de entregar antes do fim: o motor joga, com as durações", async () => {
    const { fim } = await rodar({ duracaoS: 19.4, quadros: [0, 6.6, 19.3], instantes: [0, 6.6] });
    expect(fim).toEqual(["jogou", "Error: vídeo curto: 6.6 s de 19.4 s"]);
  });
  it("entregou até o fim: sai o arquivo", async () => {
    const { fim } = await rodar({ duracaoS: 19.4, quadros: [0, 6.6, 19.3], instantes: [0, 6.6, 19.3] });
    expect(fim).toEqual(["blob", "video/mp4", 3]);
  });
});

// Os três achados do revisor automático na #62 (código anterior ao A5), presos aqui com asserções diretas, sem snapshot.
describe("achados do revisor (#62)", () => {
  it("encode do vídeo joga: o VideoFrame fecha mesmo assim e o erro sobe", async () => {
    const { fim, log } = await rodar({ encodeJoga: "video" });
    expect(fim).toEqual(["jogou", "InvalidStateError: video fechado"]);
    const i = log.findIndex((x) => x[0] === "video.encode");
    expect(log[i + 1]).toEqual(["VideoFrame.close"]);
    expect(log.filter((x) => x[0] === "VideoFrame").length).toBe(log.filter((x) => x[0] === "VideoFrame.close").length);
  });
  it("encode do áudio joga: o AudioData fecha mesmo assim e o erro sobe", async () => {
    const { fim, log } = await rodar({ encodeJoga: "audio" });
    expect(fim).toEqual(["jogou", "InvalidStateError: audio fechado"]);
    const i = log.findIndex((x) => x[0] === "audio.encode");
    expect(log[i + 1]).toEqual(["AudioData.close"]);
    expect(log.filter((x) => x[0] === "AudioData").length).toBe(log.filter((x) => x[0] === "AudioData.close").length);
  });
  it("sem AudioEncoder (há VideoEncoder): MotorIndisponivel antes de decodificar o som, e o motor B pode tentar", async () => {
    vi.stubGlobal("AudioEncoder", undefined);
    const { fim, log } = await rodar({});
    expect(fim).toEqual(["jogou", "MotorIndisponivel: sem AudioEncoder"]);
    expect(log.some((x) => x[0] === "decodeAudioData")).toBe(false);
    expect(log.at(-1)).toEqual(["video.soltar"]);
  });
  it("som que não decodifica: MotorIndisponivel guarda o erro original em `cause`", async () => {
    c = { decodifica: false };
    const { motorWebCodecs } = await import("../src/lib/video/motorWebCodecs");
    const e = await motorWebCodecs.exportar({ entrada: { video: new Blob([new Uint8Array(10)]), desenho: DESENHO as never }, aoProgresso: () => {}, sinal: controle.signal }).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(Error);
    expect((e as Error).name).toBe("MotorIndisponivel");
    expect((e as Error).message).toBe("o som do vídeo não decodificou");
    expect(((e as Error).cause as Error)?.message).toBe("formato");
  });
});
