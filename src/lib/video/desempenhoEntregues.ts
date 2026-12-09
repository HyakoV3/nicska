// Os quadros que a câmera entrega ao <video> da prévia, por fase, para o diagnóstico de desempenho (desempenho.ts): contagem, fps real, intervalos e as trocas do
// <video> no meio da medição (A8). Vive uma medição só, como os outros coletores (desempenhoQuadros.ts).
import { AcumuladorDeIntervalos, arredondar1, fpsReal } from "./desempenhoIntervalos";
import { CAPACIDADE_DE_QUADROS, type EstadoDaFase } from "./desempenhoQuadros";
import type { CameraEntregue, DepsDoMedidor, FaseDeMedicao, QuadrosEntregues } from "./desempenhoTipos";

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

/** Os quadros que chegam ao <video> da prévia (`requestVideoFrameCallback`), por fase, com as trocas do <video> no meio (A8). O limiar de quadro lento é 2x o esperado pelo fps pedido. Sem a API, o resumo é nulo. */
export class ColetorDeEntregues {
  private readonly limiarMs: number;
  private readonly fases: Record<FaseDeMedicao, FaseEntregue>;
  private ultimo: { ms: number; mediaTimeS: number | null } | null = null;
  private desde: number;
  /** Há um <video> com fluxo ligado (sem os avisos do observador, vale do começo ao fim). */
  private ligado = true;
  private trocas = 0;
  private readonly soltarObservador: (() => void) | null;
  private readonly estado: EstadoDaFase;
  private readonly agora: () => number;

  constructor(d: Pick<DepsDoMedidor, "observarQuadrosEntregues" | "agora">, o: { fps: number; desde: number; estado: EstadoDaFase }) {
    this.limiarMs = arredondar1((2 * 1000) / (o.fps > 0 ? o.fps : 30));
    this.fases = { standby: faseEntregue(this.limiarMs), correndo: faseEntregue(this.limiarMs) };
    this.desde = o.desde;
    this.estado = o.estado;
    this.agora = d.agora;
    this.soltarObservador = d.observarQuadrosEntregues?.(this.chegou, { aoVincular: this.vinculou, aoTrocar: this.trocou }) ?? null;
  }

  private readonly chegou = (ms: number, mediaTimeS: number | null): void => {
    const f = this.fases[this.estado.fase];
    f.n++;
    const agora = { ms, mediaTimeS };
    if (this.ultimo) f.intervalos.registrar(intervaloEntregue(agora, this.ultimo));
    this.ultimo = agora;
  };

  /** O contador ficou sem <video> com fluxo (ou voltou a ter): o tempo sem vínculo não conta na duração da fase, e o intervalo que cruza o buraco não é medido. */
  private readonly vinculou = (ligado: boolean): void => {
    if (ligado === this.ligado) return;
    const agora = this.agora();
    if (!ligado) this.fases[this.estado.fase].duracaoMs += agora - this.desde;
    this.desde = agora;
    this.ligado = ligado;
    this.ultimo = null;
  };

  /** Religou num <video> ou fluxo novo: conta a troca (o `mediaTime` do fluxo novo recomeça; o intervalo que a cruza não é medido). */
  private readonly trocou = (): void => {
    this.trocas++;
    this.ultimo = null;
  };

  /** A fase `de` terminou em `agora`: a duração dela cresce (se havia <video>) e a próxima conta daqui. */
  fecharFase(de: FaseDeMedicao, agora: number): void {
    if (this.ligado) this.fases[de].duracaoMs += agora - this.desde;
    this.desde = agora;
  }

  soltar(): void {
    this.soltarObservador?.();
  }

  resumo(fpsPedido: number): CameraEntregue | null {
    if (this.soltarObservador === null) return null;
    return { fpsPedido, standby: resumoEntregue(this.fases.standby, this.limiarMs), correndo: resumoEntregue(this.fases.correndo, this.limiarMs), trocasDoVideo: this.trocas };
  }
}
