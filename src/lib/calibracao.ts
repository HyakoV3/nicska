// A calibração assistida da sensibilidade: a pessoa diz quantos tiros deu, o detector roda sobre o áudio guardado em cada sensibilidade e fica a do MEIO da
// maior faixa seguida que acha exatamente esse número (o meio é o que mais aguenta um tiro mais fraco ou um barulho a mais). Puro.
import { LIMITES_TIMER } from "./preferencias";

const { min, max, passo } = LIMITES_TIMER.sensibilidade;
/** Os valores que o controle de sensibilidade aceita (sem os restos da soma em ponto flutuante). */
export const SENSIBILIDADES: readonly number[] = Array.from({ length: Math.round((max - min) / passo) + 1 }, (_, i) => Number((min + i * passo).toFixed(2)));

/** `contar`: quantos tiros o detector acha com essa sensibilidade. Nulo se nenhuma acha exatamente `tiros`. */
export function calibrarSensibilidade(contar: (sensibilidade: number) => number, tiros: number): number | null {
  let melhor: number[] = [];
  let atual: number[] = [];
  for (const s of SENSIBILIDADES) {
    atual = contar(s) === tiros ? [...atual, s] : [];
    if (atual.length > melhor.length) melhor = atual;
  }
  return melhor[Math.floor((melhor.length - 1) / 2)] ?? null;
}
