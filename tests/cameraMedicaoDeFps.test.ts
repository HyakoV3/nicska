import { describe, expect, it } from "vitest";
import { resumirQuadros } from "../src/lib/video/cameraQuadros";

const instantes = (fps: number, n: number): number[] => Array.from({ length: n }, (_, i) => Math.round((i * 1000 * 100) / fps) / 100);

describe("resumirQuadros", () => {
  it("60 fps constantes: 60 quadros em 1 s, sem lentos", () => {
    const r = resumirQuadros(instantes(60, 61), 33);
    expect(r.n).toBe(61);
    expect(r.duracaoMs).toBe(1000);
    expect(r.fps).toBe(60);
    expect(r.p50Ms).toBe(16.67);
    expect(r.maxMs).toBe(16.67);
    expect(r.lentos).toBe(0);
    expect(r.limiarMs).toBe(33);
  });
  it("30 fps constantes: o mesmo limiar de 60 acusa todos os intervalos como lentos", () => {
    const r = resumirQuadros(instantes(30, 31), 33);
    expect(r.fps).toBe(30);
    expect(r.p50Ms).toBe(33.33);
    expect(r.lentos).toBe(30);
  });
  it("um intervalo longo (quadro perdido) conta como lento", () => {
    const r = resumirQuadros([0, 16.67, 33.34, 300, 316.67], 33);
    expect(r.lentos).toBe(1);
    expect(r.maxMs).toBe(266.66);
  });
  it("sem quadros ou com um só: n e duração, fps nulo", () => {
    expect(resumirQuadros([], 33)).toMatchObject({ n: 0, duracaoMs: 0, fps: null, lentos: 0 });
    expect(resumirQuadros([100], 33)).toMatchObject({ n: 1, duracaoMs: 0, fps: null, lentos: 0 });
  });
});
