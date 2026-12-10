import { describe, expect, it } from "vitest";
import { maximoDe, minimoDe } from "../src/lib/extremos";
import { derivaDoRelogio } from "../src/lib/spike/estatisticasRelogio";
import { resumirFps } from "../src/lib/spike/estatisticasFps";
import { histograma } from "../src/lib/distribuicoes";
import { instanteNaLinha, janelaDaLinha, posicaoNaLinha, reprocessar } from "../src/lib/revisao";

const MUITAS = 500_000;

describe("máximo e mínimo sem estourar a pilha (R25)", () => {
  it("maximoDe e minimoDe com 500 mil itens e iguais ao Math na lista vazia", () => {
    const xs = Array.from({ length: MUITAS }, (_, i) => i);
    expect(maximoDe(xs)).toBe(MUITAS - 1);
    expect(minimoDe(xs)).toBe(0);
    expect(maximoDe([])).toBe(-Infinity);
    expect(minimoDe([])).toBe(Infinity);
  });
  it("resumirFps com 500 mil quadros", () => {
    const t = Array.from({ length: MUITAS }, (_, i) => i * 16 + (i === 777 ? 40 : 0));
    const r = resumirFps(t);
    expect(r.quadros).toBe(MUITAS);
    expect(r.maiorIntervaloMs).toBe(56);
  });
  it("derivaDoRelogio com 500 mil amostras", () => {
    const a = Array.from({ length: MUITAS }, (_, i) => ({ perfMs: i * 10, ctxS: (i * 10 + (i === 9 ? 5 : 0)) / 1000 }));
    const r = derivaDoRelogio(a);
    expect(r.derivaMaximaMs).toBe(5);
    expect(r.maiorSaltoMs).toBe(5);
  });
  it("histograma com 500 mil valores", () => {
    const f = histograma(Array.from({ length: MUITAS }, (_, i) => i % 1000));
    expect(f.reduce((s, x) => s + x.n, 0)).toBe(MUITAS);
  });
});

describe("janelaDaLinha com duração inválida (R26)", () => {
  it("NaN, Infinity e negativa dão uma janela finita e coerente", () => {
    expect(janelaDaLinha([1480, 2700], NaN)).toEqual({ iniMs: -500, fimMs: 4200 });
    expect(janelaDaLinha([1480, 2700], Infinity)).toEqual({ iniMs: -500, fimMs: 4200 });
    expect(janelaDaLinha([], NaN)).toEqual({ iniMs: -500, fimMs: 3000 });
    expect(janelaDaLinha([1480], -5).fimMs).toBe(1000);
    const j = janelaDaLinha([1480], NaN);
    expect(Number.isFinite(posicaoNaLinha(1000, j))).toBe(true);
    expect(Number.isFinite(instanteNaLinha(0.5, j))).toBe(true);
  });
});

describe("reprocessar com taxa inválida (R27)", () => {
  it.each([0, NaN, -48000, Infinity])("taxa %s devolve null", (taxa) => {
    expect(reprocessar({ amostras: new Float32Array(4800), taxa }, { zeroEstimadoS: 0.5 })).toBeNull();
  });
});
