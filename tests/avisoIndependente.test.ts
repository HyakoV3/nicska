import { beforeEach, describe, expect, it, vi } from "vitest";
import { lerAvisoIndependenteVisto, salvarAvisoIndependenteVisto } from "../src/lib/preferencias";

// localStorage simples, em memória.
let mem: Record<string, string>;
beforeEach(() => {
  mem = {};
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => (k in mem ? mem[k] : null),
    setItem: (k: string, v: string) => {
      mem[k] = String(v);
    },
  });
});

describe("aviso 'aplicativo independente' de Ajustes (Concordo)", () => {
  it("começa à vista; depois do Concordo, some e a escolha fica guardada", () => {
    expect(lerAvisoIndependenteVisto()).toBe(false);
    salvarAvisoIndependenteVisto();
    expect(lerAvisoIndependenteVisto()).toBe(true);
    expect(mem["prefs.avisoIndependenteVisto"]).toBe('{"visto":true}');
  });

  it("armazenamento com lixo volta a mostrar o aviso (nunca esconde sem o Concordo)", () => {
    mem["prefs.avisoIndependenteVisto"] = "{ quebrado";
    expect(lerAvisoIndependenteVisto()).toBe(false);
    mem["prefs.avisoIndependenteVisto"] = '{"visto":"sim"}';
    expect(lerAvisoIndependenteVisto()).toBe(false);
  });

  it("sem armazenamento, o aviso continua à vista e nada lança", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("sem armazenamento");
      },
      setItem: () => {
        throw new Error("sem armazenamento");
      },
    });
    expect(lerAvisoIndependenteVisto()).toBe(false);
    expect(() => salvarAvisoIndependenteVisto()).not.toThrow();
  });
});
