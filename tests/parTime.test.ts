import { describe, expect, it } from "vitest";
import { ParTime, type EstadoDoPar } from "../src/lib/parTime";
import { lerPar, parPadrao, salvarPar } from "../src/lib/preferencias";

type Item = { em: number; fn: () => void };

/** Um relógio falso: `em` agenda, `passar` avança disparando na ordem (e deixa o `await` de cada passo terminar). */
class Relogio {
  private agora = 0;
  private fila: Item[] = [];

  em = (ms: number, fn: () => void) => {
    const item = { em: this.agora + ms, fn };
    this.fila.push(item);
    return () => void (this.fila = this.fila.filter((x) => x !== item));
  };

  async passar(ms: number): Promise<void> {
    const ate = this.agora + ms;
    for (let prox = this.proximo(ate); prox; prox = this.proximo(ate)) await this.disparar(prox);
    this.agora = ate;
  }

  private proximo(ate: number): Item | undefined {
    return this.fila.filter((x) => x.em <= ate).sort((a, b) => a.em - b.em)[0];
  }

  private async disparar(item: Item): Promise<void> {
    this.fila.splice(this.fila.indexOf(item), 1);
    this.agora = item.em;
    item.fn();
    await new Promise((r) => setTimeout(r, 0));
  }
}

function cenario() {
  const log: unknown[] = [];
  const relogio = new Relogio();
  const apito = (nome: string) => ({ agendar: async (s: number) => void log.push([nome, s]), cancelar: () => {} });
  const aoMudar = (e: EstadoDoPar) => void log.push(`${e.fase} ${e.rep}`);
  const par = new ParTime({ partida: apito("partida"), par: apito("par"), em: relogio.em, sortear: () => 0, aoMudar });
  return { par, log, passar: (ms: number) => relogio.passar(ms) };
}

const PEDIDO = { atrasoMinMs: 1000, atrasoMaxMs: 4000, parMs: 2500, repeticoes: 2, descansoMs: 3000 };

describe("par time", () => {
  it("agenda os dois apitos juntos, descansa, repete e termina", async () => {
    const c = cenario();
    await c.par.iniciar(PEDIDO);
    await c.passar(60_000);
    const rep = (n: number) => [`espera ${n}`, ["partida", 1], ["par", 3.5], `correndo ${n}`];
    expect(c.log).toEqual([...rep(1), "descanso 1", ...rep(2), "parado 0"]);
  });
  it("parar no meio não deixa nada agendado", async () => {
    const c = cenario();
    await c.par.iniciar(PEDIDO);
    await c.passar(1500);
    c.par.parar();
    const n = c.log.length;
    await c.passar(60_000);
    expect(c.log.length).toBe(n);
    expect(c.log.at(-1)).toBe("parado 0");
  });
  it("parar enquanto o áudio agenda não arma a repetição", async () => {
    const c = cenario();
    const indo = c.par.iniciar(PEDIDO);
    c.par.parar();
    await indo;
    await c.passar(60_000);
    expect(c.log.at(-1)).toBe("parado 0");
  });
});

describe("par time sem áudio", () => {
  it("o apito que não agenda para o treino", async () => {
    const log: string[] = [];
    const mudo = { agendar: async () => Promise.reject(new Error("sem áudio")), cancelar: () => {} };
    const par = new ParTime({ partida: mudo, par: mudo, em: () => () => {}, sortear: () => 0, aoMudar: (e) => void log.push(e.fase) });
    await par.iniciar(PEDIDO);
    expect(log).toEqual(["espera", "parado"]);
  });
});

describe("preferências do par time", () => {
  it("padrão, limites e o que foi guardado", () => {
    const m = new Map<string, string>();
    globalThis.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as Storage;
    expect(lerPar()).toEqual(parPadrao());
    salvarPar({ parMs: 999_999, repeticoes: 0, descansoMs: 4000 });
    expect(lerPar()).toEqual({ parMs: 30_000, repeticoes: 1, descansoMs: 4000 });
    salvarPar({ parMs: 2345, repeticoes: 2.5, descansoMs: 4400 });
    expect(lerPar()).toEqual({ parMs: 2300, repeticoes: 3, descansoMs: 4000 });
  });
});
