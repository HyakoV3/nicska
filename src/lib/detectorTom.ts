// A procura do apito PELO TOM (src/lib/detectorIncremental.ts): o apito que sobe devagar não dá a subida brusca de um tiro, então olha-se uma janela a
// cada passo e, depois de `HITS_PARA_APITO` janelas seguidas com tom, é apito.

/** A partir de que fração da energia total na frequência do apito o trecho conta como tom. */
export const FRACAO_TOM = 0.3;
const HITS_PARA_APITO = 8;

export class ProcuraDoTom {
  private proximo: number;
  private hits = 0;
  /** Depois de `reabrir`, o tom que já estava tocando não vale de novo: só um tom NOVO, depois de ele cessar. */
  private esperandoFim = false;

  /** `janela` e `passo` em amostras: a primeira olhada é quando a primeira janela enche. */
  constructor(
    readonly janela: number,
    readonly passo: number,
  ) {
    this.proximo = janela;
  }

  /** Volta a procurar depois de `n` amostras vistas, ignorando o tom que ainda soa. */
  reabrir(n: number): void {
    this.esperandoFim = true;
    this.hits = 0;
    this.proximo = n + this.passo;
  }

  /** Já se viram `n` amostras: é hora de olhar outra janela? (se for, a próxima fica um passo adiante) */
  vez(n: number): boolean {
    if (n < this.proximo) return false;
    this.proximo += this.passo;
    return true;
  }

  /** Conta a janela que termina em `fim`, com fração de tom `tom`. Devolve onde começou a primeira janela da sequência quando ela vira apito; senão null. */
  contar(fim: number, tom: number): number | null {
    if (this.esperandoFim) {
      if (tom < FRACAO_TOM) this.esperandoFim = false;
      this.hits = 0;
      return null;
    }
    this.hits = tom >= FRACAO_TOM ? this.hits + 1 : 0;
    return this.hits < HITS_PARA_APITO ? null : fim - (this.hits - 1) * this.passo;
  }
}
