// O overlay AO VIVO da tela cheia do modo vídeo (V2b): o mesmo OverlayDoVideo da reprodução (estadoDoOverlay), alimentado pelo Timer em vez do <video>.
// É só para ver na hora: o vídeo continua gravado cru e o overlay da Revisão é redesenhado com os disparos revisados. Aqui o "vídeo" começa no apito
// (`zeroNoVideoS` 0) e o tempo é o relógio do áudio da escuta, o mesmo dos disparos: o cronômetro e os splits batem com o que o Timer mede.
import type { PrefsOverlay } from "../preferencias";
import type { EstadoDoTimer, Instantaneo } from "../timerTipos";
import type { DadosDoOverlay } from "./overlay";

/** O que vai no overlay além dos disparos (avatar, nome e cabeçalho). */
export type ExtrasDoOverlay = Pick<DadosDoOverlay, "atirador" | "percurso" | "divisao" | "data">;

/** O zero (s no relógio do áudio; nulo antes do apito) e o relógio do áudio agora (s; nulo sem escuta). */
export type RelogioAoVivo = { zeroS: number | null | undefined; agoraS: number | null };

/**
 * O tempo do overlay ao vivo (s desde o apito). Antes da escuta, ou sem relógio ou sem zero, vale -1: o overlay mostra STAND BY. Nunca negativo depois do
 * zero (o relógio do áudio pode estar uma fração atrás do evento que acabou de chegar).
 */
export function tempoAoVivoS(estado: EstadoDoTimer, { zeroS, agoraS }: RelogioAoVivo): number {
  if (estado !== "escutando" || zeroS == null || agoraS === null || !Number.isFinite(agoraS - zeroS)) return -1;
  return Math.max(0, agoraS - zeroS);
}

/** O que `dadosAoVivo` lê do instantâneo do Timer. */
type DisparosDoInstantaneo = Pick<Instantaneo, "disparosMs">;

/** Os dados do overlay ao vivo: os disparos de agora, o zero no começo e a marca de ao vivo (sem fim, sem clarão). */
export function dadosAoVivo(snap: DisparosDoInstantaneo, extras: ExtrasDoOverlay): DadosDoOverlay {
  return { zeroNoVideoS: 0, disparosMs: snap.disparosMs, aoVivo: true, ...extras };
}

/** As partes do overlay ao vivo: as de Ajustes; com o overlay desligado lá, só o essencial (STAND BY e cronômetro), sem foto, nome nem cabeçalho. */
export function opcoesAoVivo(p: PrefsOverlay): PrefsOverlay {
  return p.ligado ? p : opcoesEssenciais();
}

/** O overlay ao vivo no essencial (STAND BY e cronômetro), sem avatar, nome, cabeçalho, splits nem marca. É o do modo leve (só no ao vivo; a Revisão e a exportação seguem `prefs.videoOverlay`). */
export function opcoesEssenciais(): PrefsOverlay {
  return { ligado: true, avatar: false, nome: false, cabecalho: false, splits: false, marca: false };
}

/** Os centésimos de segundo MOSTRADOS no cronômetro (o texto tem 2 casas): -1 no STAND BY. Dois tempos com o mesmo valor aqui desenham o mesmo cronômetro. */
export function centesimosDe(tempoS: number): number {
  return tempoS < 0 || !Number.isFinite(tempoS) ? -1 : Math.round(tempoS * 100);
}

/** Que fração do intervalo da taxa já basta (a tela chega a ~16,7 ms por quadro: pedir 33,3 ms cheios perderia o quadro seguinte por 1 ms de folga e cairia para 20 Hz). */
export const FOLGA_DO_QUADRO = 0.85;

/**
 * O pedido de redesenho de um quadro: o valor MOSTRADO por último e o novo (`ultimoMostradoCs`, `novoCs`, em centésimos), o instante da última atualização
 * e o de agora (`ultimoTs`, `agoraTs`: ms do relógio de alta resolução) e a taxa máxima (`taxaHz`).
 */
export type PedidoDeQuadro = { ultimoMostradoCs: number; novoCs: number; ultimoTs: number; agoraTs: number; taxaHz: number };

/**
 * O overlay ao vivo precisa redesenhar agora? Só se o valor MOSTRADO mudou (`novoCs` ≠ `ultimoMostradoCs`) E já passou o intervalo da taxa desde a última
 * atualização. Nada de trabalho por quadro quando nada mudou.
 * `ultimoMostradoCs` NaN ou `ultimoTs` -Infinity (nada mostrado ainda) deixam passar. Taxa inválida vale sem limite de taxa (só a troca de valor).
 */
export function deveAtualizar(q: PedidoDeQuadro): boolean {
  if (q.novoCs === q.ultimoMostradoCs) return false;
  if (!(q.taxaHz > 0) || !Number.isFinite(q.taxaHz)) return true;
  return q.agoraTs - q.ultimoTs >= (1000 / q.taxaHz) * FOLGA_DO_QUADRO;
}
