// As peças que o Detector monta quando ninguém as passa (src/lib/detectorIncremental.ts): o histórico circular, o envelope RMS e a procura do tom. Ficam aqui,
// fora da classe, para o Detector depender só da forma delas (`PecasDoDetector`) e quem quiser trocar uma peça a passe por parâmetro.
import { Historico } from "./detectorHistorico";
import { EnvelopeRms } from "./detectorSinal";
import { ProcuraDoTom } from "./detectorTom";

export type PecasDoDetector = {
  historico: (tamanho: number) => Historico;
  envelope: (janela: number) => EnvelopeRms;
  tom: (janela: number, passo: number) => ProcuraDoTom;
};

export const PECAS_PADRAO: PecasDoDetector = {
  historico: (tamanho) => new Historico(tamanho),
  envelope: (janela) => new EnvelopeRms(janela),
  tom: (janela, passo) => new ProcuraDoTom(janela, passo),
};
