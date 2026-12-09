import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FabricasDeVideo } from "../src/lib/video/fabricasDeVideo";
import { qualidadePadrao } from "../src/lib/video/formato";
import { GravadorDeVideo, type LojaDeVideos, type PedidoDeVideo } from "../src/lib/video/gravadorDeVideo";
import { ESPERA_DA_FAXINA_MS } from "../src/lib/video/guardaDoVideo";

// A6: apagar o vídeo anterior e a retenção não entram na fila do banco na frente do começo da gravação (faxina em prioridade baixa).
// A11: o ouvinte de `ended` sai da faixa da câmera ao fim (a da prévia é emprestada e segue viva entre tentativas).

class Faixa {
  readyState = "live";
  readonly ouvintes = new Set<() => void>();
  readonly kind = "video";
  addEventListener(_n: string, f: () => void) {
    this.ouvintes.add(f);
  }
  removeEventListener(_n: string, f: () => void) {
    this.ouvintes.delete(f);
  }
  stop() {}
}
const fluxo = (f: Faixa) => ({ getTracks: () => [f], getVideoTracks: () => [f], getAudioTracks: () => [] }) as unknown as MediaStream;

class Gravador {
  state = "inactive";
  mimeType = "video/webm";
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onerror: (() => void) | null = null;
  onstop: (() => void) | null = null;
  start() {
    this.state = "recording";
  }
  stop() {
    this.state = "inactive";
    queueMicrotask(() => this.onstop?.());
  }
}

let diario: string[] = [];
const loja: LojaDeVideos = {
  iniciarVideo: async (id) => void diario.push(`iniciar ${id}`),
  gravarPedaco: async (id, n) => void diario.push(`pedaco ${id} ${n}`),
  finalizarVideo: async (id) => void diario.push(`finalizar ${id}`),
  apagarVideo: async (id) => void diario.push(`apagar ${id}`),
  limparVideos: async (_l, manter) => (diario.push(`limpar [${manter}]`), []),
};

function montar() {
  const gravadores: Gravador[] = [];
  const fabricas = {
    temCamera: () => true,
    formato: () => "video/webm",
    abrirCamera: async () => fluxo(new Faixa()),
    compor: (f: unknown) => f,
    gravador: () => (gravadores.push(new Gravador()), gravadores.at(-1)),
  } as unknown as FabricasDeVideo;
  const v = new GravadorDeVideo(loja, fabricas);
  const previa = new Faixa();
  const pedido: PedidoDeVideo = { id: "t1", audio: null, camera: "traseira", qualidade: qualidadePadrao(), fluxoDaPrevia: () => fluxo(previa) };
  return { v, gravadores, previa, pedido };
}

beforeEach(() => {
  diario = [];
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe("A6: a faxina do banco em prioridade baixa", () => {
  it("o vídeo descartado só é apagado depois que a próxima gravação termina, nunca na frente do começo dela", async () => {
    const { v, gravadores, pedido } = montar();
    await v.iniciar(pedido);
    await v.parar();
    await v.iniciar({ ...pedido, id: "t2" }); // nova tentativa sem salvar a t1
    gravadores[1].ondataavailable!({ data: new Blob(["a"]) });
    await vi.advanceTimersByTimeAsync(ESPERA_DA_FAXINA_MS * 3); // gravando: a faxina não entra, por mais que espere
    expect(diario).toEqual(["iniciar t1", "finalizar t1", "iniciar t2", "pedaco t2 0"]);
    await v.parar();
    await vi.advanceTimersByTimeAsync(0);
    expect(diario).toEqual(["iniciar t1", "finalizar t1", "iniciar t2", "pedaco t2 0", "finalizar t2", "apagar t1"]);
  });

  it("cancelada sem nova gravação: apagada depois da espera", async () => {
    const { v, pedido } = montar();
    await v.iniciar(pedido);
    const apagado = v.cancelar();
    await vi.advanceTimersByTimeAsync(ESPERA_DA_FAXINA_MS - 1);
    expect(diario).not.toContain("apagar t1");
    await vi.advanceTimersByTimeAsync(1);
    await apagado;
    expect(diario.at(-1)).toBe("apagar t1");
  });

  it("a retenção ao salvar não espera (o salvar segue) e roda depois, protegendo também o vídeo pendente de quando ela rodar", async () => {
    const { v, pedido } = montar();
    await v.iniciar(pedido);
    await v.parar();
    await v.confirmar("t1", { bytes: 1, dias: null }); // não fica preso à faxina
    await v.iniciar({ ...pedido, id: "t2" });
    await vi.advanceTimersByTimeAsync(ESPERA_DA_FAXINA_MS);
    expect(diario).not.toContain("limpar [t1,t2]");
    await v.parar();
    await vi.advanceTimersByTimeAsync(0);
    expect(diario.slice(-2)).toEqual(["finalizar t2", "limpar [t1,t2]"]);
  });
});

describe("A11: o ouvinte de `ended` sai da faixa da prévia ao fim", () => {
  it("parada ou cancelada, a faixa emprestada fica sem ouvinte", async () => {
    const { v, previa, pedido } = montar();
    await v.iniciar(pedido);
    expect(previa.ouvintes.size).toBe(1);
    await v.parar();
    expect(previa.ouvintes.size).toBe(0);
    await v.iniciar({ ...pedido, id: "t2" });
    void v.cancelar(); // a promessa só termina quando a faxina apagar o t2
    expect(previa.ouvintes.size).toBe(0);
  });
});
