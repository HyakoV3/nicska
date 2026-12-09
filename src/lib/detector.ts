// O detector de apito e disparos, como o resto do app o usa: o `Detector` incremental (detectorIncremental.ts, que explica o método) e, aqui, a análise
// de um áudio inteiro (reprocessamento na Revisão e testes), que o roda em blocos como o AudioWorklet.
import { Detector } from "./detectorIncremental";
import type { OpcoesDetector } from "./detectorOpcoes";

export { Detector, SUBIDA, TAU_CAUDA_S } from "./detectorIncremental";
export { OPCOES_PADRAO, pisoDeNivel, type Evento, type OpcoesDetector, type TipoEvento } from "./detectorOpcoes";
export { fracaoDeTom, type JanelaDeTom } from "./detectorSinal";

export type Resultado = {
  /** Amostra do início do apito, ou null se não foi ouvido. */
  apito: number | null;
  /** Amostras dos disparos, na ordem. */
  disparos: number[];
};

/** Janela (s no áudio) em que um tom ainda vale como apito; fora dela o apito é descartado e o detector volta a procurar, como o Timer faz ao vivo (`timerFase`). */
export type JanelaDoApito = { iniS: number; fimS: number };

/**
 * Roda o detector sobre um áudio inteiro (reprocessamento e testes), em blocos de 128 amostras como o worklet. Com `janelaApito`, um apito fora dela é
 * descartado e o detector é reaberto (`reabrirApito`), o mesmo que a escuta ao vivo faz quando o Timer classifica o tom como fora da janela.
 */
export function analisar(x: ArrayLike<number>, taxa: number, opcoes: Partial<OpcoesDetector> = {}, janelaApito?: JanelaDoApito): Resultado {
  const d = new Detector(taxa, opcoes);
  const r: Resultado = { apito: null, disparos: [] };
  const BLOCO = 128;
  const bloco = new Float32Array(BLOCO);
  for (let i = 0; i < x.length; i += BLOCO) {
    const n = Math.min(BLOCO, x.length - i);
    for (let k = 0; k < n; k++) bloco[k] = x[i + k];
    for (const e of d.processar(n === BLOCO ? bloco : bloco.subarray(0, n))) {
      if (e.tipo === "apito") {
        const t = e.amostra / taxa;
        if (janelaApito && (t < janelaApito.iniS || t > janelaApito.fimS)) d.reabrirApito();
        else r.apito ??= e.amostra;
      } else r.disparos.push(e.amostra);
    }
  }
  return r;
}

export function detectarApito(x: ArrayLike<number>, taxa: number, opcoes: Partial<OpcoesDetector> = {}): number | null {
  return analisar(x, taxa, opcoes).apito;
}

export function detectarDisparos(x: ArrayLike<number>, taxa: number, opcoes: Partial<OpcoesDetector> = {}): number[] {
  return analisar(x, taxa, opcoes).disparos;
}

/** A taxa de amostragem do áudio e, para quando o apito não foi ouvido, o instante agendado mais a latência de saída (em amostras). */
export type BaseDosTempos = { taxa: number; inicioEstimadoAmostra?: number };

/**
 * Instantes dos disparos em ms desde o apito (o zero da tentativa). Sem apito ouvido, usa `inicioEstimadoAmostra` e devolve `inicio: "estimado"`.
 * Disparos antes do zero são descartados.
 */
export function temposEmMs(r: Resultado, base: BaseDosTempos): { inicio: "detectado" | "estimado"; disparos_ms: number[] } | null {
  const zero = r.apito ?? base.inicioEstimadoAmostra;
  if (zero === undefined) return null;
  const ms = r.disparos.filter((a) => a >= zero).map((a) => Math.round(((a - zero) / base.taxa) * 1000));
  return { inicio: r.apito !== null ? "detectado" : "estimado", disparos_ms: ms };
}
