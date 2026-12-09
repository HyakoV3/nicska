// O que os dois codificadores do motor A (VideoEncoder e AudioEncoder, motorWebCodecs.ts e audioDaExportacao.ts) usam igual: escolher a primeira
// configuração que o aparelho aceita, conter a fila (memória em vídeo longo) e fechar sempre.
import type { ArrayBufferTarget, Muxer } from "mp4-muxer";

export type Mux = Muxer<ArrayBufferTarget>;
export type Codificador = VideoEncoder | AudioEncoder;
/** Para onde vão os pedaços codificados, e o cancelar. */
export type Saida = { mux: Mux; sinal: AbortSignal };

/** Mais que isto na fila do codificador e o vídeo pausa até esvaziar (memória contida em vídeo longo). */
const FILA_MAXIMA = 4;

/** A primeira opção que o aparelho diz aceitar (pergunta uma a uma, na ordem; quem joga conta como não), ou nula. */
export async function primeiraAceita<T>(opcoes: readonly T[], aceita: (o: T) => Promise<{ supported?: boolean }>): Promise<T | null> {
  for (const o of opcoes) if ((await aceita(o).catch(() => null))?.supported) return o;
  return null;
}

/** Espera a fila do codificador baixar (o evento `dequeue` quando há; senão olha de 10 em 10 ms). */
function esvaziar(enc: Codificador): Promise<void> {
  return new Promise((ok) => {
    const olhar = () => (enc.state === "closed" || enc.encodeQueueSize <= 1 ? ok() : setTimeout(olhar, 10));
    olhar();
  });
}

/** Se a fila do codificador passou do máximo, a espera até ela esvaziar; senão nada (segue sem esperar). */
export const esvaziarSeEncheu = (enc: Codificador): Promise<void> | undefined => (enc.encodeQueueSize > FILA_MAXIMA ? esvaziar(enc) : undefined);

/** Usa o codificador e fecha no fim, dê certo ou não. */
export async function usarEFechar(enc: Codificador, usar: () => Promise<void>): Promise<void> {
  try {
    await usar();
  } finally {
    if (enc.state !== "closed") enc.close();
  }
}
