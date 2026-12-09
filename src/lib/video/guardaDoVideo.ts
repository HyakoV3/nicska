// O lado do banco do vídeo da tentativa (C7): todas as escritas (iniciar, pedaços, finalizar, apagar, zero, limpar) numa fila de promessas, em ordem, uma só
// por vez, e o vídeo "pendente" (guardado, mas da tentativa ainda não salva), que é apagado se ela for cancelada, descartada ou substituída por outra.
import type { ArmazenamentoDeVideos } from "../armazenamento/videos";
import type { LimitesDeVideo } from "./politica";

/** As operações do banco que o vídeo usa (o `armazenamento` do app, ou um falso). Guardar o zero é opcional (um falso pode não ter). */
export type LojaDeVideos = Pick<ArmazenamentoDeVideos, "iniciarVideo" | "gravarPedaco" | "finalizarVideo" | "apagarVideo" | "limparVideos"> &
  Partial<Pick<ArmazenamentoDeVideos, "definirZeroDoVideo">>;

/** Um vídeo que começa: o id da tentativa, o formato gravado e quanto depois do áudio ele começou. */
export type VideoNovo = { id: string; tipo: string; atrasoMs: number };
/** O pedaço `n` (0, 1, 2...) do vídeo `id`. */
export type PedacoDoVideo = { id: string; n: number; dados: Blob };
/** A confirmação de uma tentativa salva: a retenção de Ajustes e, se veio da Revisão, o zero no áudio (ms). */
export type Confirmacao = { limites: LimitesDeVideo; zeroNoAudioMs: number | null };

/** As escritas no banco, em ordem: uma só começa quando a anterior acabou. */
class FilaDeEscritas {
  private fila: Promise<void> = Promise.resolve();

  /** Termina quando as escritas enfileiradas até agora terminarem (nunca falha). */
  get ultima(): Promise<void> {
    return this.fila;
  }

  /** Põe `passo` no fim da fila; a promessa devolvida falha se ele falhar, mas a fila segue para o próximo. */
  enfileirar(passo: () => Promise<unknown>): Promise<void> {
    const feito = this.fila.then(passo).then(() => {});
    this.fila = feito.catch((e) => console.warn("video: a escrita no banco falhou", e));
    return feito;
  }
}

const ignorar = () => {};

export class GuardaDoVideo {
  /** O vídeo guardado cuja tentativa ainda não foi salva: é apagado se ela for cancelada, descartada ou substituída por outra. */
  private pendente: string | null = null;
  private readonly fila = new FilaDeEscritas();

  constructor(private readonly loja: LojaDeVideos) {}

  /** Termina quando as escritas enfileiradas até agora terminarem (nunca falha). */
  get escritas(): Promise<void> {
    return this.fila.ultima;
  }

  /** Um vídeo novo começou: fica pendente e o registro dele vai à fila (antes de qualquer pedaço). A promessa falha se a escrita falhar. */
  comecar(v: VideoNovo): Promise<void> {
    this.pendente = v.id;
    return this.fila.enfileirar(() => this.loja.iniciarVideo(v.id, v.tipo, v.atrasoMs));
  }

  /** Um pedaço vai à fila; a promessa falha se a escrita falhar (espaço cheio). */
  pedaco(p: PedacoDoVideo): Promise<void> {
    return this.fila.enfileirar(() => this.loja.gravarPedaco(p.id, p.n, p.dados));
  }

  /** Marca o vídeo como terminado (inteiro ou parcial). Nunca falha. */
  finalizar(id: string, parcial: boolean): Promise<void> {
    return this.fila.enfileirar(() => this.loja.finalizarVideo(id, parcial)).catch(ignorar);
  }

  /** Apaga o vídeo pendente (se há), na fila. Devolve a fila inteira. */
  descartar(): Promise<void> {
    const id = this.pendente;
    this.pendente = null;
    if (id) void this.fila.enfileirar(() => this.loja.apagarVideo(id)).catch(ignorar);
    return this.fila.ultima;
  }

  /** A tentativa `id` foi salva: o vídeo dela deixa de ser pendente, ganha o zero (se veio) e a retenção apaga o que passou do prazo ou do espaço (nunca ele). Nunca falha. */
  confirmar(id: string, c: Confirmacao): Promise<void> {
    if (this.pendente === id) this.pendente = null;
    const definir = this.loja.definirZeroDoVideo?.bind(this.loja);
    const zero = c.zeroNoAudioMs;
    if (definir && zero !== null) void this.fila.enfileirar(() => definir(id, zero)).catch(ignorar);
    return this.fila.enfileirar(() => this.loja.limparVideos(c.limites, [id])).catch(ignorar);
  }
}
