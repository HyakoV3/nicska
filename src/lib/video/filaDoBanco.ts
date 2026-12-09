// A fila do banco do vídeo (C7): todas as escritas numa fila de promessas, em ordem, uma só por vez; e a faxina (apagar o vídeo descartado, a retenção),
// que entra nela em prioridade baixa (A6), sem atrasar o começo nem os pedaços de uma gravação.

/** As escritas no banco, em ordem: uma só começa quando a anterior acabou. */
export class FilaDeEscritas {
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

/** Quanto a faxina espera, sem vídeo gravando, antes de ir à fila (ms): cobre o vão entre o cancelar do Standby e o começo do vídeo (microfone e câmera abrindo). */
export const ESPERA_DA_FAXINA_MS = 5000;

/**
 * A faxina do banco (apagar o vídeo descartado; a retenção ao salvar), em prioridade baixa (A6). A fila é uma só: apagar centenas de pedaços na frente do
 * registro e dos primeiros pedaços atrasaria o começo da gravação. Então ela não entra na fila enquanto um vídeo a ocupa (do Standby, antes do microfone e da
 * câmera abrirem, até o fim da gravação): vai ao fim dele (depois da tentativa) ou, sem ninguém ocupando, depois de `esperaMs`.
 */
export class Faxina {
  private passos: (() => void)[] = [];
  private relogio: ReturnType<typeof setTimeout> | null = null;
  /** O vídeo que segura a faxina (se preparando ou gravando); nulo = livre. Pelo id: o fim atrasado de um vídeo antigo não solta a faxina do novo. */
  private ocupante: string | null = null;

  /** A fila única de escritas: o que é urgente entra direto nela; a faxina entra pelo `adiar`. */
  readonly fila = new FilaDeEscritas();

  constructor(private readonly esperaMs: number = ESPERA_DA_FAXINA_MS) {}

  /** Guarda `passo` para depois; a promessa termina quando ele rodar (nunca falha). */
  adiar(passo: () => Promise<unknown>): Promise<void> {
    return new Promise<void>((ok) => {
      this.passos.push(() => void this.fila.enfileirar(passo).catch(ignorar).then(ok));
      this.agendar();
    });
  }

  /** O vídeo `id` vai começar (Standby, câmera abrindo) ou começou: a faxina espera ele acabar. */
  ocupar(id: string): void {
    this.ocupante = id;
  }

  /**
   * O vídeo `id` acabou (nulo: o que estiver ocupando, como no cancelar). Se outro já ocupa (o fim atrasado de um vídeo antigo), nada muda. `ja`: fim normal,
   * o guardado vai à fila agora; senão (cancelado, ou desistiu de abrir: outra tentativa pode estar começando) espera o relógio, contado de novo.
   */
  liberar(id: string | null, ja: boolean): void {
    if (id !== null && id !== this.ocupante) return;
    this.ocupante = null;
    clearTimeout(this.relogio ?? undefined);
    this.relogio = null;
    if (ja) this.soltar();
    else this.agendar();
  }

  private agendar(): void {
    if (this.passos.length > 0) this.relogio ??= setTimeout(() => this.vencer(), this.esperaMs);
  }

  private vencer(): void {
    this.relogio = null;
    if (this.ocupante === null) this.soltar();
  }

  private soltar(): void {
    for (const passo of this.passos.splice(0)) passo();
  }
}
