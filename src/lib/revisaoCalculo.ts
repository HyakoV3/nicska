// O que a Revisão calcula sobre o áudio decodificado (o reprocesso do detector e o envelope da linha do tempo), num pedido só, para rodar fora da thread
// principal (revisao.worker.ts) ou, sem Worker, aqui mesmo: a mesma função nos dois lados, então o resultado é o mesmo bit a bit (A10).
import { envelopeParaTela, reprocessar, type OpcoesReprocesso, type Reprocessado } from "./revisao";

export type PedidoDaRevisao = {
  amostras: Float32Array;
  taxa: number;
  /** Os ajustes do reprocesso; nulo para não reprocessar (a volta da tela cheia só refaz o envelope). */
  reprocesso: OpcoesReprocesso | null;
  /** Calcular o envelope da linha do tempo (no reprocesso ele não muda). */
  envelope: boolean;
};

export type CalculoDaRevisao = { reprocessado: Reprocessado | null; envelope: Float32Array | null };

/** Reprocessa e, se pedido, calcula o envelope (não quando o reprocesso falhou: a Revisão então não desenha a linha). */
export function calcularRevisao(p: PedidoDaRevisao): CalculoDaRevisao {
  const audio = { amostras: p.amostras, taxa: p.taxa };
  const reprocessado = p.reprocesso ? reprocessar(audio, p.reprocesso) : null;
  const falhou = p.reprocesso !== null && reprocessado === null;
  return { reprocessado, envelope: p.envelope && !falhou ? envelopeParaTela(audio) : null };
}
