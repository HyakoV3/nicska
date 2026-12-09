// A3: o fps que a câmera configurou abaixo do pedido (pouca luz, economia de energia) aparece no relatório e na tela; o `min` do frameRate recua sem falhar.
import { describe, expect, it, vi } from "vitest";
import { laboratorioPadrao, overlayPadrao } from "../src/lib/preferencias";
import { abrirCameraComRecuo } from "../src/lib/video/camera";
import { MedidorDeDesempenho, ambienteDoAparelho, type ConfigDaCamera } from "../src/lib/video/desempenho";
import { restricoesDaCamera } from "../src/lib/video/formato";
import { cameraLenta, fpsAbaixoDoPedido, fpsDoFluxo } from "../src/lib/video/fpsDaCamera";

const erro = (name: string) => Object.assign(new Error(name), { name });
const fluxo = (s: { width?: number; height?: number; frameRate?: number }) => ({ getVideoTracks: () => [{ getSettings: () => s }] }) as unknown as MediaStream;
const minimoDe = (r: MediaStreamConstraints) => ((r.video as MediaTrackConstraints).frameRate as ConstrainDoubleRange).min;

describe("fps abaixo do pedido (tolerância de 0,8x)", () => {
  it.each([
    [30, 30, false],
    [30, 29.97, false],
    [30, 24, false],
    [30, 23.9, true],
    [30, 15, true],
    [60, 48, false],
    [60, 30, true],
    [30, null, false],
    [30, undefined, false],
    [30, 0, false],
    [30, Number.NaN, false],
  ])("pedido %d, configurado %s → %s", (pedido, configurado, abaixo) => {
    expect(fpsAbaixoDoPedido(pedido, configurado)).toBe(abaixo);
  });
  it("cameraLenta: o par pedido/configurado só quando está abaixo", () => {
    expect(cameraLenta(30, 15)).toEqual({ fpsPedido: 30, fpsConfigurado: 15 });
    expect(cameraLenta(30, 30)).toBeNull();
    expect(cameraLenta(30, null)).toBeNull();
  });
  it("fpsDoFluxo: o frameRate do getSettings da primeira faixa, ou nulo", () => {
    expect(fpsDoFluxo(fluxo({ frameRate: 15 }))).toBe(15);
    expect(fpsDoFluxo(fluxo({}))).toBeNull();
    expect(fpsDoFluxo(null)).toBeNull();
    expect(fpsDoFluxo({ getVideoTracks: () => [] } as unknown as MediaStream)).toBeNull();
  });
});

describe("restrições com mínimo de fps", () => {
  it.each([
    [30, 24],
    [60, 48],
  ] as const)("%d fps pede min %d; sem a opção, só o ideal (o comportamento de antes)", (fps, min) => {
    expect(restricoesDaCamera("traseira", { altura: 720, fps }, true).video).toMatchObject({ frameRate: { ideal: fps, min } });
    expect((restricoesDaCamera("traseira", { altura: 720, fps }).video as MediaTrackConstraints).frameRate).toEqual({ ideal: fps });
  });
});

describe("abrir a câmera com o mínimo de fps e recuo", () => {
  it("pede primeiro com o mínimo; aberta, diz o fps configurado", async () => {
    const abrir = vi.fn().mockResolvedValue(fluxo({ width: 1280, height: 720, frameRate: 30 }));
    const r = await abrirCameraComRecuo(abrir, "traseira", { altura: 720, fps: 30 });
    expect(abrir).toHaveBeenCalledTimes(1);
    expect(minimoDe(abrir.mock.calls[0][0])).toBe(24);
    expect(r).toMatchObject({ fpsConfigurado: 30, fpsAbaixo: false });
  });
  it("OverconstrainedError com o mínimo: abre de novo só com o ideal (como antes) e avisa se veio abaixo", async () => {
    const abrir = vi.fn().mockRejectedValueOnce(erro("OverconstrainedError")).mockResolvedValueOnce(fluxo({ width: 1280, height: 720, frameRate: 15 }));
    const r = await abrirCameraComRecuo(abrir, "traseira", { altura: 720, fps: 30 });
    expect(abrir).toHaveBeenCalledTimes(2);
    expect(minimoDe(abrir.mock.calls[1][0])).toBeUndefined();
    expect(r).toMatchObject({ fpsConfigurado: 15, fpsAbaixo: true, recuou: false });
  });
  it("falha do aparelho com o mínimo também recua para o ideal: o mínimo nunca impede a câmera de abrir", async () => {
    const abrir = vi.fn().mockRejectedValueOnce(erro("NotReadableError")).mockResolvedValueOnce(fluxo({ frameRate: 30 }));
    await expect(abrirCameraComRecuo(abrir, "traseira", { altura: 1080, fps: 30 })).resolves.toMatchObject({ fpsAbaixo: false });
    expect(abrir).toHaveBeenCalledTimes(2);
  });
  it("permissão negada e câmera ausente não tentam de novo", async () => {
    for (const nome of ["NotAllowedError", "NotFoundError"]) {
      const abrir = vi.fn().mockRejectedValue(erro(nome));
      await expect(abrirCameraComRecuo(abrir, "traseira", { altura: 720, fps: 30 })).rejects.toThrow(nome);
      expect(abrir).toHaveBeenCalledTimes(1);
    }
  });
  it("tempo esgotado não tenta de novo (dobraria a espera do Standby)", async () => {
    const abrir = vi.fn().mockRejectedValue(erro("TimeoutError"));
    await expect(abrirCameraComRecuo(abrir, "traseira", { altura: 720, fps: 30 })).rejects.toThrow();
    expect(abrir).toHaveBeenCalledTimes(1);
  });
  it("4K que falha com e sem o mínimo recua para 1080p30, de novo com o mínimo primeiro", async () => {
    const abrir = vi.fn().mockRejectedValueOnce(erro("OverconstrainedError")).mockRejectedValueOnce(erro("NotReadableError")).mockResolvedValueOnce(fluxo({ width: 1920, height: 1080, frameRate: 30 }));
    const r = await abrirCameraComRecuo(abrir, "traseira", { altura: 2160, fps: 30 });
    expect(abrir).toHaveBeenCalledTimes(3);
    expect(abrir.mock.calls[2][0].video).toMatchObject({ height: { ideal: 1080 }, frameRate: { ideal: 30, min: 24 } });
    expect(r).toMatchObject({ recuou: true, entregue: { altura: 1080, fps: 30 } });
  });
  it("sem getSettings (aparelho que não diz): sem aviso", async () => {
    const r = await abrirCameraComRecuo(vi.fn().mockResolvedValue(fluxo({})), "traseira", { altura: 720, fps: 30 });
    expect(r).toMatchObject({ fpsConfigurado: null, fpsAbaixo: false });
  });
});

describe("relatório de desempenho: cameraLenta (campo opcional, versao 1)", () => {
  it.each([
    [{ largura: 1280, altura: 720, fps: 15 }, { fpsPedido: 30, fpsConfigurado: 15 }],
    [{ largura: 1280, altura: 720, fps: 30 }, undefined],
    [{ largura: 1280, altura: 720, fps: 24 }, undefined],
    [null, undefined],
  ])("câmera configurada em %o com 30 pedidos → %o (ausente sem o dado ou dentro de 0,8x)", (camera: ConfigDaCamera | null, lenta) => {
    let agora = 0;
    const m = new MedidorDeDesempenho({ pedirQuadro: () => 1, cancelarQuadro: () => {}, agora: () => agora, agoraIso: () => "2026-12-09T10:00:00.000Z", cameraReal: () => camera });
    m.iniciar({ app: "teste", ambiente: ambienteDoAparelho({}), qualidadePedida: { altura: 720, fps: 30 }, cameraPedida: "traseira", overlay: overlayPadrao(), laboratorio: laboratorioPadrao() });
    agora = 1000;
    const r = m.parar()!;
    expect(r.cameraLenta).toEqual(lenta);
    expect("cameraLenta" in r).toBe(lenta !== undefined);
  });
});
