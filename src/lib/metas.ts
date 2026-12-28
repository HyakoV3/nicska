// As metas do percurso (tempo máximo e hit factor mínimo, opcionais) contra uma tentativa. Puro. O tempo se compara em centésimos, como o HF e a tela.
import type { Percurso } from "./documento";

export type Metas = Pick<Percurso, "meta_tempo_ms" | "meta_hf" | "disparos_minimos">;
export type Feito = { n: number; totalMs: number | null; hf: number | null };
/** `falta`: quanto faltou (ms no tempo, pontos de HF no hit factor); 0 quando bateu. */
export type Avaliacao = { tipo: "tempo" | "hf"; meta: number; bateu: boolean; falta: number };

const centesimos = (ms: number) => Math.round(ms / 10);
const avaliacao = (tipo: Avaliacao["tipo"], meta: number, falta: number): Avaliacao => ({ tipo, meta, bateu: falta <= 0, falta: Math.max(0, falta) });

/** Só o que dá para avaliar: sem meta, sem total (ou sem HF) ou com menos disparos que o percurso pede, não há o que dizer. */
export function avaliarMetas(m: Metas, f: Feito): Avaliacao[] {
  if (f.totalMs === null || f.n < (m.disparos_minimos ?? 0)) return [];
  const saida: Avaliacao[] = [];
  if (m.meta_tempo_ms) saida.push(avaliacao("tempo", m.meta_tempo_ms, (centesimos(f.totalMs) - centesimos(m.meta_tempo_ms)) * 10));
  if (m.meta_hf && f.hf !== null) saida.push(avaliacao("hf", m.meta_hf, m.meta_hf - f.hf));
  return saida;
}
