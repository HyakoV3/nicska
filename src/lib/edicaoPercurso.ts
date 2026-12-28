// A edição de um percurso (Histórico): do que a pessoa digitou ao `Percurso` que se grava. Sem interface.
import type { Percurso } from "./documento";

export type CamposDoPercurso = { nome: string; disparos: string; pontos: string; metaTempo: string; metaHf: string; divisao: string };

export const camposDe = (p: Percurso): CamposDoPercurso => ({ nome: p.nome, disparos: p.disparos_minimos?.toString() ?? "", pontos: p.pontos_maximos?.toString() ?? "", metaTempo: p.meta_tempo_ms ? String(p.meta_tempo_ms / 1000) : "", metaHf: p.meta_hf?.toString() ?? "", divisao: p.divisao ?? "" });

/** O que veio do campo como número (vírgula ou ponto), ou NaN se vazio. O campo `type="number"` entrega número ou nulo, não texto. */
const numero = (v: string): number => (String(v ?? "").trim() === "" ? Number.NaN : Number(String(v).replace(",", ".")));
/** Um inteiro de 1 a `max` ou undefined (campo vazio ou fora da faixa: o dado opcional some). */
const inteiro = (n: number, max: number): number | undefined => (Number.isInteger(n) && n >= 1 && n <= max ? n : undefined);
const positivo = (n: number, max: number): number | undefined => (n > 0 && n <= max ? n : undefined);

/** `{ [chave]: valor }` só quando o valor é "verdadeiro" (campo opcional preenchido). */
const se = <K extends keyof Percurso>(chave: K, valor: Percurso[K] | undefined | null | "" | 0) => (valor ? { [chave]: valor } : {});

/** O percurso com os campos editados (mesmo `id` e `criado_em`); null se o nome está vazio. */
export function percursoEditado(base: Percurso, c: CamposDoPercurso): Percurso | null {
  if (!c.nome.trim()) return null;
  const extras: Partial<Percurso> = {
    ...se("disparos_minimos", inteiro(numero(c.disparos), 500)),
    ...se("pontos_maximos", inteiro(numero(c.pontos), 100000)),
    ...se("meta_tempo_ms", inteiro(Math.round(numero(c.metaTempo) * 1000), 600000)),
    ...se("meta_hf", positivo(numero(c.metaHf), 1000)),
    ...se("divisao", c.divisao),
  };
  return { id: base.id, nome: c.nome.trim().slice(0, 80), ...extras, criado_em: base.criado_em };
}
