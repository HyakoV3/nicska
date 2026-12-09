import { beforeEach, describe, expect, it, vi } from "vitest";
import { CHAVE_MODO_LEVE, TAXA_LEVE_HZ, definirModoLeve, deveSugerir, dispensarSugestao, lerModoLeve, memoriaDoAparelho, modoLeveLigado, previaSemImagemEfetiva, taxaEfetiva } from "../src/lib/modoLeve";

// localStorage simples, em memória; `recusa` simula armazenamento cheio.
let mem: Record<string, string>;
let recusa: boolean;
beforeEach(() => {
  mem = {};
  recusa = false;
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => (k in mem ? mem[k] : null),
    setItem: (k: string, v: string) => {
      if (recusa) throw new Error("cheio");
      mem[k] = String(v);
    },
  });
  vi.stubGlobal("navigator", {});
});

describe("modo leve: preferência", () => {
  it("padrão: tudo desligado", () => {
    expect(lerModoLeve()).toEqual({ ligado: false, dispensado: false });
    expect(modoLeveLigado()).toBe(false);
  });
  it("lixo guardado vale desligado; só true liga", () => {
    for (const lixo of ["[1,2]", "texto", "null", '{"ligado":"sim","dispensado":1}', '{"ligado":1}']) {
      mem[CHAVE_MODO_LEVE] = lixo;
      expect(lerModoLeve()).toEqual({ ligado: false, dispensado: false });
    }
    mem[CHAVE_MODO_LEVE] = '{"ligado":true}';
    expect(lerModoLeve()).toEqual({ ligado: true, dispensado: false });
  });
  it("ligar guarda e já encerra a sugestão; desligar também", () => {
    definirModoLeve(true);
    expect(lerModoLeve()).toEqual({ ligado: true, dispensado: true });
    definirModoLeve(false);
    expect(lerModoLeve()).toEqual({ ligado: false, dispensado: true });
  });
  it("'agora não' dispensa sem ligar (e sem desligar o que já estava)", () => {
    dispensarSugestao();
    expect(lerModoLeve()).toEqual({ ligado: false, dispensado: true });
    mem[CHAVE_MODO_LEVE] = '{"ligado":true,"dispensado":false}';
    dispensarSugestao();
    expect(lerModoLeve()).toEqual({ ligado: true, dispensado: true });
  });
  it("armazenamento recusa: a escolha vale na sessão", () => {
    recusa = true;
    definirModoLeve(true);
    expect(modoLeveLigado()).toBe(true);
    recusa = false;
    definirModoLeve(false); // volta a gravar e limpa a reserva
    expect(modoLeveLigado()).toBe(false);
  });
  it("sem localStorage: desligado, sem lançar", () => {
    vi.stubGlobal("localStorage", undefined);
    expect(lerModoLeve()).toEqual({ ligado: false, dispensado: false });
  });
});

describe("modo leve: sugestão por RAM", () => {
  const livre = { ligado: false, dispensado: false };
  it("só com RAM conhecida e até 4 GB", () => {
    expect(deveSugerir({ memoria: 2, pref: livre })).toBe(true);
    expect(deveSugerir({ memoria: 4, pref: livre })).toBe(true);
    expect(deveSugerir({ memoria: 8, pref: livre })).toBe(false);
    expect(deveSugerir({ memoria: null, pref: livre })).toBe(false);
  });
  it("some depois de ligada ou dispensada", () => {
    expect(deveSugerir({ memoria: 2, pref: { ligado: true, dispensado: false } })).toBe(false);
    expect(deveSugerir({ memoria: 2, pref: { ligado: false, dispensado: true } })).toBe(false);
  });
  it("memoriaDoAparelho desconfia do navegador", () => {
    expect(memoriaDoAparelho()).toBeNull();
    for (const [v, esperado] of [[4, 4], [0, null], [-1, null], ["4", null], [Number.NaN, null], [Infinity, null]] as const) {
      vi.stubGlobal("navigator", { deviceMemory: v });
      expect(memoriaDoAparelho()).toBe(esperado);
    }
  });
});

describe("modo leve: taxa do cronômetro", () => {
  it("desligado, vale a do Laboratório", () => {
    expect(taxaEfetiva(60, false)).toBe(60);
    expect(taxaEfetiva(30, false)).toBe(30);
  });
  it("ligado, nunca passa de 10 Hz e nunca sobe a que já era menor", () => {
    expect(taxaEfetiva(60, true)).toBe(TAXA_LEVE_HZ);
    expect(taxaEfetiva(30, true)).toBe(TAXA_LEVE_HZ);
    expect(taxaEfetiva(5, true)).toBe(5);
  });
});

describe("modo leve: prévia sem imagem na corrida", () => {
  it("a chave do Laboratório sozinha liga, com ou sem o modo leve", () => {
    expect(previaSemImagemEfetiva({ previaSemImagem: true, modoLeveComPrevia: false }, false)).toBe(true);
    expect(previaSemImagemEfetiva({ previaSemImagem: true, modoLeveComPrevia: false }, true)).toBe(true);
  });
  it("\"modo leve inclui a prévia\" só vale com o modo leve ligado", () => {
    expect(previaSemImagemEfetiva({ previaSemImagem: false, modoLeveComPrevia: true }, true)).toBe(true);
    expect(previaSemImagemEfetiva({ previaSemImagem: false, modoLeveComPrevia: true }, false)).toBe(false);
  });
  it("padrão: o modo leve ligado NÃO tira a imagem da prévia", () => {
    expect(previaSemImagemEfetiva({ previaSemImagem: false, modoLeveComPrevia: false }, true)).toBe(false);
    expect(previaSemImagemEfetiva({ previaSemImagem: false, modoLeveComPrevia: false }, false)).toBe(false);
  });
});
