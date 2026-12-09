// As opções do detector (src/lib/detectorIncremental.ts), o que ele devolve e o piso de nível que a sensibilidade escolhe.

export type TipoEvento = "apito" | "disparo";
export type Evento = { tipo: TipoEvento; amostra: number };

export type OpcoesDetector = {
  /** 0 a 1: quanto maior, mais sensível (piso de nível mais baixo). */
  sensibilidade: number;
  /** Intervalo mínimo entre dois disparos (ms). */
  tempoMortoMs: number;
  /** Frequência do apito (Hz). */
  frequenciaApito: number;
  /** Procura o apito? Depois de achado (ou se desligado), tons não geram mais evento de apito. */
  esperarApito: boolean;
};

export const OPCOES_PADRAO: OpcoesDetector = { sensibilidade: 0.6, tempoMortoMs: 60, frequenciaApito: 2700, esperarApito: true };

/** Piso de nível (RMS de 2 ms, escala 0 a 1) para a sensibilidade: 0,6 vale 0,05; 1 vale o mínimo de 0,01. */
export function pisoDeNivel(sensibilidade: number): number {
  const s = Math.min(1, Math.max(0, Number.isFinite(sensibilidade) ? sensibilidade : OPCOES_PADRAO.sensibilidade));
  return Math.max(0.01, 0.125 * (1 - s));
}
