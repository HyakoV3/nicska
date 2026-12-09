import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Faixa, Fluxo, montar, texto } from "./gravadorDeVideoFalsos";

// O gravador do vídeo com a câmera e o MediaRecorder falsos (tests/gravadorDeVideoFalsos.ts): o ciclo de vida e a V1c (prévia emprestada e alinhamento com o áudio).

beforeEach(() => vi.spyOn(console, "warn").mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

describe("GravadorDeVideo: ciclo de vida", () => {
  it("app oculto (interromper): o vídeo fica parcial e a câmera é solta; o microfone segue; o parar do fim não o desmarca", async () => {
    const { v, banco, gravadores, cameras, microfone, pedido } = montar();
    await v.iniciar(pedido);
    gravadores[0].pedaco("a");
    await v.interromper();
    expect(v.gravando).toBe(false);
    expect(cameras[0].faixas[0].parada).toBe(true);
    expect(microfone.faixas[0].parada).toBe(false);
    await v.parar();
    expect(await banco.metaDoVideo("t1")).toMatchObject({ parcial: true });
    expect(await texto(await banco.video("t1"))).toBe("afim");
  });
  it("a câmera cai no meio (faixa encerrada) ou o gravador falha: parcial", async () => {
    const a = montar();
    await a.v.iniciar(a.pedido);
    a.cameras[0].faixas[0].emitir("ended");
    await a.v.parar();
    expect(await a.banco.metaDoVideo("t1")).toMatchObject({ parcial: true });
    const b = montar();
    await b.v.iniciar(b.pedido);
    b.gravadores[0].onerror!();
    await b.v.parar();
    expect(await b.banco.metaDoVideo("t1")).toMatchObject({ parcial: true });
  });
  it("uma escrita que falha (espaço cheio) para o vídeo como parcial, sem lançar", async () => {
    const { v, banco, gravadores, cameras, pedido } = montar();
    await v.iniciar(pedido);
    vi.spyOn(banco, "gravarPedaco").mockRejectedValueOnce(new Error("QuotaExceededError"));
    gravadores[0].pedaco("a");
    await vi.waitFor(() => expect(v.gravando).toBe(false)); // parou sozinho, ainda no meio da tentativa
    expect(cameras[0].faixas[0].parada).toBe(true);
    await v.parar();
    expect(await banco.metaDoVideo("t1")).toMatchObject({ parcial: true });
  });
  it("cancelar solta a câmera na hora e apaga o vídeo", async () => {
    const { v, banco, gravadores, cameras, pedido } = montar();
    await v.iniciar(pedido);
    gravadores[0].pedaco("a");
    await v.cancelar();
    expect(cameras[0].faixas[0].parada).toBe(true);
    expect(gravadores[0].state).toBe("inactive");
    expect(await banco.metaDoVideo("t1")).toBeNull();
    expect(await banco.video("t1")).toBeNull();
  });
  it("cancelada enquanto a câmera abria: a câmera que chega é solta e nada é gravado", async () => {
    let chegar!: (f: Fluxo) => void;
    const { v, banco, gravadores, cameras, pedido } = montar({ camera: () => new Promise<Fluxo>((ok) => (chegar = ok)) });
    const p = v.iniciar(pedido);
    await Promise.resolve();
    await v.cancelar();
    chegar(new Fluxo([new Faixa("video")]));
    await p;
    expect(cameras[0].faixas[0].parada).toBe(true);
    expect(gravadores).toHaveLength(0);
    expect(await banco.metaDoVideo("t1")).toBeNull();
  });
  it("descartada sem salvar (nova tentativa) apaga o vídeo anterior; salvo (confirmado), ele fica", async () => {
    const { v, banco, pedido } = montar();
    await v.iniciar(pedido);
    await v.parar();
    await v.iniciar({ ...pedido, id: "t2" });
    await v.parar();
    await vi.waitFor(async () => expect(await banco.metaDoVideo("t1")).toBeNull()); // apagado pela faxina, depois do fim do t2 (A6)
    await v.confirmar({ id: "t2", limites: { bytes: 1024 * 1024 * 1024, dias: 30 } });
    await v.cancelar();
    expect(await banco.metaDoVideo("t2")).not.toBeNull();
  });
  it("confirmar aplica a retenção; uma limpeza que falha não lança", async () => {
    const { v, banco, pedido } = montar();
    const limpar = vi.spyOn(banco, "limparVideos").mockRejectedValueOnce(new Error("banco fechado"));
    await v.iniciar(pedido);
    await v.parar();
    const limites = { bytes: 100, dias: 7 };
    await expect(v.confirmar({ id: "t1", limites })).resolves.toBeUndefined();
    await vi.waitFor(() => expect(limpar).toHaveBeenCalledWith(limites, ["t1"])); // a retenção vai pela faxina, depois (A6)
    await v.confirmar({ id: "t1", limites: { bytes: 1, dias: null } });
    await vi.waitFor(() => expect(limpar).toHaveBeenCalledTimes(2)); // a segunda limpeza rodou: a fila seguiu depois da falha
    await v.parar();
    expect(await banco.metaDoVideo("t1")).not.toBeNull(); // e o vídeo recém-confirmado ficou, mesmo maior que o espaço
  });
});

describe("GravadorDeVideo: V1c (prévia emprestada e alinhamento com o áudio)", () => {
  it("com a prévia ligada, grava o fluxo DELA sem abrir outra câmera e não o para ao fim (a prévia segue)", async () => {
    const { v, abrirCamera, gravadores, pedido } = montar();
    const previa = new Fluxo([new Faixa("video")]);
    expect(await v.iniciar({ ...pedido, fluxoDaPrevia: () => previa as unknown as MediaStream })).toBeNull();
    expect(abrirCamera).not.toHaveBeenCalled();
    expect(gravadores[0].fluxo.getVideoTracks()[0]).toBe(previa.faixas[0]);
    await v.parar();
    expect(previa.faixas[0].parada).toBe(false);
    await v.iniciar({ ...pedido, id: "t2", fluxoDaPrevia: () => previa as unknown as MediaStream });
    await v.cancelar();
    expect(previa.faixas[0].parada).toBe(false);
  });
  it("prévia com a faixa já encerrada: abre a câmera ele mesmo, como sem prévia", async () => {
    const { v, abrirCamera, pedido } = montar();
    const morta = Object.assign(new Faixa("video"), { readyState: "ended" });
    expect(await v.iniciar({ ...pedido, fluxoDaPrevia: () => new Fluxo([morta]) as unknown as MediaStream })).toBeNull();
    expect(abrirCamera).toHaveBeenCalledTimes(1);
  });
  it("guarda quanto depois do áudio o vídeo começou, no mesmo relógio", async () => {
    const { v, banco, fabricas, pedido } = montar();
    (fabricas as { agora?: () => number }).agora = () => 1350.4;
    await v.iniciar({ ...pedido, inicioDoAudioMs: 1000 });
    await v.parar();
    expect(await banco.metaDoVideo("t1")).toMatchObject({ inicioDoVideoMs: 350 });
  });
  it("sem o início do áudio, o deslocamento é 0 (como as metas antigas)", async () => {
    const { v, banco, pedido } = montar();
    await v.iniciar(pedido);
    await v.parar();
    expect(await banco.metaDoVideo("t1")).toMatchObject({ inicioDoVideoMs: 0 });
  });
  it("confirmar guarda o zero no áudio (ms) da Revisão; sem vídeo, nada acontece", async () => {
    const { v, banco, pedido } = montar();
    await v.iniciar(pedido);
    await v.parar();
    await v.confirmar({ id: "t1", limites: { bytes: 1024 * 1024 * 1024, dias: null }, zeroNoAudioS: 2.3456 });
    expect(await banco.metaDoVideo("t1")).toMatchObject({ zeroNoAudioMs: 2346 });
    await v.confirmar({ id: "sem-video", limites: { bytes: 1024 * 1024 * 1024, dias: null }, zeroNoAudioS: 1 });
    expect(await banco.metaDoVideo("sem-video")).toBeNull();
  });
});
