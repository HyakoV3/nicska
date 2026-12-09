// As peças concretas que o AudioWorklet da escuta (escuta.worklet.ts) usa: o detector do app e o silêncio que cobre um furo. Ficam fora do processador,
// para ele depender só da forma delas (`DetectorDoWorklet`), e o worklet continua empacotado com os imports relativos, como antes.
import { Detector, type Evento, type OpcoesDetector } from "./detector";

/** O que o processador usa do detector: a forma, não a classe. */
export type DetectorDoWorklet = {
  readonly amostrasVistas: number;
  processar(quadro: ArrayLike<number>): readonly Evento[];
  reabrirApito(): void;
};
export type FabricaDoDetector = (taxa: number, opcoes?: Partial<OpcoesDetector>) => DetectorDoWorklet;

export const detectorPadrao: FabricaDoDetector = (taxa, opcoes) => new Detector(taxa, opcoes);

/** Silêncio com que se cobre um furo, em blocos deste tamanho (A9: nada do tamanho do furo é alocado na thread de áudio). */
export const SILENCIO = new Float32Array(128);
