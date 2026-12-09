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
 * registro e dos primeiros pedaços atrasaria o começo da gravação. Então ela não entra na fila enquanto há vídeo gravando: vai ao fim dele (depois da tentativa)
 * ou, sem gravação, depois de `esperaMs`.
 */
export class Faxina {
  private passos: (() => void)[] = [];
  private relogio: ReturnType<typeof setTimeout> | null = null;
  private gravando = false;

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

  /** Um vídeo começou: a faxina espera ele acabar. */
  comecou(): void {
    this.gravando = true;
  }

  /** O vídeo acabou. `ja`: fim normal, o guardado vai à fila agora; senão (cancelado: outra tentativa pode estar começando) espera o relógio. */
  acabou(ja: boolean): void {
    this.gravando = false;
    if (ja) this.soltar();
    else this.agendar();
  }

  private agendar(): void {
    if (this.passos.length > 0) this.relogio ??= setTimeout(() => this.vencer(), this.esperaMs);
  }

  private vencer(): void {
    this.relogio = null;
    if (!this.gravando) this.soltar();
  }

  private soltar(): void {
    for (const passo of this.passos.splice(0)) passo();
  }
}
