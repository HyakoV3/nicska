import { describe, expect, it } from "vitest";
import { lerPercurso } from "../src/lib/documento/percurso";
import { camposDe, percursoEditado } from "../src/lib/edicaoPercurso";
import { avaliarMetas } from "../src/lib/metas";

const BASE = { id: "a", nome: "Bill Drill", criado_em: 1 };

describe("metas do percurso", () => {
  it("tempo em centésimos e hit factor", () => {
    const m = { meta_tempo_ms: 3000, meta_hf: 8 };
    expect(avaliarMetas(m, { n: 6, totalMs: 3004, hf: 9 })).toEqual([
      { tipo: "tempo", meta: 3000, bateu: true, falta: 0 },
      { tipo: "hf", meta: 8, bateu: true, falta: 0 },
    ]);
    expect(avaliarMetas(m, { n: 6, totalMs: 3250, hf: 7.5 })).toEqual([
      { tipo: "tempo", meta: 3000, bateu: false, falta: 250 },
      { tipo: "hf", meta: 8, bateu: false, falta: 0.5 },
    ]);
  });
  it("sem total, sem HF ou com disparos a menos não avalia", () => {
    expect(avaliarMetas({ meta_tempo_ms: 3000 }, { n: 0, totalMs: null, hf: null })).toEqual([]);
    expect(avaliarMetas({ meta_hf: 8 }, { n: 6, totalMs: 3000, hf: null })).toEqual([]);
    expect(avaliarMetas({ meta_tempo_ms: 3000, disparos_minimos: 6 }, { n: 2, totalMs: 900, hf: null })).toEqual([]);
  });
  it("lê do documento e recusa o que não serve", () => {
    expect(lerPercurso({ ...BASE, meta_tempo_ms: 3000, meta_hf: 7.5 }, 0)).toMatchObject({ meta_tempo_ms: 3000, meta_hf: 7.5 });
    expect(() => lerPercurso({ ...BASE, meta_tempo_ms: 0 }, 0)).toThrow();
    expect(() => lerPercurso({ ...BASE, meta_hf: -1 }, 0)).toThrow();
  });
  it("a edição aceita vírgula e os números que o campo numérico entrega", () => {
    const campos = { ...camposDe(BASE), metaTempo: "3,5", metaHf: "7.25", disparos: 6 as unknown as string, pontos: null as unknown as string };
    expect(percursoEditado(BASE, campos)).toMatchObject({ disparos_minimos: 6, meta_tempo_ms: 3500, meta_hf: 7.25 });
    expect(camposDe({ ...BASE, meta_tempo_ms: 3500, meta_hf: 7.25 })).toMatchObject({ metaTempo: "3.5", metaHf: "7.25" });
  });
});
