import { describe, expect, it } from "vitest";
import { faixaDeRam, lerMemoria, resumirMemoria, type LeituraDeMemoria } from "../src/lib/memoria";

const GB = 2 ** 30;
const MB = 2 ** 20;
const leitura = (o: Partial<LeituraDeMemoria> = {}): LeituraDeMemoria => ({ totalBytes: 4 * GB, livreBytes: 1000 * MB, limiarBytes: 200 * MB, pouca: false, baixaRam: false, ...o });
const vazia = (): LeituraDeMemoria => ({ totalBytes: null, livreBytes: null, limiarBytes: null, pouca: null, baixaRam: null });

describe("lerMemoria", () => {
  it("sem ponte: tudo nulo", () => {
    expect(lerMemoria(null)).toEqual(vazia());
  });
  it("lê o JSON da ponte", () => {
    const p = { leitura: () => JSON.stringify({ totalBytes: 3.7 * GB, livreBytes: 900 * MB, limiarBytes: 150 * MB, pouca: false, baixaRam: true }) };
    expect(lerMemoria(p)).toEqual({ totalBytes: 3.7 * GB, livreBytes: 900 * MB, limiarBytes: 150 * MB, pouca: false, baixaRam: true });
  });
  it("campo que falta ou está errado fica nulo, sem derrubar os outros", () => {
    const p = { leitura: () => JSON.stringify({ totalBytes: "muito", livreBytes: -5, limiarBytes: 100, pouca: "sim", baixaRam: true }) };
    expect(lerMemoria(p)).toEqual({ totalBytes: null, livreBytes: null, limiarBytes: 100, pouca: null, baixaRam: true });
  });
  it("lixo, falha e ponte sem a função não lançam", () => {
    for (const bruto of ["{}", "texto", "null", "[1]", ""]) expect(lerMemoria({ leitura: () => bruto })).toEqual(vazia());
    expect(lerMemoria({ leitura: () => { throw new Error("x"); } })).toEqual(vazia());
    expect(lerMemoria({})).toEqual(vazia());
  });
});

describe("faixaDeRam", () => {
  it("o total do Android vem abaixo do nominal: os cortes ficam um pouco abaixo", () => {
    expect(faixaDeRam(2.9 * GB)).toBe(3);
    expect(faixaDeRam(3.7 * GB)).toBe(4);
    expect(faixaDeRam(5.6 * GB)).toBe(6);
    expect(faixaDeRam(7.5 * GB)).toBe(8);
    expect(faixaDeRam(16 * GB)).toBe(8);
  });
  it("sem número válido, nulo", () => {
    for (const v of [null, 0, -1, Number.NaN, Infinity]) expect(faixaDeRam(v)).toBeNull();
  });
});

describe("resumirMemoria", () => {
  it("sem amostras, ou sem dado nenhum (sem ponte), nulo", () => {
    expect(resumirMemoria([])).toBeNull();
    expect(resumirMemoria([vazia(), vazia()])).toBeNull();
  });
  it("o mínimo da livre e a queda desde a primeira amostra, em MB inteiros", () => {
    const r = resumirMemoria([leitura({ livreBytes: 1000 * MB }), leitura({ livreBytes: 700.4 * MB }), leitura({ livreBytes: 850 * MB })]);
    expect(r).toEqual({ ramFaixaGb: 4, livreMinMb: 700, quedaLivreMb: 300, pouca: false, baixaRam: false, amostras: 3 });
  });
  it("a livre que subiu (outro app soltou memória) vira queda 0, nunca negativa", () => {
    expect(resumirMemoria([leitura({ livreBytes: 500 * MB }), leitura({ livreBytes: 900 * MB })])!.quedaLivreMb).toBe(0);
  });
  it("sem a livre da linha de base, a queda é nula, mas o mínimo vale", () => {
    const r = resumirMemoria([leitura({ livreBytes: null }), leitura({ livreBytes: 600 * MB })])!;
    expect(r.quedaLivreMb).toBeNull();
    expect(r.livreMinMb).toBe(600);
  });
  it("pouca memória em qualquer amostra vale; o total vai em faixa, nunca cru", () => {
    const r = resumirMemoria([leitura({ pouca: false }), leitura({ pouca: true, totalBytes: 3.71 * GB })])!;
    expect(r.pouca).toBe(true);
    expect(r.ramFaixaGb).toBe(4);
    expect(JSON.stringify(r)).not.toContain(String(3.71 * GB));
  });
});
