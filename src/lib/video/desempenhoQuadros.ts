// Os coletores de tempo do diagnóstico de desempenho (desempenho.ts): o laço de requestAnimationFrame (intervalos entre quadros por fase), os quadros que a câmera
// entrega ao <video> da prévia, os pedaços do gravador de vídeo e as tarefas longas. Cada um vive uma medição só: nasce no início e é lido no fim. A fase de agora
// vem de `EstadoDaFase`, que a medição muda.
import { AcumuladorDeIntervalos, LIMIARES_DE_PEDACO_MS, LIMIARES_DE_QUADRO_MS, arredondar, arredondar1, fpsReal, type ResumoDeIntervalos } from "./desempenhoIntervalos";
import type { CameraEntregue, DepsDoMedidor, FaseDeMedicao, QuadrosEntregues, RelatorioDeDesempenho } from "./desempenhoTipos";

/** Quantas amostras de intervalo cada fase guarda (20 mil quadros = mais de 5 min a 60 fps; o que passar só entra nos contadores). */
const CAPACIDADE_DE_QUADROS = 20_000;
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

/** Os quadros entregues de UMA fase: contagem, duração e intervalos (só contadores e uma lista de tamanho fixo). */
type FaseEntregue = { n: number; duracaoMs: number; intervalos: AcumuladorDeIntervalos };

const faseEntregue = (limiarMs: number): FaseEntregue => ({ n: 0, duracaoMs: 0, intervalos: new AcumuladorDeIntervalos([limiarMs], CAPACIDADE_DE_QUADROS) });

function resumoEntregue(f: FaseEntregue, limiarMs: number): QuadrosEntregues {
  const r = f.intervalos.resumo();
  return { n: f.n, duracaoMs: Math.round(f.duracaoMs), fps: fpsReal(f.n, f.duracaoMs), p50Ms: r.p50Ms, p95Ms: r.p95Ms, maxMs: r.maxMs, lentos: r.acima[String(limiarMs)] ?? 0, limiarMs };
}

/** O intervalo de um quadro entregue: pelo `mediaTime` quando ele anda, senão pelo relógio. */
function intervaloEntregue(agora: { ms: number; mediaTimeS: number | null }, antes: { ms: number; mediaTimeS: number | null }): number {
  const dm = agora.mediaTimeS !== null && antes.mediaTimeS !== null ? (agora.mediaTimeS - antes.mediaTimeS) * 1000 : 0;
  return dm > 0 ? dm : agora.ms - antes.ms;
}

/** Os quadros que chegam ao <video> da prévia (`requestVideoFrameCallback`), por fase. O limiar de quadro lento é 2x o esperado pelo fps pedido. Sem a API, o resumo é nulo. */
export class ColetorDeEntregues {
  private readonly limiarMs: number;
  private readonly fases: Record<FaseDeMedicao, FaseEntregue>;
  private ultimo: { ms: number; mediaTimeS: number | null } | null = null;
  private desde: number;
  private readonly soltarObservador: (() => void) | null;
  private readonly estado: EstadoDaFase;

  constructor(d: Pick<DepsDoMedidor, "observarQuadrosEntregues">, o: { fps: number; desde: number; estado: EstadoDaFase }) {
    this.limiarMs = arredondar1((2 * 1000) / (o.fps > 0 ? o.fps : 30));
    this.fases = { standby: faseEntregue(this.limiarMs), correndo: faseEntregue(this.limiarMs) };
    this.desde = o.desde;
    this.estado = o.estado;
    this.soltarObservador = d.observarQuadrosEntregues?.(this.chegou) ?? null;
  }

  private readonly chegou = (ms: number, mediaTimeS: number | null): void => {
    const f = this.fases[this.estado.fase];
    f.n++;
    const agora = { ms, mediaTimeS };
    if (this.ultimo) f.intervalos.registrar(intervaloEntregue(agora, this.ultimo));
    this.ultimo = agora;
  };

  /** A fase `de` terminou em `agora`: a duração dela cresce e a próxima conta daqui. */
  fecharFase(de: FaseDeMedicao, agora: number): void {
    this.fases[de].duracaoMs += agora - this.desde;
    this.desde = agora;
  }

  soltar(): void {
    this.soltarObservador?.();
  }

  resumo(fpsPedido: number): CameraEntregue | null {
    if (this.soltarObservador === null) return null;
    return { fpsPedido, standby: resumoEntregue(this.fases.standby, this.limiarMs), correndo: resumoEntregue(this.fases.correndo, this.limiarMs) };
  }
}
