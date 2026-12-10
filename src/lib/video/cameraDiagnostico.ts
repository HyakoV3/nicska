// O Diagnóstico da câmera: roda o roteiro de pedidos (resolução × taxa × estratégia) um de cada vez no <video> da tela, lê o hardware pela ponte e monta o relatório
// com o resumo em texto. É a ferramenta que responde "o sensor faz 60?", "a WebView pede 60?" e "o que sai no <video> e no arquivo?" no mesmo aparelho.
import { versaoDoApp } from "../dados";
import { ambienteDoNavegador } from "./desempenhoNavegador";
import type { AmbienteDoAparelho } from "./desempenhoTipos";
import { lerCamerasFisicas, type CameraFisica } from "./cameraFisica";
import { roteiroDoTeste, type PedidoDeTeste, type RoteiroDoTeste } from "./cameraEstrategias";
import type { Camera } from "./formato";
import { executarTeste, type ResultadoDoTeste } from "./cameraTeste";
import { resumoDoDiagnostico, type ResumoDoDiagnostico } from "./cameraResumo";

export type OpcoesDoDiagnostico = { roteiro: RoteiroDoTeste; camera: Camera; duracaoMs: number; video: HTMLVideoElement; signal?: AbortSignal };
export type ProgressoDoDiagnostico = { feito: number; total: number; pedido: PedidoDeTeste | null; resultado?: ResultadoDoTeste };

export type RelatorioDaCamera = {
  formato: "nicska-camera/1";
  quando: string;
  app: string;
  ambiente: AmbienteDoAparelho;
  cameraPedida: Camera;
  roteiro: RoteiroDoTeste;
  duracaoMs: number;
  /** O que o hardware declara, ou nulo sem a ponte `NkCamera`. */
  hardware: CameraFisica[] | null;
  resultados: ResultadoDoTeste[];
  resumo: ResumoDoDiagnostico;
};

type Execucao = { opcoes: OpcoesDoDiagnostico; pedidos: PedidoDeTeste[] };
type Montagem = { opcoes: OpcoesDoDiagnostico; hardware: CameraFisica[] | null; resultados: ResultadoDoTeste[] };
type Aviso = { aoProgresso?: (p: ProgressoDoDiagnostico) => void; total: number; indice: number };

const entradaDe = (e: Execucao, pedido: PedidoDeTeste) => ({ pedido, video: e.opcoes.video, duracaoMs: e.opcoes.duracaoMs, signal: e.opcoes.signal });

const avisarPedido = (a: Aviso, pedido: PedidoDeTeste): void => a.aoProgresso?.({ feito: a.indice, total: a.total, pedido });
const avisarResultado = (a: Aviso, resultado: ResultadoDoTeste): void => a.aoProgresso?.({ feito: a.indice, total: a.total, pedido: null, resultado });

/** Roda os pedidos em sequência (a câmera é uma só) e avisa o progresso antes e depois de cada um. */
async function rodarPedidos(e: Execucao, aoProgresso?: (p: ProgressoDoDiagnostico) => void): Promise<ResultadoDoTeste[]> {
  const resultados: ResultadoDoTeste[] = [];
  const aviso: Aviso = { aoProgresso, total: e.pedidos.length, indice: 0 };
  for (const [i, pedido] of e.pedidos.entries()) {
    e.opcoes.signal?.throwIfAborted();
    aviso.indice = i;
    avisarPedido(aviso, pedido);
    const resultado = await executarTeste(entradaDe(e, pedido));
    resultados.push(resultado);
    aviso.indice = i + 1;
    avisarResultado(aviso, resultado);
  }
  return resultados;
}

function montarRelatorio({ opcoes, hardware, resultados }: Montagem): RelatorioDaCamera {
  const resumo = resumoDoDiagnostico({ hardware, camera: opcoes.camera, resultados });
  return { formato: "nicska-camera/1", quando: new Date().toISOString(), app: versaoDoApp(), ambiente: ambienteDoNavegador(), cameraPedida: opcoes.camera, roteiro: opcoes.roteiro, duracaoMs: opcoes.duracaoMs, hardware, resultados, resumo };
}

/** Roda o roteiro inteiro e devolve o relatório; `aoProgresso` recebe cada pedido e cada resultado. `o.signal` cancela a varredura (rejeita com o motivo do cancelamento). */
export async function rodarDiagnostico(o: OpcoesDoDiagnostico, aoProgresso?: (p: ProgressoDoDiagnostico) => void): Promise<RelatorioDaCamera> {
  const pedidos = roteiroDoTeste(o.roteiro);
  const hardware = lerCamerasFisicas();
  const resultados = await rodarPedidos({ opcoes: o, pedidos }, aoProgresso);
  return montarRelatorio({ opcoes: o, hardware, resultados });
}
