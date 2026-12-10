// Geometria da linha do tempo da revisão: a janela em ms desde o apito e a conversão entre instante e posição (0 a 1). Funções puras.

/** A janela da linha do tempo, em ms desde o apito: de 0,5 s antes dele até 1,5 s depois do último disparo (ou 3 s se não há disparos). */
export function janelaDaLinha(disparosMs: readonly number[], duracaoMs: number): { iniMs: number; fimMs: number } {
  const ultimo = disparosMs.length ? disparosMs[disparosMs.length - 1] : 1500;
  const fim = ultimo + 1500;
  // Duração desconhecida (NaN, Infinity) não limita a janela; negativa cai no mínimo de 1 s.
  return { iniMs: -500, fimMs: Math.max(1000, Number.isFinite(duracaoMs) ? Math.min(duracaoMs, fim) : fim) };
}

/** Posição (0 a 1) de um instante na janela. */
export const posicaoNaLinha = (ms: number, j: { iniMs: number; fimMs: number }): number => (ms - j.iniMs) / (j.fimMs - j.iniMs);

/** O instante (ms) de uma posição (0 a 1) da linha, limitada à janela. */
export const instanteNaLinha = (pos: number, j: { iniMs: number; fimMs: number }): number => Math.round(j.iniMs + Math.min(1, Math.max(0, pos)) * (j.fimMs - j.iniMs));
