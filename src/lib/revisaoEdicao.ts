// Edição à mão dos disparos de uma tentativa: apagar, inserir e achar o disparo mais perto de um toque. Funções puras. Os instantes são ms desde o apito.

/** Os disparos de uma tentativa em revisão e o que a pessoa mudou à mão (vai para `editada` no JSON). */
export type Edicao = { disparosMs: number[]; apagados: number; inseridos: number };

export const edicaoDe = (disparosMs: readonly number[]): Edicao => ({ disparosMs: [...disparosMs], apagados: 0, inseridos: 0 });

export const foiEditada = (e: Edicao): boolean => e.apagados > 0 || e.inseridos > 0;

/** Dois disparos mais perto que isto (ms) são o mesmo para quem insere: o toque não cria um duplicado ao lado de outro. */
export const DISTANCIA_MINIMA_MS = 20;

/** Tira o disparo `indice`. Índice inválido não muda nada. */
export function apagarDisparo(e: Edicao, indice: number): Edicao {
  if (!Number.isInteger(indice) || indice < 0 || indice >= e.disparosMs.length) return e;
  return { ...e, disparosMs: e.disparosMs.filter((_, i) => i !== indice), apagados: e.apagados + 1 };
}

/** Põe um disparo em `ms` (arredondado), mantendo a ordem. Antes do apito, negativo ou colado a outro (< 20 ms), não insere. */
export function inserirDisparo(e: Edicao, ms: number): Edicao {
  if (!Number.isFinite(ms)) return e;
  const v = Math.round(ms);
  if (v < 0 || e.disparosMs.some((d) => Math.abs(d - v) < DISTANCIA_MINIMA_MS)) return e;
  const disparosMs = [...e.disparosMs, v].sort((a, b) => a - b);
  return { ...e, disparosMs, inseridos: e.inseridos + 1 };
}

/** O disparo mais perto de `ms` dentro de `toleranciaMs`, ou -1 (em empate de distância vale o último). */
export function disparoPerto(disparosMs: readonly number[], alvo: { ms: number; toleranciaMs: number }): number {
  const dentro = disparosMs.map((d, i) => ({ i, x: Math.abs(d - alvo.ms) })).filter((o) => o.x <= alvo.toleranciaMs);
  return dentro.reduce((m, o) => (o.x <= m.x ? o : m), { i: -1, x: Infinity }).i;
}
