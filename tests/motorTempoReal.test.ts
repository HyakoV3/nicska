import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// O motor B (tempo real) recusa o vídeo cortado: quadros que param antes do fim, ou um arquivo gravado mais curto que o original.
type Cenario = { quadros: number[]; duracaoDoArquivoS: number | null | "nao-abre"; cancelarAoAbrirOArquivo?: boolean };
let c: Cenario;
let controle: AbortController;
let soltos: string[] = [];
const ORIGINAL_S = 19.4;

vi.mock("../src/lib/video/videoEscondido", () => ({
  abrirVideoEscondido: async (blob: Blob) => {
    const gravado = blob.type === "video/mp4";
    const duracaoS = gravado ? c.duracaoDoArquivoS : ORIGINAL_S;
    if (duracaoS === "nao-abre") throw new Error("não abriu");
    if (gravado && c.cancelarAoAbrirOArquivo) controle.abort();
    return { el: {}, largura: 720, altura: 1280, duracaoS, soltar: () => soltos.push(blob.type) };
  },
  tocarAteOFim: async (_v: unknown, aoQuadro: (t: number) => void) => c.quadros.forEach(aoQuadro),
}));
vi.mock("../src/lib/video/quadroComOverlay", () => ({
  criarTela: () => ({ canvas: { captureStream: () => ({ getVideoTracks: () => [{ stop: () => {} }] }) } }),
  criarDesenhista: () => () => {},
}));

class Gravador {
  static isTypeSupported = () => true;
  state = "inactive";
  mimeType = "video/mp4";
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  private parou = () => {};
  start() {
    this.state = "recording";
  }
  addEventListener(_: string, f: () => void) {
    this.parou = f;
  }
  stop() {
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob(["mp4"]) });
    this.parou();
  }
}

beforeEach(() => {
  vi.stubGlobal("MediaRecorder", Gravador);
  vi.stubGlobal("MediaStream", class {});
  vi.stubGlobal(
    "AudioContext",
    class {
      createMediaStreamDestination = () => ({ stream: { getAudioTracks: () => [] } });
      createMediaElementSource = () => ({ connect: () => {} });
      resume = async () => {};
      close = async () => {};
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

async function exportar(cenario: Cenario): Promise<string> {
  c = cenario;
  controle = new AbortController();
  soltos = [];
  const { motorTempoReal } = await import("../src/lib/video/motorTempoReal");
  const entrada = { video: new Blob(["webm"], { type: "video/webm" }), desenho: {} as never };
  return motorTempoReal.exportar({ entrada, aoProgresso: () => {}, sinal: controle.signal }).then(
    (b) => b.type,
    (e: Error) => e.message,
  );
}

describe("motor tempo real: duração do exportado", () => {
  it("quadros até o fim e arquivo inteiro: entrega", async () => {
    expect(await exportar({ quadros: [0, 19.3], duracaoDoArquivoS: 19.4 })).toBe("video/mp4");
  });
  it("os quadros param antes do fim: joga", async () => {
    expect(await exportar({ quadros: [0, 6.6], duracaoDoArquivoS: 19.4 })).toBe("vídeo curto: 6.6 s de 19.4 s");
  });
  it("o arquivo gravado sai curto: joga", async () => {
    expect(await exportar({ quadros: [0, 19.3], duracaoDoArquivoS: 6.7 })).toBe("vídeo curto: 6.7 s de 19.4 s");
  });
  it("cancelado ao conferir o arquivo: joga e solta os dois vídeos", async () => {
    expect(await exportar({ quadros: [0, 19.3], duracaoDoArquivoS: 19.4, cancelarAoAbrirOArquivo: true })).toContain("cancelada");
    expect(soltos.sort()).toEqual(["video/mp4", "video/webm"]);
  });
  it("arquivo sem duração legível: entrega", async () => {
    expect(await exportar({ quadros: [0, 19.3], duracaoDoArquivoS: null })).toBe("video/mp4");
    expect(await exportar({ quadros: [0, 19.3], duracaoDoArquivoS: "nao-abre" })).toBe("video/mp4");
  });
});
