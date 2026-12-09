// Revisão de uma tentativa fachada: a API está dividida por assunto em `revisaoEdicao.ts`, `revisaoReprocesso.ts`, `revisaoEnvelope.ts` e `revisaoLinha.ts`. Importe daqui.
export { apagarDisparo, DISTANCIA_MINIMA_MS, disparoPerto, edicaoDe, foiEditada, inserirDisparo, type Edicao } from "./revisaoEdicao";
export { opcoesDoAoVivo, reprocessar, TAXA_DA_REVISAO, type AudioDecodificado, type OpcoesReprocesso, type Reprocessado } from "./revisaoReprocesso";
export { decimarEnvelope, envelopeParaTela, PONTOS_MAXIMOS_DA_LINHA } from "./revisaoEnvelope";
export { instanteNaLinha, janelaDaLinha, posicaoNaLinha } from "./revisaoLinha";
