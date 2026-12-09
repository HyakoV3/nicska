// A10: caracterização do que a Revisão calcula ao abrir e ao reprocessar (o reprocesso do detector e o envelope da linha do tempo). Os números ficam presos num
// snapshot: tirar a conta da thread principal (Worker, revisaoTrabalho.ts) não pode mudar nenhum deles.
import { describe, expect, it } from "vitest";
import { envelopeParaTela, reprocessar, type OpcoesReprocesso } from "../src/lib/revisao";
import { calcularForaDaTela, type TrabalhadorDaRevisao } from "../src/lib/revisaoTrabalho";
import { TrabalhadorFalso, type Anotacao } from "./revisaoTrabalhadorFalso";

const SR = 48000;
function ruidoFixo(semente: number) {
  let s = semente;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff - 0.5;
  };
}
/** Apito em `apito` s e tiros nos instantes `tiros` (s), com ruído de fundo fixo. */
function sinal(duracao: number, { apito, tiros }: { apito: number | null; tiros: number[] }): Float32Array {
  const x = new Float32Array(Math.round(duracao * SR));
  const r = ruidoFixo(5);
  for (let i = 0; i < x.length; i++) x[i] = 0.004 * r();
  if (apito !== null) for (let i = 0; i < SR / 2; i++) x[Math.round(apito * SR) + i] += 0.5 * Math.min(1, i / 96) * Math.sin((2 * Math.PI * 2700 * i) / SR);
  for (const t of tiros) {
    const rr = ruidoFixo(Math.round(t * 1000));
    for (let i = 0; i < SR && Math.round(t * SR) + i < x.length; i++) x[Math.round(t * SR) + i] += (0.7 * Math.exp(-i / SR / 0.015) + 0.084 * Math.exp(-i / SR / 0.25)) * 2 * rr();
  }
  return x;
}

/** Um resumo exato do envelope para o snapshot: tamanho, soma em float64 e os bytes de alguns pontos. */
function digest(e: Float32Array) {
  let soma = 0;
  for (const v of e) soma += v;
  return { n: e.length, soma, amostra: [0, 1, 200, 600, 601, 1200, e.length - 1].map((i) => e[i]) };
}

const bytes = (e: Float32Array | null) => (e ? Buffer.from(e.buffer, e.byteOffset, e.byteLength).toString("base64") : null);

const casos: { nome: string; x: Float32Array; o: OpcoesReprocesso }[] = [
  { nome: "apito e quatro tiros, ajustes padrão", x: sinal(8, { apito: 1.0, tiros: [3.0, 3.25, 3.5, 5.0] }), o: { opcoes: {}, zeroEstimadoS: 1.02, inicioOriginal: "detectado" } },
  { nome: "sensibilidade e tempo morto mudados", x: sinal(8, { apito: 1.0, tiros: [3.0, 3.06, 3.5, 5.0] }), o: { opcoes: { sensibilidade: 0.3, tempoMortoMs: 120 }, zeroEstimadoS: 1.0, inicioOriginal: "detectado" } },
  { nome: "modo fone (estimado)", x: sinal(6, { apito: null, tiros: [2.0, 2.4] }), o: { opcoes: {}, zeroEstimadoS: 0.75, inicioOriginal: "estimado" } },
  { nome: "sem apito e sem zero: nulo", x: sinal(4, { apito: null, tiros: [2.0] }), o: { opcoes: {}, zeroEstimadoS: null } },
];

describe("o que a Revisão calcula (caracterização)", () => {
  for (const c of casos) {
    it(c.nome, () => {
      const r = reprocessar({ amostras: c.x, taxa: SR }, c.o);
      const env = r ? envelopeParaTela({ amostras: c.x, taxa: SR }) : null;
      expect({ r, envelope: env && digest(env) }).toMatchSnapshot();
    });
  }
});

describe("fora da thread principal dá o mesmo, bit a bit", () => {
  for (const c of casos) {
    it(c.nome, async () => {
      const r = reprocessar({ amostras: c.x, taxa: SR }, c.o);
      const env = r ? envelopeParaTela({ amostras: c.x, taxa: SR }) : null;
      const copia = new Float32Array(c.x);
      const log: Anotacao[] = [];
      const fora = await calcularForaDaTela({ amostras: copia, taxa: SR, reprocesso: c.o, envelope: true }, { transferir: true, criar: () => new TrabalhadorFalso(log) });
      expect(fora.reprocessado).toEqual(r);
      expect(bytes(fora.envelope)).toBe(bytes(env));
      expect(bytes(fora.amostras)).toBe(bytes(c.x));
      expect(log).toEqual(["transferiu", "abrir", "terminou"]);
    });
  }
  it("reprocessar copia (as amostras ficam na tela) e não devolve envelope", async () => {
    const c = casos[1];
    const log: Anotacao[] = [];
    const fora = await calcularForaDaTela({ amostras: c.x, taxa: SR, reprocesso: c.o, envelope: false }, { transferir: false, criar: () => new TrabalhadorFalso(log) });
    expect(fora.reprocessado).toEqual(reprocessar({ amostras: c.x, taxa: SR }, c.o));
    expect(fora.envelope).toBeNull();
    expect(fora.amostras).toBe(c.x);
    expect(log).toEqual(["copiou", "reprocessar", "terminou"]);
  });
  it("só o envelope (a volta da tela cheia): sem reprocesso", async () => {
    const c = casos[0];
    const fora = await calcularForaDaTela({ amostras: new Float32Array(c.x), taxa: SR, reprocesso: null, envelope: true }, { transferir: true, criar: () => new TrabalhadorFalso() });
    expect(fora.reprocessado).toBeNull();
    expect(bytes(fora.envelope)).toBe(bytes(envelopeParaTela({ amostras: c.x, taxa: SR })));
  });
  it("sem Worker (a criação falha), calcula aqui mesmo com o mesmo resultado", async () => {
    const c = casos[0];
    const fora = await calcularForaDaTela({ amostras: c.x, taxa: SR, reprocesso: c.o, envelope: true }, { transferir: true, criar: () => { throw new Error("sem Worker"); } });
    expect(fora.reprocessado).toEqual(reprocessar({ amostras: c.x, taxa: SR }, c.o));
    expect(bytes(fora.envelope)).toBe(bytes(envelopeParaTela({ amostras: c.x, taxa: SR })));
    expect(fora.amostras).toBe(c.x);
  });
  it("o Worker que falha antes de receber as amostras: calcula aqui; o que falha depois de recebê-las transferidas rejeita", async () => {
    const c = casos[0];
    const recusa: TrabalhadorDaRevisao = { onmessage: null, onerror: null, postMessage: () => { throw new DOMException("x", "DataCloneError"); }, terminate: () => {} };
    const a = await calcularForaDaTela({ amostras: c.x, taxa: SR, reprocesso: c.o, envelope: true }, { transferir: true, criar: () => recusa });
    expect(a.reprocessado).toEqual(reprocessar({ amostras: c.x, taxa: SR }, c.o));
    const quebra: TrabalhadorDaRevisao = { onmessage: null, onerror: null, postMessage: () => queueMicrotask(() => quebra.onerror?.(new Event("error") as ErrorEvent)), terminate: () => {} };
    await expect(calcularForaDaTela({ amostras: new Float32Array(c.x), taxa: SR, reprocesso: c.o, envelope: true }, { transferir: true, criar: () => quebra })).rejects.toThrow();
  });
});
