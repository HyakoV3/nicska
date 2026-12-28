// A conferência de que o vídeo exportado não saiu cortado (num aparelho, o arquivo "com os tempos" parou no primeiro disparo, sem erro nenhum): o ponto em
// que o motor chegou tem de alcançar o fim do vídeo de origem. Curto demais joga, e o roteiro da exportação passa ao próximo motor (ou avisa, com as durações).

/** Quanto (s) o exportado pode terminar antes do fim do original: o último quadro começa antes do fim, e a trilha de imagem pode ser um pouco menor que a de som. */
export const TOLERANCIA_DA_DURACAO_S = 1;

/** Joga se `feitaS` ficou mais de `TOLERANCIA_DA_DURACAO_S` antes de `esperadaS`. Sem saber uma das duas (nulo), não há o que conferir. */
export function conferirDuracao(feitaS: number | null, esperadaS: number | null): void {
  if (feitaS === null || esperadaS === null || esperadaS - feitaS <= TOLERANCIA_DA_DURACAO_S) return;
  throw new Error(`vídeo curto: ${feitaS.toFixed(1)} s de ${esperadaS.toFixed(1)} s`);
}
