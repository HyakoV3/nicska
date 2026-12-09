// Um Worker de mentira para os testes da Revisão (A10): faz o que o revisao.worker.ts faz, com a mesma cópia estruturada (e transferência) do navegador, e
// anota cada pedido (transferido ou copiado, e o que pediu) e cada encerramento.
import { calcularRevisao, type PedidoDaRevisao } from "../src/lib/revisaoCalculo";
import type { TrabalhadorDaRevisao } from "../src/lib/revisaoTrabalho";

export type Anotacao = "transferiu" | "copiou" | "abrir" | "reprocessar" | "envelope" | "terminou";

const pedido = (msg: PedidoDaRevisao): Anotacao => (msg.reprocesso ? (msg.envelope ? "abrir" : "reprocessar") : "envelope");

export class TrabalhadorFalso implements TrabalhadorDaRevisao {
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;

  /** `adiar` entrega a resposta mais tarde (microtarefa ou setTimeout), como o navegador. */
  constructor(
    private readonly log: Anotacao[] = [],
    private readonly adiar: (f: () => void) => void = queueMicrotask,
  ) {}

  postMessage(msg: PedidoDaRevisao & { devolver: boolean }, transferir: Transferable[]): void {
    this.log.push(transferir.length ? "transferiu" : "copiou", pedido(msg));
    const dentro = structuredClone(msg, { transfer: transferir });
    const resposta = structuredClone({ ...calcularRevisao(dentro), amostras: dentro.devolver ? dentro.amostras : null });
    this.adiar(() => this.onmessage?.({ data: resposta } as MessageEvent));
  }

  terminate(): void {
    this.log.push("terminou");
  }
}
