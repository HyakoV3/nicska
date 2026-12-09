// Histórico circular do detector (src/lib/detectorIncremental.ts): guarda as últimas amostras (do sinal, do envelope, da cauda) em Float32, como o
// detector sempre guardou (o arredondamento para 32 bits faz parte da saída: tests/detector-caracterizacao.test.ts).
import { fracaoDeTom } from "./detectorSinal";

/** O tom procurado num trecho `[ini, fim)` do histórico. */
export type TomNoHistorico = { ini: number; fim: number; frequencia: number; taxa: number };

/** Histórico circular indexado pelo número absoluto da amostra (só as últimas `tamanho` valem). */
export class Historico {
  private readonly v: Float32Array;

  constructor(readonly tamanho: number) {
    this.v = new Float32Array(tamanho);
  }

  em(i: number): number {
    return this.v[i % this.tamanho];
  }

  gravar(i: number, valor: number): void {
    this.v[i % this.tamanho] = valor;
  }

  /** Soma dos quadrados do trecho `[ini, fim)` (com `** 2`, como a procura do tom sempre fez). */
  energia(ini: number, fim: number): number {
    let e = 0;
    for (let i = ini; i < fim; i++) e += this.em(i) ** 2;
    return e;
  }

  /** `fracaoDeTom` do trecho, copiado antes para um vetor contíguo. */
  fracaoDeTom(t: TomNoHistorico): number {
    const x = new Float32Array(t.fim - t.ini);
    for (let i = t.ini; i < t.fim; i++) x[i - t.ini] = this.em(i);
    return fracaoDeTom({ x, ini: 0, fim: x.length, frequencia: t.frequencia, taxa: t.taxa });
  }
}
