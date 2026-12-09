// As contas de QUADROS do Diagnóstico da câmera: transformar os instantes de chegada em fps médio, p50/p95/máximo dos intervalos e quantos passaram do limiar
// de quadro lento. Ficam separadas da medição (cameraMedicaoDeFps.ts) porque são puras e testáveis sem câmera.
import { fpsReal } from "./desempenhoIntervalos";
import { resumirIntervalos } from "./desempenhoQuadros";

export type QuadrosMedidos = {
  /** Quadros contados na janela. */
  n: number;
  /** Da primeira à última chegada (ms). */
  duracaoMs: number;
  fps: number | null;
  p50Ms: number;
  p95Ms: number;
  maxMs: number;
  /** Intervalos acima do limiar de quadro lento (o dobro do esperado para a taxa pedida). */
  lentos: number;
  limiarMs: number;
};

/** O que o <video> apresentou e o que a faixa produziu, medidos na mesma janela. */
export type Medida = { video: QuadrosMedidos | null; trilha: QuadrosMedidos | null };

/** Resume os instantes (ms) em que cada quadro chegou: fps médio, p50/p95/máximo dos intervalos e quantos passaram do limiar. */
export function resumirQuadros(instantes: readonly number[], limiarMs: number): QuadrosMedidos {
  const intervalos = instantes.slice(1).map((t, i) => t - instantes[i]!);
  const resumo = resumirIntervalos(intervalos, [limiarMs]);
  const duracaoMs = instantes.length > 1 ? Math.round(instantes[instantes.length - 1]! - instantes[0]!) : 0;
  return { n: instantes.length, duracaoMs, fps: fpsReal(intervalos.length, duracaoMs), p50Ms: resumo.p50Ms, p95Ms: resumo.p95Ms, maxMs: resumo.maxMs, lentos: resumo.acima[String(limiarMs)] ?? 0, limiarMs };
}
