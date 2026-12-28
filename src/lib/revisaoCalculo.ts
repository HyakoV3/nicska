// O que a Revisão calcula sobre o áudio decodificado (o reprocesso do detector e o envelope da linha do tempo), num pedido só, para rodar fora da thread
// principal (revisao.worker.ts) ou, sem Worker, aqui mesmo: a mesma função nos dois lados, então o resultado é o mesmo bit a bit (A10).
import { calibrarSensibilidade } from "./calibracao";
import { envelopeParaTela, reprocessar, type OpcoesReprocesso, type Reprocessado } from "./revisao";

export type PedidoDaRevisao = {
  amostras: Float32Array;
  taxa: number;
  /** Os ajustes do reprocesso; nulo para não reprocessar (a volta da tela cheia só refaz o envelope). */
  reprocesso: OpcoesReprocesso | null;
  /** Calcular o envelope da linha do tempo (no reprocesso ele não muda). */
  envelope: boolean;
  /** Com isto, só procura a sensibilidade que acha este número de tiros (calibracao.ts), com os ajustes de `reprocesso`. */
  calibrarPara?: number;
};

export type CalculoDaRevisao = { reprocessado: Reprocessado | null; envelope: Float32Array | null; calibrada?: number | null };

/** A sensibilidade que acha `tiros` no áudio, ou nula. */
function calibrar(p: PedidoDaRevisao, tiros: number): number | null {
  const { reprocesso } = p;
  if (!reprocesso) return null;
  const audio = { amostras: p.amostras, taxa: p.taxa };
  const contar = (sensibilidade: number) => reprocessar(audio, { ...reprocesso, opcoes: { ...reprocesso.opcoes, sensibilidade } })?.disparosMs.length ?? -1;
  return calibrarSensibilidade(contar, tiros);
}

/** Reprocessa e, se pedido, calcula o envelope (não quando o reprocesso falhou: a Revisão então não desenha a linha). */
function reprocessarEDesenhar(p: PedidoDaRevisao): CalculoDaRevisao {
  const audio = { amostras: p.amostras, taxa: p.taxa };
  const reprocessado = p.reprocesso ? reprocessar(audio, p.reprocesso) : null;
  const falhou = p.reprocesso !== null && reprocessado === null;
  return { reprocessado, envelope: p.envelope && !falhou ? envelopeParaTela(audio) : null };
}

/** O pedido da Revisão: a calibração da sensibilidade, ou o reprocesso com o envelope. */
export function calcularRevisao(p: PedidoDaRevisao): CalculoDaRevisao {
  return p.calibrarPara === undefined ? reprocessarEDesenhar(p) : { reprocessado: null, envelope: null, calibrada: calibrar(p, p.calibrarPara) };
}
