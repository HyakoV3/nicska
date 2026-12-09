// Envelope do áudio para a tela: o pico absoluto por fatia e a decimação para a linha do tempo. Funções puras.
import type { AudioDecodificado } from "./revisaoReprocesso";

/** O pico absoluto das amostras em `[ini, fim)`. */
function pico(amostras: ArrayLike<number>, { ini, fim }: { ini: number; fim: number }): number {
  let m = 0;
  for (let i = ini; i < fim; i++) m = Math.max(m, Math.abs(amostras[i]));
  return m;
}

/** O envelope para a tela: o pico absoluto de cada fatia de `1000 / pontosPorSegundo` ms. */
export function envelopeParaTela({ amostras, taxa }: AudioDecodificado, pontosPorSegundo = 200): Float32Array {
  const fatia = Math.max(1, Math.round(taxa / pontosPorSegundo));
  const out = new Float32Array(Math.ceil(amostras.length / fatia));
  for (let p = 0; p < out.length; p++) out[p] = pico(amostras, { ini: p * fatia, fim: Math.min(amostras.length, (p + 1) * fatia) });
  return out;
}

/** O máximo de pontos do envelope que a linha do tempo desenha (a figura tem 1000 unidades de largura: mais que isso é traço invisível). */
export const PONTOS_MAXIMOS_DA_LINHA = 1000;

/**
 * Os índices `[ini, fim)` do envelope decimados em no máximo `maximo` pontos: cada ponto é o PICO do grupo (o contorno visual não perde um tiro).
 * Devolve `{ indice, pico }` por grupo, onde `indice` é o do primeiro ponto do grupo (para posicionar). Com até `maximo` pontos, devolve todos como estão.
 * As opções são `{ ini, fim, maximo }`, com `maximo` padrão `PONTOS_MAXIMOS_DA_LINHA`.
 */
export function decimarEnvelope(envelope: ArrayLike<number>, { ini, fim, maximo = PONTOS_MAXIMOS_DA_LINHA }: { ini: number; fim: number; maximo?: number }): { indice: number; pico: number }[] {
  const a = Math.max(0, ini);
  const b = Math.min(envelope.length, fim);
  const n = b - a;
  if (n <= 0) return [];
  const grupo = Math.max(1, Math.ceil(n / Math.max(1, maximo)));
  const out: { indice: number; pico: number }[] = [];
  for (let i = a; i < b; i += grupo) {
    let m = 0;
    for (let k = i; k < Math.min(b, i + grupo); k++) m = Math.max(m, envelope[k]);
    out.push({ indice: i, pico: m });
  }
  return out;
}
