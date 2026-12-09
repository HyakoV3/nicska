import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { timerPadrao } from "../src/lib/preferencias";
import type { FabricasDeVideo } from "../src/lib/video/fabricasDeVideo";
import { qualidadePadrao } from "../src/lib/video/formato";
import { GravadorDeVideo, type LojaDeVideos } from "../src/lib/video/gravadorDeVideo";
import { standbyPodeComecar } from "../src/lib/video/previa";
import { montar, nl } from "./timerFalsos";

// A1 (auditoria de vídeo, rodada 1): a câmera lenta. O Standby da tela cheia pode começar antes de a prévia ficar pronta; o gravador só abre a câmera
// depois do microfone, e nesse meio tempo a prévia costuma chegar. O fluxo dela tem de ser lido NA HORA em que o gravador abre (e não no toque do
// Standby, quando ainda era nulo), senão o gravador abre a câmera uma segunda vez: ou falha (só áudio) ou toma a câmera da prévia.

class Faixa {
  readyState = "live";
  constructor(readonly kind: "audio" | "video") {}
  addEventListener() {}
  removeEventListener() {}
  stop() {
    this.readyState = "ended";
  }
}
class Fluxo {
  constructor(readonly faixas: Faixa[]) {}
  getTracks = () => this.faixas;
  getVideoTracks = () => this.faixas.filter((f) => f.kind === "video");
  getAudioTracks = () => this.faixas.filter((f) => f.kind === "audio");
}

class GravadorMudo {
  state = "inactive";
  mimeType = "video/webm";
  start() {}
  stop() {}
}

function gravadorFalso() {
  const compostos: Fluxo[] = [];
  const abrirCamera = vi.fn(async () => new Fluxo([new Faixa("video")]));
  const fabricas = {
    temCamera: () => true,
    formato: () => "video/webm",
    abrirCamera,
    compor: (faixas: Faixa[]) => (compostos.push(new Fluxo(faixas)), compostos.at(-1)),
    gravador: () => new GravadorMudo(),
  } as unknown as FabricasDeVideo;
  const loja: LojaDeVideos = { iniciarVideo: async () => {}, gravarPedaco: async () => {}, finalizarVideo: async () => {}, apagarVideo: async () => {}, limparVideos: async () => [] };
  return { v: new GravadorDeVideo(loja, fabricas), abrirCamera, compostos };
}

beforeEach(() => vi.spyOn(console, "warn").mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

describe("A1: a prévia que fica pronta enquanto o microfone abre", () => {
  it("o gravador usa a câmera da prévia e não abre outra", async () => {
    const { v, abrirCamera, compostos } = gravadorFalso();
    const { t, escuta } = montar({ video: v });
    Object.assign(escuta, { fluxoDoMicrofone: new Fluxo([new Faixa("audio")]) });
    let microfoneAbriu!: () => void;
    escuta.iniciar.mockImplementationOnce(() => new Promise<void>((ok) => (microfoneAbriu = ok)));
    let fluxoDaPrevia: Fluxo | null = null; // a prévia ainda ligando no toque do Standby (o recuo de 8 s da tela cheia venceu)
    const iniciando = t.iniciar(timerPadrao(), { camera: "traseira", qualidade: qualidadePadrao(), fluxoDaPrevia: () => fluxoDaPrevia as unknown as MediaStream | null });
    fluxoDaPrevia = new Fluxo([new Faixa("video")]); // a câmera da prévia chegou enquanto o microfone abria
    microfoneAbriu();
    await iniciando;
    await nl();
    expect(abrirCamera).not.toHaveBeenCalled();
    expect(compostos[0].getVideoTracks()[0]).toBe(fluxoDaPrevia.faixas[0]);
  });
});

describe("A1: a tela cheia não começa o Standby enquanto a prévia liga", () => {
  it("com imagem, já; sem imagem, só depois da espera E com a prévia parada (falhou, desligada); nunca no meio da abertura da câmera", () => {
    expect(standbyPodeComecar({ temImagem: true, ligando: false, esperaVencida: false })).toBe(true);
    expect(standbyPodeComecar({ temImagem: false, ligando: false, esperaVencida: false })).toBe(false);
    expect(standbyPodeComecar({ temImagem: false, ligando: false, esperaVencida: true })).toBe(true); // a prévia falhou: segue (o gravador tenta, ou só áudio)
    expect(standbyPodeComecar({ temImagem: false, ligando: true, esperaVencida: true })).toBe(false); // a corrida do A1: a câmera ainda abrindo (ex.: a permissão na tela)
  });
});
