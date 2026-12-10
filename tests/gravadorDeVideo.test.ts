import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LIMITE_DA_CAMERA_MS, ouvirPedacosDoVideo, type LojaDeVideos } from "../src/lib/video/gravadorDeVideo";
import { qualidadePadrao } from "../src/lib/video/formato";
import { Faixa, Fluxo, erro, montar, texto } from "./gravadorDeVideoFalsos";

// O gravador do vídeo com a câmera e o MediaRecorder falsos (tests/gravadorDeVideoFalsos.ts): a falha segura (só áudio) e a gravação. A câmera de verdade fica no e2e.
// O ciclo de vida e a V1c estão em tests/gravadorDeVideoCicloDeVida.test.ts.

beforeEach(() => vi.spyOn(console, "warn").mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

describe("GravadorDeVideo: falha segura (só áudio)", () => {
  it("câmera negada: segue só com áudio e diz por quê; o microfone fica intocado", async () => {
    const { v, microfone, pedido } = montar({ camera: () => Promise.reject(erro("NotAllowedError")) });
    expect(await v.iniciar(pedido)).toBe("negada");
    expect(v.gravando).toBe(false);
    expect(microfone.faixas[0].parada).toBe(false);
  });
  it("sem câmera, câmera não encontrada ou outra falha", async () => {
    expect(await montar({ temCamera: false }).v.iniciar(montar().pedido)).toBe("sem_camera");
    const nao = montar({ camera: () => Promise.reject(erro("NotFoundError")) });
    expect(await nao.v.iniciar(nao.pedido)).toBe("sem_camera");
    const lida = montar({ camera: () => Promise.reject(erro("NotReadableError")) });
    expect(await lida.v.iniciar(lida.pedido)).toBe("falhou");
  });
  it("sem formato de vídeo: nem abre a câmera", async () => {
    const { v, abrirCamera, pedido } = montar({ formato: null });
    expect(await v.iniciar(pedido)).toBe("sem_formato");
    expect(abrirCamera).not.toHaveBeenCalled();
  });
  it("o gravador de vídeo não abre: solta a câmera e segue só com áudio", async () => {
    const { v, cameras, pedido, banco } = montar({ gravadorFalha: true });
    expect(await v.iniciar(pedido)).toBe("falhou");
    expect(cameras[0].faixas[0].parada).toBe(true);
    expect(await banco.metaDoVideo("t1")).toBeNull();
  });
  it("câmera que não responde: desiste no limite e solta a câmera que chegar depois", async () => {
    vi.useFakeTimers();
    let chegar!: (f: Fluxo) => void;
    const tarde = new Fluxo([new Faixa("video")]);
    const { v, pedido } = montar({ camera: () => new Promise<Fluxo>((ok) => (chegar = ok)) });
    const p = v.iniciar(pedido);
    await vi.advanceTimersByTimeAsync(LIMITE_DA_CAMERA_MS);
    expect(await p).toBe("falhou");
    chegar(tarde);
    await vi.runAllTimersAsync();
    expect(tarde.faixas[0].parada).toBe(true);
    vi.useRealTimers();
  });
});

describe("GravadorDeVideo: gravar", () => {
  it("câmera própria + áudio do microfone num fluxo composto, pedaços de 1 s, na qualidade pedida", async () => {
    const { v, gravadores, abrirCamera, fabricas, microfone, pedido } = montar();
    expect(await v.iniciar(pedido)).toBeNull();
    expect(abrirCamera.mock.calls[0][0]).toMatchObject({ audio: false, video: { height: { ideal: 720 }, frameRate: { ideal: 30 } } });
    const g = gravadores[0];
    expect(g.state).toBe("recording");
    expect(g.fatia).toBe(1000);
    expect(g.fluxo.getAudioTracks()).toEqual(microfone.faixas);
    expect(g.fluxo.getVideoTracks()).toHaveLength(1);
    expect(fabricas.gravador).toHaveBeenCalledWith(expect.anything(), "video/webm;codecs=vp8,opus", qualidadePadrao());
  });
  it("um gravador que não passou pelo construtor (mock) não lança ao ouvir pedaços", () => {
    const solto = ouvirPedacosDoVideo({} as never, () => {});
    expect(() => solto()).not.toThrow();
  });
  it("o gancho dos pedaços avisa a cada pedaço com dados (o vazio não conta), cancela e não atrapalha se o ouvinte falhar", async () => {
    const { v, gravadores, banco, pedido } = montar();
    const avisos: number[] = [];
    const soltar = ouvirPedacosDoVideo(v, () => void avisos.push(1));
    ouvirPedacosDoVideo(v, () => {
      throw new Error("ouvinte com defeito");
    });
    expect(await v.iniciar(pedido)).toBeNull();
    gravadores[0].pedaco("a");
    gravadores[0].pedaco("");
    expect(avisos).toHaveLength(1);
    gravadores[0].pedaco("c");
    expect(avisos).toHaveLength(2);
    soltar();
    gravadores[0].pedaco("b");
    expect(avisos).toHaveLength(2);
    await v.parar();
    expect(banco).toBeDefined(); // os pedaços seguiram para o banco apesar do ouvinte que falhou (conferido no teste dos pedaços em ordem)
  });
  it("os pedaços vão ao banco em ordem; parar normal = inteiro (parcial false), câmera solta, microfone intocado", async () => {
    const { v, banco, gravadores, cameras, microfone, pedido } = montar();
    await v.iniciar(pedido);
    ["a", "b", "", "c"].forEach((t) => gravadores[0].pedaco(t));
    await v.parar();
    expect(await texto(await banco.video("t1"))).toBe("abcfim");
    expect(await banco.metaDoVideo("t1")).toMatchObject({ pedacos: 4, parcial: false, tipo: "video/webm;codecs=vp8,opus" });
    expect(cameras[0].faixas[0].parada).toBe(true);
    expect(microfone.faixas[0].parada).toBe(false);
  });
  it("pedaços chegando rápido com escritas lentas: uma escrita por vez, na ordem de chegada", async () => {
    let ativas = 0;
    let maximo = 0;
    const ordem: number[] = [];
    const loja: LojaDeVideos = {
      iniciarVideo: async () => {},
      gravarPedaco: async ({ n }) => {
        maximo = Math.max(maximo, ++ativas);
        await new Promise((r) => setTimeout(r, (7 - n) % 3));
        ordem.push(n);
        ativas--;
      },
      finalizarVideo: async () => {},
      apagarVideo: async () => {},
      limparVideos: async () => [],
    };
    const { v, gravadores, pedido } = montar({}, loja);
    await v.iniciar(pedido);
    for (let i = 0; i < 6; i++) gravadores[0].pedaco(`p${i}`);
    await v.parar();
    expect(ordem).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(maximo).toBe(1);
  });
});
