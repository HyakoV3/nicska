// A ordem dos motores da exportação pelo tamanho do vídeo (A5, puro). O motor A (WebCodecs, motorWebCodecs.ts) lê o arquivo inteiro na memória para
// decodificar o som e monta o MP4 na memória: um 4K de 200 s (~431 MB, politica.ts) poderia derrubar a WebView num aparelho de 4 GB. O B (tempo real,
// motorTempoReal.ts) grava em fluxo e não é mais lento (o A também toca o vídeo em 1×), então o vídeo grande vai primeiro a ele.
import type { MotorDeExportacao } from "./exportacao";
import { MB } from "./politica";

/** Acima disto (bytes do vídeo gravado) o motor A vai para o fim da fila. 256 MB ≈ 4K de 2 min ou 1080p na duração máxima. */
export const LIMITE_DO_MOTOR_A = 256 * MB;

/** Os motores na ordem para um vídeo de `bytes`: acima do limite o WebCodecs passa para o fim (ainda tenta se o outro falhar ou não houver); senão a lista recebida. */
export function ordemDosMotores(motores: readonly MotorDeExportacao[], bytes: number): readonly MotorDeExportacao[] {
  if (bytes <= LIMITE_DO_MOTOR_A) return motores;
  const ehA = (m: MotorDeExportacao) => m.id === "webcodecs";
  return [...motores.filter((m) => !ehA(m)), ...motores.filter(ehA)];
}
