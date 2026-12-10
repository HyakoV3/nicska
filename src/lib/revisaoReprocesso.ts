// Reprocesso da tentativa: roda o detector de novo sobre o áudio guardado, com outros ajustes. Funções puras (a decodificação do áudio, que precisa do navegador, fica em `revisaoAudio.ts`).
import { analisar, type JanelaDoApito, type OpcoesDetector } from "./detector";
import { FOLGA_ANTES_DO_APITO_S } from "./timerTipos";

/** A taxa (Hz) em que o áudio guardado é decodificado para a revisão: a mesma em que a escuta costuma rodar. */
export const TAXA_DA_REVISAO = 48000;

export type Reprocessado = {
  /** `detectado` se o apito foi ouvido no áudio; senão usa `zeroEstimadoS`. */
  inicio: "detectado" | "estimado";
  /** O instante zero no áudio (s desde o começo dele). */
  zeroS: number;
  disparosMs: number[];
};

/** O áudio guardado já decodificado: amostras mono e a taxa (Hz) delas. */
export type AudioDecodificado = { amostras: ArrayLike<number>; taxa: number };

/**
 * O que o `reprocessar` recebe. `opcoes` são os ajustes do detector (sensibilidade, tempo morto...); `zeroEstimadoS` é o zero da escuta na linha do
 * tempo do áudio, usado quando o apito não é ouvido. Objeto de opções para que ajustes novos (ex.: janela do apito, modo fone) entrem sem mudar a assinatura.
 */
export type OpcoesReprocesso = {
  opcoes?: Partial<OpcoesDetector>;
  zeroEstimadoS: number | null;
  /** Como a tentativa original começou (`inicio` do resultado). Sem ele, o reprocesso é a análise pura, sem janela nem modo fone. */
  inicioOriginal?: "detectado" | "estimado";
};

/**
 * A janela do apito e o modo fone do ao vivo, reconstruídos do que a tentativa guarda (CONS-024). Limitação: o formato não guarda o instante agendado
 * do apito nem se havia fone, só o zero (`zeroEstimadoS`, que vale o apito ouvido se `detectado`) e o `inicio`. Então:
 * - `estimado`: o apito não foi usado (fone, ou não ouvido na janela): `esperarApito: false`, o zero fica o da escuta, como ao vivo (não distingue fone de "não ouvido");
 * - `detectado`: só vale um tom que começa a ±`FOLGA_ANTES_DO_APITO_S` do zero original (o ao vivo aceitava de `agendado - folga` até `estimado + 1,5 s`; o instante agendado é desconhecido).
 */
export function opcoesDoAoVivo({ opcoes = {}, zeroEstimadoS, inicioOriginal }: OpcoesReprocesso): { opcoes: Partial<OpcoesDetector>; janela?: JanelaDoApito } {
  if (inicioOriginal === "estimado") return { opcoes: { ...opcoes, esperarApito: false } };
  if (inicioOriginal === "detectado" && zeroEstimadoS !== null) return { opcoes, janela: { iniS: zeroEstimadoS - FOLGA_ANTES_DO_APITO_S, fimS: zeroEstimadoS + FOLGA_ANTES_DO_APITO_S } };
  return { opcoes };
}

/**
 * Roda o detector de novo sobre o áudio guardado, com outros ajustes. A mesma `analisar` da escuta ao vivo, com a janela do apito e o modo fone dela quando se sabe o `inicioOriginal`
 * (ver `opcoesDoAoVivo`): com os mesmos ajustes e o mesmo áudio dá o mesmo resultado. Sem apito ouvido no áudio, o zero é `zeroEstimadoS` (o da escuta, convertido para a linha do tempo do áudio); sem
 * ele também, ou com `taxa` inválida (0, negativa, NaN), devolve null.
 */
export function reprocessar(audio: AudioDecodificado, o: OpcoesReprocesso): Reprocessado | null {
  const { amostras, taxa } = audio;
  const { zeroEstimadoS } = o;
  if (!Number.isFinite(taxa) || taxa <= 0) return null; // sem taxa válida não há como converter amostras em segundos
  const { opcoes, janela } = opcoesDoAoVivo(o);
  const r = analisar(amostras, taxa, opcoes, janela);
  const zeroS = r.apito !== null ? r.apito / taxa : zeroEstimadoS;
  if (zeroS === null) return null;
  const disparosMs = r.disparos.map((a) => Math.round((a / taxa - zeroS) * 1000)).filter((ms) => ms >= 0);
  return { inicio: r.apito !== null ? "detectado" : "estimado", zeroS, disparosMs };
}
