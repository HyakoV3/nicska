// O lado do banco do vídeo da tentativa (C7): todas as escritas (iniciar, pedaços, finalizar, apagar, zero, limpar) numa fila de promessas, em ordem, uma só
// por vez, e o vídeo "pendente" (guardado, mas da tentativa ainda não salva), que é apagado se ela for cancelada, descartada ou substituída por outra.
import type { ArmazenamentoDeVideos } from "../armazenamento/videos";
import type { LimitesDeVideo } from "./politica";
import { Faxina } from "./filaDoBanco";

export { ESPERA_DA_FAXINA_MS } from "./filaDoBanco";

/** As operações do banco que o vídeo usa (o `armazenamento` do app, ou um falso). Guardar o zero é opcional (um falso pode não ter). */
export type LojaDeVideos = Pick<ArmazenamentoDeVideos, "iniciarVideo" | "gravarPedaco" | "finalizarVideo" | "apagarVideo" | "limparVideos"> &
  Partial<Pick<ArmazenamentoDeVideos, "definirZeroDoVideo">>;

/** Um vídeo que começa: o id da tentativa, o formato gravado e quanto depois do áudio ele começou. */
export type VideoNovo = { id: string; tipo: string; atrasoMs: number };
/** O pedaço `n` (0, 1, 2...) do vídeo `id`. */
export type PedacoDoVideo = { id: string; n: number; dados: Blob };
/** A confirmação de uma tentativa salva: a retenção de Ajustes e, se veio da Revisão, o zero no áudio (ms). */
export type Confirmacao = { limites: LimitesDeVideo; zeroNoAudioMs: number | null };

const ignorar = () => {};

export class GuardaDoVideo {
  /** O vídeo guardado cuja tentativa ainda não foi salva: é apagado se ela for cancelada, descartada ou substituída por outra. */
  private pendente: string | null = null;
  /** A fila do banco e a faxina; quem grava também a ocupa enquanto o vídeo ainda abre (A6). */
  readonly faxina: Faxina;

  constructor(
    private readonly loja: LojaDeVideos,
    esperaDaFaxinaMs?: number,
  ) {
    this.faxina = new Faxina(esperaDaFaxinaMs);
  }

  /** Termina quando as escritas enfileiradas até agora terminarem (nunca falha). */
  get escritas(): Promise<void> {
    return this.faxina.fila.ultima;
  }

  /** Um vídeo novo começou: fica pendente, a faxina espera ele acabar e o registro dele vai à fila (antes de qualquer pedaço). A promessa falha se a escrita falhar. */
  comecar(v: VideoNovo): Promise<void> {
    this.pendente = v.id;
    this.faxina.ocupar(v.id);
    return this.faxina.fila.enfileirar(() => this.loja.iniciarVideo(v.id, { tipo: v.tipo, inicioDoVideoMs: v.atrasoMs }));
  }

  /** Um pedaço vai à fila; a promessa falha se a escrita falhar (espaço cheio). */
  pedaco(p: PedacoDoVideo): Promise<void> {
    return this.faxina.fila.enfileirar(() => this.loja.gravarPedaco(p));
  }

  /** Marca o vídeo como terminado (inteiro ou parcial); a faxina guardada vai à fila depois disso. Nunca falha. */
  finalizar(id: string, parcial: boolean): Promise<void> {
    try {
      return this.faxina.fila.enfileirar(() => this.loja.finalizarVideo(id, parcial)).catch(ignorar);
    } finally {
      this.faxina.liberar(id, true); // depois do finalizar entrar na fila; o fim atrasado de um vídeo antigo não solta a faxina do novo
    }
  }

  /** O vídeo foi solto sem finalizar (cancelado): o pendente (se há) é apagado pela faxina, em prioridade baixa. Termina quando ele for apagado. */
  descartar(): Promise<void> {
    const id = this.pendente;
    this.pendente = null;
    this.faxina.liberar(null, false);
    return id ? this.faxina.adiar(() => this.loja.apagarVideo(id)) : this.faxina.fila.ultima;
  }

  /**
   * A tentativa `id` foi salva: o vídeo dela deixa de ser pendente e ganha o zero (se veio), já; a retenção apaga o que passou do prazo ou do espaço (nunca ele,
   * nem o vídeo pendente de quando ela rodar) pela faxina, depois. Termina quando o zero estiver guardado (não espera a faxina). Nunca falha.
   */
  confirmar(id: string, c: Confirmacao): Promise<void> {
    if (this.pendente === id) this.pendente = null;
    const definir = this.loja.definirZeroDoVideo?.bind(this.loja);
    const zero = c.zeroNoAudioMs;
    if (definir && zero !== null) void this.faxina.fila.enfileirar(() => definir(id, zero)).catch(ignorar);
    void this.faxina.adiar(() => this.loja.limparVideos(c.limites, this.pendente ? [id, this.pendente] : [id]));
    return this.faxina.fila.ultima;
  }
}
