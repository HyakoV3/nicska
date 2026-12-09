import v8 from "node:v8";
import vm from "node:vm";
import { ArrayBufferTarget, Muxer, StreamTarget } from "mp4-muxer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { coletorDoMp4 } from "../src/lib/video/codificadores";

// A5: o pico de memória do motor A da exportação (WebCodecs + mp4-muxer DE VERDADE, com dublês só do codificador, do <video> e do WebAudio). Mede a memória
// VIVA (`process.memoryUsage().arrayBuffers` depois de um gc forçado) nos pontos de pico: a cada quadro, nos `slice` grandes de ArrayBuffer (o fim do
// ArrayBufferTarget) e antes e depois de cada `new Blob`. Prova também que o som decodificado (o AudioBuffer) se solta antes da imagem e que o MP4 juntado
// em pedaços é idêntico, byte a byte, ao do ArrayBufferTarget (o arquivo exportado não muda de formato).

v8.setFlagsFromString("--expose-gc");
const gc = vm.runInNewContext("gc") as () => void;
const MB = 1024 * 1024;

/** 120 quadros de 200 KB (~23 MB de vídeo codificado) e 2 canais de 3 M amostras (~23 MB de som decodificado). */
const QUADROS = 120;
const BYTES_DO_QUADRO = 200_000;
const AMOSTRAS = 3_000_000;
const BYTES_DO_VIDEO = QUADROS * BYTES_DO_QUADRO;

let base = 0;
let pico = 0;
let somSolto: boolean | null = null;
let refDoSom: WeakRef<object> | null = null;
/** Uma coleta completa e SÍNCRONA, duas vezes: a liberação dos buffers (ArrayBuffer) fica para o varredor do V8, que sob carga (CI, máquina ocupada) atrasa e deixava lixo na medição;
 * a segunda coleta fecha o que a primeira só marcou. */
const coletar = () => {
  (gc as (opcoes: object) => void)({ type: "major", execution: "sync" });
  (gc as (opcoes: object) => void)({ type: "major", execution: "sync" });
};
const vivo = () => {
  coletar();
  return process.memoryUsage().arrayBuffers;
};
const medir = () => void (pico = Math.max(pico, vivo() - base));
const tique = () => new Promise((r) => setTimeout(r, 0));

vi.mock("../src/lib/video/videoEscondido", () => ({
  abrirVideoEscondido: async () => ({ el: "el", largura: 1280, altura: 720, duracaoS: QUADROS / 30, soltar: () => {} }),
  tocarAteOFim: async (_v: unknown, aoQuadro: (t: number) => void | Promise<void>) => {
    for (let i = 0; i < QUADROS; i++) {
      await aoQuadro(i / 30);
      if (i === QUADROS / 2) {
        await tique();
        medir();
        somSolto = refDoSom?.deref() === undefined;
      }
    }
  },
}));
vi.mock("../src/lib/video/quadroComOverlay", () => ({
  criarTela: ({ largura, altura }: { largura: number; altura: number }) => ({ canvas: "canvas", largura, altura }),
  criarDesenhista: () => () => {},
}));

type Pedaco = { type: "key" | "delta"; timestamp: number; duration: number; data: Uint8Array };
/** O pedaço codificado falso (o muxer confere `instanceof` e lê com `copyTo`). */
class PedacoFalso {
  type: "key" | "delta";
  timestamp: number;
  duration: number;
  byteLength: number;
  #dados: Uint8Array;
  constructor(p: Pedaco) {
    ({ type: this.type, timestamp: this.timestamp, duration: this.duration } = p);
    this.#dados = p.data;
    this.byteLength = p.data.byteLength;
  }
  copyTo(destino: Uint8Array) {
    destino.set(this.#dados);
  }
}

type Saida = { output: (p: PedacoFalso, m?: unknown) => void; error: (e: unknown) => void };
/** O que um codificador falso entrega: pedaços de `bytes`, cada um com `duracao` (µs); o 1º leva a configuração do decodificador. */
type Molde = { bytes: number; duracao: number; decoderConfig: object };

/** Um codificador falso: cada `encode` sai num setTimeout 0 como um pedaço do molde. */
class CodificadorFalso {
  static isConfigSupported = async () => ({ supported: true });
  state = "unconfigured";
  encodeQueueSize = 0;
  n = 0;
  constructor(
    private readonly cb: Saida,
    private readonly molde: Molde,
  ) {}
  configure() {
    this.state = "configured";
  }
  encode(x: { timestamp: number }, o?: { keyFrame?: boolean }) {
    const i = this.n++;
    this.encodeQueueSize++;
    setTimeout(() => this.sair({ i, timestamp: x.timestamp, chave: o?.keyFrame !== false }), 0);
  }
  sair({ i, timestamp, chave }: { i: number; timestamp: number; chave: boolean }) {
    this.encodeQueueSize--;
    const { bytes, duracao, decoderConfig } = this.molde;
    const pedaco = new PedacoFalso({ type: chave ? "key" : "delta", timestamp, duration: duracao, data: new Uint8Array(bytes).fill(i & 255) });
    this.cb.output(pedaco, i === 0 ? { decoderConfig } : undefined);
  }
  async flush() {
    while (this.encodeQueueSize) await tique();
  }
  close() {
    this.state = "closed";
  }
}
const codificadorFalso = (molde: Molde) =>
  class extends CodificadorFalso {
    constructor(cb: Saida) {
      super(cb, molde);
    }
  };

const sliceOriginal = ArrayBuffer.prototype.slice;
beforeEach(() => {
  vi.stubGlobal("EncodedVideoChunk", PedacoFalso);
  vi.stubGlobal("EncodedAudioChunk", PedacoFalso);
  vi.stubGlobal("VideoEncoder", codificadorFalso({ bytes: BYTES_DO_QUADRO, duracao: 1e6 / 30, decoderConfig: { codec: "avc1.4d0028", description: new Uint8Array([1, 0x4d, 0, 0x28, 0xff, 0xe1, 0, 0]) } }));
  vi.stubGlobal("AudioEncoder", codificadorFalso({ bytes: 400, duracao: 1e6, decoderConfig: { codec: "mp4a.40.2", sampleRate: 48_000, numberOfChannels: 2 } }));
  vi.stubGlobal(
    "VideoFrame",
    class {
      timestamp: number;
      constructor(_f: unknown, o: { timestamp: number }) {
        this.timestamp = o.timestamp;
      }
      close() {}
    },
  );
  vi.stubGlobal(
    "AudioData",
    class {
      timestamp: number;
      constructor(o: { timestamp: number }) {
        this.timestamp = o.timestamp;
      }
      close() {}
    },
  );
  vi.stubGlobal(
    "OfflineAudioContext",
    class {
      async decodeAudioData() {
        const canais = [new Float32Array(AMOSTRAS).fill(0.1), new Float32Array(AMOSTRAS).fill(0.2)];
        const som = { length: AMOSTRAS, numberOfChannels: 2, sampleRate: 48_000, getChannelData: (k: number) => canais[k] };
        refDoSom = new WeakRef(som);
        return som;
      }
    },
  );
  const BlobOriginal = globalThis.Blob;
  vi.stubGlobal(
    "Blob",
    class extends BlobOriginal {
      constructor(partes?: BlobPart[], o?: BlobPropertyBag) {
        medir();
        super(partes, o);
        medir();
      }
    },
  );
  ArrayBuffer.prototype.slice = function (this: ArrayBuffer, ...a: [number?, number?]) {
    const r = sliceOriginal.apply(this, a);
    if (r.byteLength > MB) medir();
    return r;
  };
});
afterEach(() => {
  ArrayBuffer.prototype.slice = sliceOriginal;
  vi.unstubAllGlobals();
});

describe("A5: memória do motor A", () => {
  it("o som decodificado se solta antes da imagem e o pico vivo fica em até ~2× o arquivo (antes: o buffer que dobra + a cópia do fim + a do Blob + o som)", async () => {
    const { motorWebCodecs } = await import("../src/lib/video/motorWebCodecs");
    const entrada = { video: new Blob([new Uint8Array(1000)]), desenho: {} as never };
    base = vivo();
    pico = 0;
    const blob = await motorWebCodecs.exportar({ entrada, aoProgresso: () => {}, sinal: new AbortController().signal });
    const cabeca = new Uint8Array(await blob.slice(4, 8).arrayBuffer());
    expect(String.fromCharCode(...cabeca)).toBe("ftyp");
    expect(blob.size).toBeGreaterThan(BYTES_DO_VIDEO);
    expect(somSolto).toBe(true);
    // Ao vivo no pico: o que o muxer copiou das amostras + o arquivo montado (2,00× o arquivo, ~46 MB). Antes era 4,40× (~101 MB: o buffer arredondado
    // para potência de 2, a cópia exata do fim, a cópia do Blob e os ~23 MB de som ainda presos).
    expect(pico / blob.size).toBeLessThan(2.2);
  }, 30_000);
});

describe("A5: o MP4 juntado em pedaços", () => {
  /** Um MP4 de vídeo e som com amostras sintéticas, no alvo dado. */
  function montar(alvo: ArrayBufferTarget | StreamTarget) {
    const mux = new Muxer({ target: alvo, video: { codec: "avc", width: 1280, height: 720 }, audio: { codec: "aac", numberOfChannels: 2, sampleRate: 48_000 }, fastStart: "in-memory", firstTimestampBehavior: "cross-track-offset" });
    const config = { decoderConfig: { codec: "avc1.4d0028", description: new Uint8Array([1, 0x4d, 0, 0x28, 0xff, 0xe1, 0, 0]) } };
    for (let i = 0; i < 90; i++) mux.addVideoChunkRaw(new Uint8Array(3000 + i).fill(i), i % 60 ? "delta" : "key", Math.round((i * 1e6) / 30), Math.round(1e6 / 30), i ? undefined : config);
    for (let i = 0; i < 3; i++) mux.addAudioChunkRaw(new Uint8Array(500).fill(200 + i), "key", i * 1e6, 1e6);
    mux.finalize();
  }
  it("é idêntico, byte a byte, ao do ArrayBufferTarget (o arquivo não muda de formato)", async () => {
    const antigo = new ArrayBufferTarget();
    montar(antigo);
    const coletor = coletorDoMp4();
    montar(new StreamTarget({ onData: coletor.onData }));
    const novo = new Uint8Array(await coletor.blob("video/mp4").arrayBuffer());
    expect(novo.byteLength).toBe(antigo.buffer.byteLength);
    expect(Buffer.from(novo).equals(Buffer.from(antigo.buffer))).toBe(true);
  });
  it("escrita fora de ordem joga (quebraria o arquivo); o Blob solta os pedaços", async () => {
    const coletor = coletorDoMp4();
    coletor.onData(new Uint8Array([1, 2]), 0);
    expect(() => coletor.onData(new Uint8Array([3]), 5)).toThrow(/fora de ordem/);
    const b = coletor.blob("video/mp4");
    expect(b.type).toBe("video/mp4");
    expect(b.size).toBe(2);
    expect(coletor.blob("video/mp4").size).toBe(0);
  });
});
