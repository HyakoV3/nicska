// O Worker de verdade da Revisão (revisao.worker.ts, empacotado pelo Vite). À parte de revisaoTrabalho.ts para os testes não carregarem o `?worker`.
import RevisaoWorker from "./revisao.worker.ts?worker";
import type { TrabalhadorDaRevisao } from "./revisaoTrabalho";

export const criarTrabalhador = (): TrabalhadorDaRevisao => new RevisaoWorker();
