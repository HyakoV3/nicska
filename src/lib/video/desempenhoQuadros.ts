// Os coletores de tempo do diagnóstico de desempenho (desempenho.ts): o laço de requestAnimationFrame (intervalos entre quadros por fase), os pedaços do gravador
// de vídeo e as tarefas longas (os quadros que a câmera entrega ao <video> da prévia ficam em desempenhoEntregues.ts). Cada um vive uma medição só: nasce no início e é lido no fim. A fase de agora
// vem de `EstadoDaFase`, que a medição muda.
import { AcumuladorDeIntervalos, LIMIARES_DE_PEDACO_MS, LIMIARES_DE_QUADRO_MS, arredondar, type ResumoDeIntervalos } from "./desempenhoIntervalos";
import type { DepsDoMedidor, FaseDeMedicao, RelatorioDeDesempenho } from "./desempenhoTipos";

/** Quantas amostras de intervalo cada fase guarda (20 mil quadros = mais de 5 min a 60 fps; o que passar só entra nos contadores). */
export const CAPACIDADE_DE_QUADROS = 20_000;
const CAPACIDADE_DE_PEDACOS = 600;

export type EstadoDaFase = { readonly fase: FaseDeMedicao };

/** O resumo de uma lista pronta de intervalos (ms): a mesma conta do acumulador, para quem já tem os números. */
export function resumirIntervalos(intervalos: readonly number[], limiares: readonly number[] = LIMIARES_DE_QUADRO_MS): ResumoDeIntervalos {
  const a = new AcumuladorDeIntervalos(limiares, Math.max(1, intervalos.length));
  for (const v of intervalos) a.registrar(v);
  return a.resumo();
}

const quadrosDaFase = () => new AcumuladorDeIntervalos(LIMIARES_DE_QUADRO_MS, CAPACIDADE_DE_QUADROS);

/** O laço de requestAnimationFrame: o intervalo entre dois quadros conta na fase de agora (o que cruza a troca conta na fase nova). */
export class LacoDeQuadros {
  private readonly fases: Record<FaseDeMedicao, AcumuladorDeIntervalos> = { standby: quadrosDaFase(), correndo: quadrosDaFase() };
  private ultimo = -1;
  private id: number;

  constructor(
    private readonly d: Pick<DepsDoMedidor, "pedirQuadro" | "cancelarQuadro">,
    private readonly estado: EstadoDaFase,
  ) {
    this.id = d.pedirQuadro(this.quadro);
  }

  private readonly quadro = (ts: number): void => {
    if (this.ultimo >= 0) this.fases[this.estado.fase].registrar(ts - this.ultimo);
    this.ultimo = ts;
    this.id = this.d.pedirQuadro(this.quadro);
  };

  parar(): void {
    this.d.cancelarQuadro(this.id);
  }

  resumo(): Record<FaseDeMedicao, ResumoDeIntervalos> {
    return { standby: this.fases.standby.resumo(), correndo: this.fases.correndo.resumo() };
  }
}

/** As tarefas longas (PerformanceObserver "longtask"): contagem, soma e máximo; sem suporte, o relatório diz que não suporta. */
export class ColetorDeTarefasLongas {
  private n = 0;
  private somaMs = 0;
  private maxMs = 0;
  private readonly soltar: (() => void) | null;

  constructor(d: Pick<DepsDoMedidor, "observarTarefasLongas">) {
    this.soltar = d.observarTarefasLongas?.(this.registrar) ?? null;
  }

  private readonly registrar = (ms: number): void => {
    this.n++;
    this.somaMs += ms;
    if (ms > this.maxMs) this.maxMs = ms;
  };

  parar(): void {
    this.soltar?.();
  }

  resumo(): RelatorioDeDesempenho["tarefasLongas"] {
    return { suportado: this.soltar !== null, n: this.n, somaMs: arredondar(this.somaMs), maxMs: arredondar(this.maxMs) };
  }
}

/** Os intervalos entre os pedaços do gravador de vídeo (o gancho do `GravadorDeVideo`); nenhum pedaço, resumo nulo. */
export class ColetorDePedacos {
  private readonly intervalos = new AcumuladorDeIntervalos(LIMIARES_DE_PEDACO_MS, CAPACIDADE_DE_PEDACOS);
  private n = 0;
  private ultimo = -1;

  registrar(agoraMs: number): void {
    this.n++;
    if (this.ultimo >= 0) this.intervalos.registrar(agoraMs - this.ultimo);
    this.ultimo = agoraMs;
  }

  resumo(): RelatorioDeDesempenho["pedacosDeVideo"] {
    return this.n > 0 ? { ...this.intervalos.resumo(), nPedacos: this.n } : null;
  }
}
