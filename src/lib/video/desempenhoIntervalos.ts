// A conta dos intervalos do diagnóstico de desempenho (desempenho.ts): o percentil e o acumulador de tamanho fixo que resume intervalos entre quadros ou pedaços
// (média, p50, p95, p99, máximo e quantos passaram de cada limiar). Puro e sem alocar por registro.

/** Os limiares de quadro lento (ms): 33 = perdeu um quadro a 30 fps, 50 = tranco que se vê, 100 = parada. */
export const LIMIARES_DE_QUADRO_MS = [33, 50, 100] as const;
/** Os limiares do intervalo entre pedaços de vídeo (ms; o gravador pede um pedaço a cada 1000). */
export const LIMIARES_DE_PEDACO_MS = [1500, 2000] as const;

export type ResumoDeIntervalos = {
  n: number;
  mediaMs: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  maxMs: number;
  /** Quantos intervalos passaram de cada limiar (a chave é o limiar em ms). */
  acima: Record<string, number>;
};

export const arredondar = (v: number): number => Math.round(v * 100) / 100;
export const arredondar1 = (v: number): number => Math.round(v * 10) / 10;

/** O percentil `p` (0 a 100) pelo método do posto mais próximo, de `n` amostras já em ordem crescente. Sem amostras, 0. */
export function percentil(ordenadas: ArrayLike<number>, n: number, p: number): number {
  if (n <= 0) return 0;
  const i = Math.min(n - 1, Math.max(0, Math.ceil((p / 100) * n) - 1));
  return ordenadas[i];
}

/** Guarda intervalos (ms) em contadores exatos e numa lista de tamanho fixo (para os percentis), sem alocar por registro. */
export class AcumuladorDeIntervalos {
  private n = 0;
  private soma = 0;
  private max = 0;
  private guardadas = 0;
  private readonly acima: number[];
  private amostras: Float32Array | null = null;

  constructor(
    private readonly limiares: readonly number[],
    private readonly capacidade: number,
  ) {
    this.acima = limiares.map(() => 0);
  }

  registrar(ms: number): void {
    this.n++;
    this.soma += ms;
    if (ms > this.max) this.max = ms;
    for (let i = 0; i < this.limiares.length; i++) if (ms > this.limiares[i]) this.acima[i]++;
    if (this.guardadas < this.capacidade) (this.amostras ??= new Float32Array(this.capacidade))[this.guardadas++] = ms;
  }

  resumo(): ResumoDeIntervalos {
    const ordenadas = this.amostras ? this.amostras.slice(0, this.guardadas).sort() : new Float32Array(0);
    const m = ordenadas.length;
    return {
      n: this.n,
      mediaMs: this.n ? arredondar(this.soma / this.n) : 0,
      p50Ms: arredondar(percentil(ordenadas, m, 50)),
      p95Ms: arredondar(percentil(ordenadas, m, 95)),
      p99Ms: arredondar(percentil(ordenadas, m, 99)),
      maxMs: arredondar(this.max),
      acima: Object.fromEntries(this.limiares.map((l, i) => [String(l), this.acima[i]])),
    };
  }
}

/** O fps real: `quadros` em `duracaoMs`, a 0,1; nulo sem quadros ou sem tempo. */
export function fpsReal(quadros: number, duracaoMs: number): number | null {
  return Number.isFinite(quadros) && Number.isFinite(duracaoMs) && quadros > 0 && duracaoMs > 0 ? arredondar1(quadros / (duracaoMs / 1000)) : null;
}
