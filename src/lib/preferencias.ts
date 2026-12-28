// Preferências guardadas no aparelho (localStorage). Tudo é validado ao ler (`ler`, nunca `JSON.parse` solto) e qualquer falha de armazenamento é
// ignorada: o app segue com o padrão. Os valores padrão do detector são HIPÓTESES até a Etapa 1 (docs/calibracao.md) trazer números medidos.
// As do vídeo ficam em preferenciasVideo.ts, as do Laboratório e os relatórios de desempenho em preferenciasLaboratorio.ts, e o apoio (ler e guardar sem
// lançar) em preferenciasArmazenamento.ts; este módulo reexporta as do vídeo e do Laboratório, então os imports não mudam.
import { MAXIMO_DE_NOMES, type NomeLembrado } from "./nomesDePercurso";
import { ehNumero, guardar, lerObjeto, limitar, marcaDeUmaVez, type Guardado } from "./preferenciasArmazenamento";

export * from "./preferenciasVideo";
export * from "./preferenciasLaboratorio";

/** Quais cartões de Ajustes ficam abertos. Créditos abre sempre fechado. */
export type AjustesAbertos = { aparencia: boolean; idioma: boolean };

const CHAVE_AJUSTES = "prefs.ajustes";

/** Padrão: todos fechados, cada um com o estado na linha de cima. */
export const ajustesPadrao = (): AjustesAbertos => ({ aparencia: false, idioma: false });

export function lerAjustes(): AjustesAbertos {
  const p = ajustesPadrao();
  const o = lerObjeto(CHAVE_AJUSTES);
  if (o) for (const k of Object.keys(p) as (keyof AjustesAbertos)[]) if (typeof o[k] === "boolean") p[k] = o[k];
  return p;
}

export function salvarAjustes(a: AjustesAbertos) {
  guardar(CHAVE_AJUSTES, { aparencia: a.aparencia, idioma: a.idioma });
}

/**
 * Ajustes do timer: atraso do apito (aleatório entre mínimo e máximo, em ms; fixo se iguais), sensibilidade (0 a 1), tempo morto (ms) e quanto
 * silêncio depois do último disparo encerra a escuta (ms); `batidas`: 0 desligado, ou 2 ou 3 batidas no celular para iniciar o Standby; `standbyVoz` (padrão sim), `standbyVibrar` (padrão sim) e `standbyBipe` (padrão não) são os avisos de que o Standby começou; a voz tem precedência sobre o bipe; `vibracao321` (padrão não) troca a vibração longa por 3 toques, 2 toques e, no apito, 1 toque (para quem não ouve).
 */
export type PrefsTimer = { atrasoMinMs: number; atrasoMaxMs: number; sensibilidade: number; tempoMortoMs: number; silencioMs: number; batidas: 0 | 2 | 3; standbyVibrar: boolean; standbyBipe: boolean; standbyVoz: boolean; vibracao321: boolean };

export const LIMITES_TIMER = {
  atrasoMs: { min: 0, max: 10000, passo: 500 },
  sensibilidade: { min: 0.1, max: 1, passo: 0.1 },
  tempoMortoMs: { min: 20, max: 200, passo: 10 },
  silencioMs: { min: 2000, max: 60000, passo: 1000 },
} as const;

export const timerPadrao = (): PrefsTimer => ({ atrasoMinMs: 1000, atrasoMaxMs: 4000, sensibilidade: 0.6, tempoMortoMs: 60, silencioMs: 15000, batidas: 0, standbyVibrar: true, standbyBipe: false, standbyVoz: true, vibracao321: false });

const CHAVE_TIMER = "prefs.timer";

/** Os campos numéricos de `PrefsTimer` e os limites de cada um. */
const CAMPOS_NUMERICOS = [
  ["atrasoMinMs", LIMITES_TIMER.atrasoMs],
  ["atrasoMaxMs", LIMITES_TIMER.atrasoMs],
  ["sensibilidade", LIMITES_TIMER.sensibilidade],
  ["tempoMortoMs", LIMITES_TIMER.tempoMortoMs],
  ["silencioMs", LIMITES_TIMER.silencioMs],
] as const;
const CAMPOS_BOOLEANOS = ["standbyVibrar", "standbyBipe", "standbyVoz", "vibracao321"] as const;

/** Copia para `p` os campos válidos de `o` (números limitados, booleanos, `batidas` 2 ou 3). */
function mesclar(p: PrefsTimer, o: Guardado): void {
  for (const [k, l] of CAMPOS_NUMERICOS) if (ehNumero(o[k])) p[k] = limitar(o[k], l.min, l.max);
  for (const k of CAMPOS_BOOLEANOS) if (typeof o[k] === "boolean") p[k] = o[k];
  if (o.batidas === 2 || o.batidas === 3) p.batidas = o.batidas; // qualquer outra coisa vale desligado
}

export function lerTimer(): PrefsTimer {
  const p = timerPadrao();
  const o = lerObjeto(CHAVE_TIMER);
  if (o) mesclar(p, o);
  if (p.atrasoMaxMs < p.atrasoMinMs) p.atrasoMaxMs = p.atrasoMinMs; // o máximo nunca fica abaixo do mínimo
  return p;
}

export function salvarTimer(p: PrefsTimer) {
  guardar(CHAVE_TIMER, p);
}

/** O aviso da voz do Standby (baia vizinha) aparece uma única vez na vida do app; esta marca guarda que já apareceu. */
export const { ler: lerAvisoVozVisto, salvar: salvarAvisoVozVisto } = marcaDeUmaVez("prefs.avisoVozVisto", "visto");

/** O aviso "aplicativo independente e não oficial" (Ajustes) fica no topo até a pessoa tocar em "Concordo"; depois some (o texto segue fixo em Sobre). Esta marca guarda o "Concordo". */
export const { ler: lerAvisoIndependenteVisto, salvar: salvarAvisoIndependenteVisto } = marcaDeUmaVez("prefs.avisoIndependenteVisto", "visto");

/** A orientação de primeiro uso (e o pré-aviso do microfone) aparece na tela do Timer até a pessoa tocar em Standby uma vez. */
export const { ler: lerPrimeiroStandbyFeito, salvar: salvarPrimeiroStandbyFeito } = marcaDeUmaVez("prefs.primeiroStandbyFeito", "feito");

/** Os nomes de percurso que a pessoa já digitou (com os disparos), para sugerir ao criar um novo. Validados ao ler. */
const CHAVE_NOMES = "prefs.nomesDePercurso";

const ehNomeGuardado = (x: unknown): x is Guardado & { nome: string } => typeof x === "object" && x !== null && typeof (x as { nome?: unknown }).nome === "string";

/** O nome (no máximo 80 caracteres) e os disparos, se forem um número. */
function nomeLembrado(x: Guardado & { nome: string }): NomeLembrado {
  const nome = x.nome.slice(0, 80);
  return ehNumero(x.disparos) ? { nome, disparos: x.disparos } : { nome };
}

export function lerNomesDePercurso(): NomeLembrado[] {
  const o = lerObjeto(CHAVE_NOMES);
  if (!Array.isArray(o?.itens)) return [];
  return (o.itens as unknown[]).filter(ehNomeGuardado).slice(0, MAXIMO_DE_NOMES).map(nomeLembrado);
}

export function salvarNomesDePercurso(itens: NomeLembrado[]) {
  guardar(CHAVE_NOMES, { itens });
}

/** O par time de treino (parTime.ts): o tempo do par, quantas repetições e o descanso entre elas. */
export const LIMITES_PAR = {
  parMs: { min: 500, max: 30_000, passo: 100 },
  repeticoes: { min: 1, max: 30, passo: 1 },
  descansoMs: { min: 2000, max: 30_000, passo: 1000 },
} as const;
export const parPadrao = () => ({ parMs: 2000, repeticoes: 5, descansoMs: 5000 });
const CHAVE_PAR = "prefs.par";

export function lerPar(): ReturnType<typeof parPadrao> {
  const p = parPadrao();
  const o = lerObjeto(CHAVE_PAR) ?? {};
  for (const k of ["parMs", "repeticoes", "descansoMs"] as const) if (ehNumero(o[k])) p[k] = limitar(o[k], LIMITES_PAR[k].min, LIMITES_PAR[k].max);
  return p;
}

export function salvarPar(p: ReturnType<typeof parPadrao>) {
  guardar(CHAVE_PAR, p);
}
