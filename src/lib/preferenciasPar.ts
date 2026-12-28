import { ehNumero, guardar, lerObjeto, limitar } from "./preferenciasArmazenamento";

/** O par time de treino (parTime.ts): o tempo do par, quantas repetições e o descanso entre elas. */
export const LIMITES_PAR = {
  parMs: { min: 500, max: 30_000, passo: 100 },
  repeticoes: { min: 1, max: 30, passo: 1 },
  descansoMs: { min: 2000, max: 30_000, passo: 1000 },
} as const;
export const parPadrao = () => ({ parMs: 2000, repeticoes: 5, descansoMs: 5000 });
const CHAVE_PAR = "prefs.par";

/** O valor no passo do controle e dentro dos limites. */
const naGrade = (v: number, l: { min: number; max: number; passo: number }) => limitar(Math.round(v / l.passo) * l.passo, l.min, l.max);

export function lerPar(): ReturnType<typeof parPadrao> {
  const p = parPadrao();
  const o = lerObjeto(CHAVE_PAR) ?? {};
  for (const k of ["parMs", "repeticoes", "descansoMs"] as const) if (ehNumero(o[k])) p[k] = naGrade(o[k], LIMITES_PAR[k]);
  return p;
}

export function salvarPar(p: ReturnType<typeof parPadrao>) {
  guardar(CHAVE_PAR, p);
}
