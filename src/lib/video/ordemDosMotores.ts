// A ordem dos motores da exportação pelo tamanho do vídeo (A5, puro). O motor A (WebCodecs, motorWebCodecs.ts) lê o arquivo inteiro na memória para
// decodificar o som e monta o MP4 na memória: um 4K de 200 s (~431 MB, politica.ts) poderia derrubar a WebView num aparelho de 4 GB. O B (tempo real,
// motorTempoReal.ts) grava em fluxo e não é mais lento (o A também toca o vídeo em 1×), então o vídeo grande vai primeiro a ele, MAS só se o B também
// sair em MP4: um WebM o WhatsApp e outros apps não tocam sem conversão, e aí vale mais arriscar o A.
import { motoresPossiveis, type Capacidades, type IdDoMotor } from "./exportacao";
import { MB } from "./politica";

/** Acima disto (bytes do vídeo gravado) o motor A vai para o fim da fila. 256 MB ≈ 4K de 2 min; 1080p na duração máxima (~100 MB) fica abaixo. */
export const LIMITE_DO_MOTOR_A = 256 * MB;

/** O gravador do motor B entrega MP4 (o tipo que `formatoDoGravador` escolheu). */
const bSaiEmMp4 = (gravador: string | null): boolean => !!gravador && gravador.split(";")[0].trim().toLowerCase() === "video/mp4";

/** Os motores na ordem para um vídeo de `bytes`: acima do limite, com o B em MP4, o WebCodecs passa para o fim (ainda tenta se o B falhar); senão a ordem de `motoresPossiveis`. */
export function motoresNaOrdem(c: Capacidades, bytes: number): IdDoMotor[] {
  const ids = motoresPossiveis(c);
  if (bytes <= LIMITE_DO_MOTOR_A || !bSaiEmMp4(c.gravador)) return ids;
  return [...ids.filter((id) => id !== "webcodecs"), ...ids.filter((id) => id === "webcodecs")];
}
