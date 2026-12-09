// O que os dois codificadores do motor A (VideoEncoder e AudioEncoder, motorWebCodecs.ts e audioDaExportacao.ts) usam igual: escolher a primeira
// configuração que o aparelho aceita, conter a fila (memória em vídeo longo), fechar sempre e juntar o MP4 que o muxer entrega.
import type { Muxer, StreamTarget } from "mp4-muxer";

export type Mux = Muxer<StreamTarget>;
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

/** Manda o quadro ou o pedaço de som ao codificador e o fecha, mesmo se o `encode` jogar (codificador já fechado por erro): senão ele segura memória até o GC. */
export function codificarEFechar<T extends { close(): void }>(dado: T, codificar: (d: T) => void): void {
  try {
    codificar(dado);
  } finally {
    dado.close();
  }
}

/** O que recebe o MP4 do muxer (o `onData` de um `StreamTarget`) e o arquivo montado com o que chegou. */
export type ColetorDoMp4 = { onData: (dados: Uint8Array, posicao: number) => void; blob: (tipo: string) => Blob };

/** Joga se o muxer escreveu em `posicao` em vez de logo depois do que já chegou (com `fastStart: "in-memory"` são só dois pedaços: somar a cada um não pesa). */
function conferirOrdem(posicao: number, antes: readonly Uint8Array[]): void {
  const fim = antes.reduce((n, p) => n + p.byteLength, 0);
  if (posicao !== fim) throw new Error(`o muxer escreveu fora de ordem (${posicao} ≠ ${fim})`);
}

/**
 * Junta o MP4 que o muxer entrega (A5): no lugar do `ArrayBufferTarget` (que cresce dobrando, copia tudo com `slice` no fim e ainda é copiado de novo pelo
 * `new Blob`), o arquivo vira Blob direto dos pedaços que chegaram. Com `fastStart: "in-memory"` o muxer escreve em ordem, uma vez cada byte: o `ftyp` ao ser
 * criado e o resto (`moov` + `mdat`) no `finalize`. Uma escrita fora de ordem (ex.: com `fastStart: false`, que volta para corrigir o tamanho do `mdat`)
 * quebraria o arquivo, então joga (o motor falha e o próximo tenta). `blob` monta o arquivo e solta os pedaços (o coletor recomeça do byte 0).
 */
export function coletorDoMp4(): ColetorDoMp4 {
  const pedacos: Uint8Array[] = [];
  const onData = (dados: Uint8Array, posicao: number) => {
    conferirOrdem(posicao, pedacos);
    pedacos.push(dados);
  };
  const blob = (tipo: string) => new Blob(pedacos.splice(0) as BlobPart[], { type: tipo });
  return { onData, blob };
}
