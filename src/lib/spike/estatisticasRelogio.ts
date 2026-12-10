// SPIKE S1 (EXPERIMENTAL, descartável): deriva entre o relógio do áudio e o `performance.now()`.
import { arredondar } from "./estatisticasNumeros";
import { maximoDe } from "../extremos";

export type AmostraDeRelogio = { perfMs: number; ctxS: number };
export type Deriva = { derivaMaximaMs: number; maiorSaltoMs: number };

/** Compara o relógio do `AudioContext` com o `performance.now()`: se o áudio travou ou o contexto parou, o desvio cresce de uma amostra para a outra. */
export function derivaDoRelogio(amostras: AmostraDeRelogio[]): Deriva {
  if (amostras.length < 2) return { derivaMaximaMs: 0, maiorSaltoMs: 0 };
  const a0 = amostras[0]!;
  const desvios = amostras.map((a) => (a.ctxS - a0.ctxS) * 1000 - (a.perfMs - a0.perfMs));
  const saltos = desvios.slice(1).map((d, i) => Math.abs(d - desvios[i]!));
  return { derivaMaximaMs: arredondar(maximoDe(desvios.map(Math.abs))), maiorSaltoMs: arredondar(maximoDe(saltos)) };
}
