import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fabricasDoNavegador } from "../src/lib/escutaNavegador";

// A12: o contexto de áudio da escuta nasce com o `latencyHint` da chave do Laboratório (padrão "interactive", o de sempre).
let mem: Record<string, string>;
const opcoes: unknown[] = [];
beforeEach(() => {
  mem = {};
  opcoes.length = 0;
  vi.stubGlobal("localStorage", { getItem: (k: string) => (k in mem ? mem[k] : null), setItem: (k: string, v: string) => (mem[k] = v) });
  vi.stubGlobal(
    "AudioContext",
    class {
      constructor(o: unknown) {
        opcoes.push(o);
      }
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

describe("contexto da escuta", () => {
  it("sem a chave guardada (ou sem armazenamento) pede interactive, como sempre", () => {
    fabricasDoNavegador.contexto();
    vi.stubGlobal("localStorage", undefined);
    fabricasDoNavegador.contexto();
    expect(opcoes).toEqual([{ latencyHint: "interactive" }, { latencyHint: "interactive" }]);
  });
  it("com balanced no Laboratório, pede balanced; valor estranho vale interactive", () => {
    mem["prefs.laboratorio"] = JSON.stringify({ latenciaDaEscuta: "balanced" });
    fabricasDoNavegador.contexto();
    mem["prefs.laboratorio"] = JSON.stringify({ latenciaDaEscuta: "playback" });
    fabricasDoNavegador.contexto();
    expect(opcoes).toEqual([{ latencyHint: "balanced" }, { latencyHint: "interactive" }]);
  });
});
