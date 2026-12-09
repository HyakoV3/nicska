// SPIKE S1 (EXPERIMENTAL, descartável): pontos e erro do teste de seek.
import { arredondar } from "./estatisticasNumeros";

/** Os três pontos do teste de seek (1/3, 1/2, 2/3 da duração), em segundos. */
export const alvosDeSeek = (duracao: number): number[] => [duracao / 3, duracao / 2, (duracao * 2) / 3].map((x) => arredondar(x, 3));

/** Erro do seek em ms: positivo se o vídeo parou depois do alvo. */
export const erroDeSeek = (alvo: number, atual: number): number => arredondar((atual - alvo) * 1000);
