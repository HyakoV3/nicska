import { describe, expect, it } from "vitest";
import { nomeDoTeste, restricoesDoTeste, roteiroDoTeste, type PedidoDeTeste } from "../src/lib/video/cameraEstrategias";

const pedido = (o: Partial<PedidoDeTeste> = {}): PedidoDeTeste => ({ altura: 720, fps: 60, estrategia: "ideal", gravador: false, ...o });
const video = (p: PedidoDeTeste) => restricoesDoTeste(p).video as MediaTrackConstraints;

describe("restricoesDoTeste", () => {
  it("ideal pede a resolução e a taxa como ideal, sem áudio", () => {
    expect(restricoesDoTeste(pedido())).toEqual({
      audio: false,
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 } },
    });
  });
  it("exato pede resolução e taxa exatas", () => {
    expect(video(pedido({ estrategia: "exato" }))).toMatchObject({ width: { exact: 1280 }, height: { exact: 720 }, frameRate: { exact: 60 } });
  });
  it("minimo pede a taxa como mínimo (pedindo a taxa cheia)", () => {
    expect(video(pedido({ estrategia: "minimo", fps: 30 }))).toMatchObject({ width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { min: 30, ideal: 30 } });
  });
  it("so-fps não pede resolução, só a taxa exata", () => {
    expect(video(pedido({ estrategia: "so-fps", altura: 1080 }))).toEqual({ facingMode: { ideal: "environment" }, frameRate: { exact: 60 } });
  });
  it("a câmera frontal vira user; a traseira, environment", () => {
    expect(video(pedido())).toMatchObject({ facingMode: { ideal: "environment" } });
    expect(restricoesDoTeste(pedido(), "frontal").video).toMatchObject({ facingMode: { ideal: "user" } });
  });
  it("a resolução de cada altura", () => {
    expect(video(pedido({ altura: 480, estrategia: "exato" }))).toMatchObject({ width: { exact: 640 } });
    expect(video(pedido({ altura: 720, estrategia: "exato" }))).toMatchObject({ width: { exact: 1280 } });
    expect(video(pedido({ altura: 1080, estrategia: "exato" }))).toMatchObject({ width: { exact: 1920 } });
  });
});

describe("roteiroDoTeste", () => {
  it("rapido: 720p a 30 e 60 nas estratégias ideal e exata, mais uma gravação em 720p60", () => {
    const roteiro = roteiroDoTeste("rapido");
    expect(roteiro).toHaveLength(5);
    expect(roteiro.filter((p) => p.gravador)).toEqual([{ altura: 720, fps: 60, estrategia: "ideal", gravador: true }]);
    expect(roteiro.some((p) => p.altura === 720 && p.fps === 30 && p.estrategia === "exato" && !p.gravador)).toBe(true);
  });
  it("completo: 480p, 720p e 1080p × 30 e 60 × quatro estratégias, mais duas gravações", () => {
    const roteiro = roteiroDoTeste("completo");
    expect(roteiro).toHaveLength(26);
    expect(roteiro.filter((p) => !p.gravador)).toHaveLength(24);
    expect(roteiro.filter((p) => p.gravador)).toEqual([
      { altura: 720, fps: 30, estrategia: "ideal", gravador: true },
      { altura: 720, fps: 60, estrategia: "ideal", gravador: true },
    ]);
    expect(new Set(roteiro.map((p) => `${p.altura}-${p.fps}-${p.estrategia}-${p.gravador}`)).size).toBe(roteiro.length);
  });
  it("nome curto do pedido", () => {
    expect(nomeDoTeste(pedido())).toBe("720p60 · ideal");
    expect(nomeDoTeste(pedido({ estrategia: "exato", gravador: true }))).toBe("720p60 · exato · grava");
  });
});
