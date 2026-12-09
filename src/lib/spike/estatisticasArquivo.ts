// SPIKE S1 (EXPERIMENTAL, descartável): tamanho do arquivo gravado em relação ao bitrate.
import { arredondar } from "./estatisticasNumeros";

/** Bytes gravados por segundo; 0 se a duração não é positiva. */
export function bytesPorSegundo(bytes: number, segundos: number): number {
  return segundos > 0 ? Math.round(bytes / segundos) : 0;
}

/** Quanto o tamanho real é do esperado pelo bitrate (1 = igual). `bits` é em bits por segundo. */
export function razaoDoEsperado({ bytes, segundos, bits }: { bytes: number; segundos: number; bits: number }): number {
  const esperado = (bits / 8) * segundos;
  return esperado > 0 ? arredondar(bytes / esperado) : 0;
}
