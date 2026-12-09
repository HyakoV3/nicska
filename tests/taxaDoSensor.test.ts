import { describe, expect, it } from "vitest";
import { MedidorDeTaxa, guardarTaxaDoSensor, intervaloDeclaradoMs, reiniciarTaxaDoSensor, taxaBaixa, ultimaTaxaDoSensor } from "../src/lib/taxaDoSensor";
import { porcentagem } from "../src/lib/trilha";

/** Uma série de amostras: `n` leituras a cada `passoMs`, a partir de `t0` (0), com o `interval` declarado pelo evento (nenhum). */
type Serie = { n: number; passoMs: number; t0?: number; interval?: number };

const alimentar = (m: MedidorDeTaxa, s: Serie) => {
  let r: number | null = null;
  for (let i = 0; i < s.n; i++) r = m.amostra((s.t0 ?? 0) + i * s.passoMs, s.interval);
  return r;
};

describe("taxa do sensor de movimento", () => {
  it("mede pela diferença de timeStamp", () => {
    expect(alimentar(new MedidorDeTaxa(), { n: 20, passoMs: 16.67 })).toBe(60);
    expect(alimentar(new MedidorDeTaxa(), { n: 20, passoMs: 20 })).toBe(50);
    expect(alimentar(new MedidorDeTaxa(), { n: 20, passoMs: 100 })).toBe(10);
  });
  it("não dá taxa com poucos dados", () => {
    const m = new MedidorDeTaxa();
    expect(alimentar(m, { n: 3, passoMs: 20 })).toBeNull();
  });
  it("usa interval quando existe (ms ou s)", () => {
    expect(intervaloDeclaradoMs(16)).toBe(16);
    expect(intervaloDeclaradoMs(0.016)).toBeCloseTo(16);
    expect(intervaloDeclaradoMs(0)).toBeNull();
    expect(intervaloDeclaradoMs(undefined)).toBeNull();
    expect(intervaloDeclaradoMs(NaN)).toBeNull();
    // timeStamps com jitter, mas o interval do evento manda
    const m = new MedidorDeTaxa();
    let r: number | null = null;
    for (let i = 0; i < 10; i++) r = m.amostra(i * 7, 20);
    expect(r).toBe(50);
  });
  it("a mediana ignora saltos de pausa", () => {
    const m = new MedidorDeTaxa();
    alimentar(m, { n: 15, passoMs: 20 });
    m.amostra(15 * 20 + 5000); // app voltou de segundo plano
    expect(m.taxa()).toBe(50);
    expect(alimentar(m, { n: 10, passoMs: 20, t0: 15 * 20 + 5000 + 20 })).toBe(50);
  });
  it("uma rajada de leituras atrasadas não derruba a taxa", () => {
    const m = new MedidorDeTaxa();
    const r = alimentar(m, { n: 25, passoMs: 20 });
    m.amostra(25 * 20 + 400);
    expect(r).toBe(50);
    expect(m.taxa()).toBe(50);
  });
  it("guarda o último valor e avisa abaixo de 30 Hz", () => {
    reiniciarTaxaDoSensor();
    expect(ultimaTaxaDoSensor()).toBeNull();
    guardarTaxaDoSensor(60);
    guardarTaxaDoSensor(null);
    expect(ultimaTaxaDoSensor()).toBe(60);
    expect(taxaBaixa(29)).toBe(true);
    expect(taxaBaixa(30)).toBe(false);
  });
});

describe("trilha preenchida", () => {
  it("porcentagem do valor entre min e max", () => {
    expect(porcentagem(5, { min: 0, max: 10 })).toBe(50);
    expect(porcentagem(1.5, { min: 1, max: 2 })).toBe(50);
    expect(porcentagem(-3, { min: 0, max: 10 })).toBe(0);
    expect(porcentagem(99, { min: 0, max: 10 })).toBe(100);
    expect(porcentagem(1, { min: 5, max: 5 })).toBe(0);
    expect(porcentagem(NaN, { min: 0, max: 10 })).toBe(0);
  });
});
