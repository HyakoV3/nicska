// SPIKE S1 (EXPERIMENTAL, descartável): quadros apresentados e quadros descartados.
import { arredondar } from "./estatisticasNumeros";

export type ResumoFps = { quadros: number; fpsMedio: number; intervaloMedianoMs: number; maiorIntervaloMs: number; atrasados: number; percentualAtrasados: number };

const mediana = (xs: number[]): number => {
  const o = [...xs].sort((a, b) => a - b);
  return o.length ? o[Math.floor(o.length / 2)]! : 0;
};

/** Resume os instantes (ms, do `requestVideoFrameCallback`) em que cada quadro foi apresentado. "Atrasado": intervalo acima de 1,5 vez a mediana. */
export function resumirFps(instantesMs: number[]): ResumoFps {
  const iv = instantesMs.slice(1).map((t, i) => t - instantesMs[i]!);
  const med = mediana(iv);
  const total = iv.reduce((s, x) => s + x, 0);
  const atrasados = med > 0 ? iv.filter((x) => x > med * 1.5).length : 0;
  return {
    quadros: instantesMs.length,
    fpsMedio: total > 0 ? arredondar((iv.length / total) * 1000) : 0,
    intervaloMedianoMs: arredondar(med),
    maiorIntervaloMs: arredondar(iv.reduce((m, x) => Math.max(m, x), 0)),
    atrasados,
    percentualAtrasados: iv.length ? arredondar((atrasados / iv.length) * 100) : 0,
  };
}

/** Percentual de quadros descartados (0 se não há quadros). */
export const percentualDescartado = (descartados: number, total: number): number => (total > 0 ? arredondar((descartados / total) * 100, 3) : 0);
