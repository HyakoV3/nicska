// As peças PURAS de processamento de sinal do detector (src/lib/detectorIncremental.ts): energia, Goertzel, envelope RMS e a volta até o início de um
// som. Nada aqui decide se algo é apito ou tiro; só faz as contas, na mesma ordem de sempre (a precisão depende de cada operação ficar igual:
// tests/detector-caracterizacao.test.ts confere a saída bit a bit).

/** Um trecho `[ini, fim)` de um sinal. */
export type Trecho = { x: ArrayLike<number>; ini: number; fim: number };

/** O que `fracaoDeTom` mede: um trecho, a frequência procurada (Hz) e a taxa de amostragem (Hz). */
export type JanelaDeTom = Trecho & { frequencia: number; taxa: number };

/** O Goertzel soma três frequências vizinhas (±50 Hz): relógios e alto-falantes não acertam o tom ao hertz. */
const DESVIOS_TOM_HZ = [-50, 0, 50];

/** Fração do pico em que se marca o início de um som (volta-se até o envelope cair abaixo dela). */
export const FRACAO_INICIO = 0.35;

/** Soma dos quadrados do trecho. */
export function energia(t: Trecho): number {
  let e = 0;
  for (let i = t.ini; i < t.fim; i++) e += t.x[i] * t.x[i];
  return e;
}

/** |X|² de Goertzel do trecho na frequência angular `w` (rad/amostra). */
export function goertzel(t: Trecho, w: number): number {
  const c = 2 * Math.cos(w);
  let s1 = 0;
  let s2 = 0;
  for (let i = t.ini; i < t.fim; i++) {
    const s0 = t.x[i] + c * s1 - s2;
    s2 = s1;
    s1 = s0;
  }
  return s1 * s1 + s2 * s2 - c * s1 * s2;
}

/** Fração da energia do trecho que está perto de `frequencia` (0 a 1; um tom puro dá cerca de 1). */
export function fracaoDeTom(j: JanelaDeTom): number {
  const n = j.fim - j.ini;
  if (n <= 0) return 0;
  const e = energia(j);
  if (e <= 1e-12) return 0;
  let tom = 0;
  for (const d of DESVIOS_TOM_HZ) tom += goertzel(j, (2 * Math.PI * (j.frequencia + d)) / j.taxa);
  return Math.min(1, (2 * tom) / (n * e));
}

/** Envelope RMS das últimas `janela` amostras, atualizado amostra a amostra (soma corrente dos quadrados). */
export class EnvelopeRms {
  private readonly quadrados: Float64Array;
  private soma = 0;

  constructor(private readonly janela: number) {
    this.quadrados = new Float64Array(janela);
  }

  /** Entra a amostra `v` de número `n` (contado desde 0, uma por chamada); devolve o RMS da janela que termina nela. */
  proximo(n: number, v: number): number {
    const q = v * v;
    const pos = n % this.janela;
    this.soma += q - this.quadrados[pos];
    this.quadrados[pos] = q;
    return Math.sqrt(Math.max(0, this.soma) / this.janela);
  }
}

/**
 * Onde começa um som: o pico do envelope em `[picoDe, picoAte]` (ambos inclusos), e depois a volta a partir de `de` enquanto o envelope anterior passa
 * de `FRACAO_INICIO` do pico, sem passar de `minimo` nem andar `limite` amostras ou mais.
 */
export type VoltaAoInicio = { picoDe: number; picoAte: number; de: number; minimo: number; limite: number };

export function inicioDoSom(envelope: { em(i: number): number }, p: VoltaAoInicio): number {
  let pico = 0;
  for (let i = p.picoDe; i <= p.picoAte; i++) pico = Math.max(pico, envelope.em(i));
  let j = p.de;
  while (j > p.minimo && p.de - j < p.limite && envelope.em(j - 1) > FRACAO_INICIO * pico) j--;
  return j;
}
