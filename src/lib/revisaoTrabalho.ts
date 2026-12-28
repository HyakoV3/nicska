// A conta da Revisão fora da thread principal (A10): ~200 s de áudio são ~9,6 milhões de amostras, e o reprocesso do detector mais o envelope travavam a tela
// por uma tarefa longa. Um Worker de uso único recebe as amostras (transferidas ao abrir, sem cópia; copiadas no reprocesso, porque a tela ainda as usa para
// tocar trechos), roda `calcularRevisao` e devolve. Sem Worker, ou se ele recusa as amostras, calcula aqui mesmo: a mesma função, o mesmo resultado.
import type { OpcoesReprocesso } from "./revisao";
import { calcularRevisao, type CalculoDaRevisao, type PedidoDaRevisao } from "./revisaoCalculo";

/** O mínimo de um Worker que se usa (nos testes, um dublê). */
export type TrabalhadorDaRevisao = {
  onmessage: ((e: MessageEvent) => void) | null;
  onerror: ((e: ErrorEvent) => void) | null;
  postMessage: (msg: PedidoDaRevisao & { devolver: boolean }, transferir: Transferable[]) => void;
  terminate: () => void;
};

export type ComoCalcular = {
  /** Transferir as amostras ao Worker (ficam inutilizáveis aqui até ele devolver); senão, copiá-las. */
  transferir: boolean;
  /** Cria o Worker; sem ele (ou se lança), calcula aqui. */
  criar?: () => TrabalhadorDaRevisao;
};

export type RevisaoCalculada = CalculoDaRevisao & { amostras: Float32Array };

const aqui = (p: PedidoDaRevisao): RevisaoCalculada => ({ ...calcularRevisao(p), amostras: p.amostras });

/** A espera da resposta de um Worker (encerrando o Worker); a resposta rejeita se ele falhar depois de receber o pedido. */
class Espera {
  readonly resposta: Promise<RevisaoCalculada>;
  private resolver: (r: RevisaoCalculada) => void = () => {};
  private rejeitar: (e: Error) => void = () => {};

  constructor(
    private readonly t: TrabalhadorDaRevisao,
    private readonly p: PedidoDaRevisao,
  ) {
    this.resposta = new Promise((ok, erro) => void ((this.resolver = ok), (this.rejeitar = erro)));
    t.onmessage = this.respondeu;
    t.onerror = this.falhou;
  }

  private respondeu = (e: MessageEvent) => {
    this.t.terminate();
    const d = e.data as CalculoDaRevisao & { amostras: Float32Array | null };
    this.resolver({ reprocessado: d.reprocessado, envelope: d.envelope, calibrada: d.calibrada, amostras: d.amostras ?? this.p.amostras });
  };

  private falhou = () => {
    this.t.terminate();
    this.rejeitar(new Error("revisao: o Worker falhou"));
  };
}

/** Cria o Worker; nulo sem fábrica ou se a criação lança. */
function criarOuNulo(criar?: () => TrabalhadorDaRevisao): TrabalhadorDaRevisao | null {
  if (!criar) return null;
  try {
    return criar();
  } catch {
    return null;
  }
}

/** A mensagem ao Worker: com as amostras transferidas (voltam na resposta) ou copiadas. */
const envioDe = (p: PedidoDaRevisao, transferir: boolean) => ({ msg: { ...p, devolver: transferir }, transferir: transferir ? [p.amostras.buffer] : [] });

/** Manda o pedido; falso (e o Worker encerrado) se ele recusa as amostras. */
function enviar(t: TrabalhadorDaRevisao, envio: { msg: PedidoDaRevisao & { devolver: boolean }; transferir: Transferable[] }): boolean {
  try {
    t.postMessage(envio.msg, envio.transferir);
    return true;
  } catch {
    t.terminate();
    return false;
  }
}

/** Calcula o pedido num Worker; sem Worker, ou se ele recusa as amostras antes de recebê-las, calcula aqui. */
export async function calcularForaDaTela(p: PedidoDaRevisao, como: ComoCalcular): Promise<RevisaoCalculada> {
  const t = criarOuNulo(como.criar);
  if (!t) return aqui(p);
  const espera = new Espera(t, p);
  return enviar(t, envioDe(p, como.transferir)) ? espera.resposta : aqui(p);
}

/** A sensibilidade que acha `tiros` no áudio com os outros ajustes do reprocesso, ou nula. As amostras vão copiadas (a tela segue tocando trechos). */
export async function procurarSensibilidade(audio: { amostras: Float32Array; taxa: number }, o: { reprocesso: OpcoesReprocesso; tiros: number }, criar?: () => TrabalhadorDaRevisao): Promise<number | null> {
  const pedido = { amostras: audio.amostras, taxa: audio.taxa, reprocesso: o.reprocesso, envelope: false, calibrarPara: o.tiros };
  return (await calcularForaDaTela(pedido, { transferir: false, criar })).calibrada ?? null;
}
