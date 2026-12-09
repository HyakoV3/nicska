// SPIKE S1 (EXPERIMENTAL, descartável): intervalos entre os estalos de um teste de áudio.
import { arredondar } from "./estatisticasNumeros";

/** Intervalos (ms) entre estalos consecutivos; `tempos` em segundos. Não depende de onde a gravação começou. */
export function intervalosEntreEstalos(tempos: number[]): number[] {
  const saida: number[] = [];
  for (let i = 1; i < tempos.length; i++) saida.push(arredondar((tempos[i]! - tempos[i - 1]!) * 1000));
  return saida;
}

/** Diferença (ms, `b` menos `a`) entre os intervalos de duas execuções, na mesma ordem; nulo se o número de estalos difere (não dá para parear). */
export function diferencaDeIntervalos(a: number[], b: number[]): number[] | null {
  if (a.length === 0 || a.length !== b.length) return null;
  return a.map((x, i) => arredondar(b[i]! - x));
}
