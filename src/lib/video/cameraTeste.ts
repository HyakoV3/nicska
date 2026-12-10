// A execução de UM pedido do Diagnóstico da câmera: abre a câmera, mede o que o <video> apresenta e o que a faixa produz, opcionalmente grava e mede o fps do
// arquivo, e fecha tudo. Cada pedido roda sozinho (o Android não abre a mesma câmera duas vezes) e devolve um resultado, nunca lança.
import { nomeDoTeste, restricoesDoTeste, type PedidoDeTeste } from "./cameraEstrategias";
import { medirQuadrosDoVideo } from "./cameraMedicaoDeFps";
import { medirQuadrosDaTrilha } from "./cameraTrilha";
import type { Medida, QuadrosMedidos } from "./cameraQuadros";
import { capacidadeDeFps, configuracaoDe, type ConfiguracaoLida } from "./cameraConfiguracao";
import { luminanciaDoVideo } from "./cameraLuz";
import { esperarPrimeiroQuadro, ligarPrevia, pararFluxo } from "./cameraPrevia";
import { medirArquivoGravado, medirComGravacao, type Gravacao } from "./cameraGravacao";

export type { ConfiguracaoLida } from "./cameraConfiguracao";
export type ResultadoDoTeste = {
  pedido: PedidoDeTeste;
  nome: string;
  ok: boolean;
  /** `Nome: mensagem` do erro (permissão, restrição não atendida, câmera ocupada), curto para o relatório. */
  erro?: string;
  abrirMs: number | null;
  /** O que o `getSettings()` diz (o CONFIGURADO, não o entregue). */
  configurado: ConfiguracaoLida | null;
  /** O `getCapabilities().frameRate.max`, quando o aparelho diz. */
  capacidadeFpsMax: number | null;
  /** Os quadros que o <video> apresentou. */
  video: QuadrosMedidos | null;
  /** Os quadros que a faixa produziu (`MediaStreamTrackProcessor`; nulo sem ele). */
  trilha: QuadrosMedidos | null;
  /** Os quadros do vídeo GRAVADO, reproduzido depois (nulo sem gravação). */
  arquivo: QuadrosMedidos | null;
  luminancia: number | null;
  gravacao: { tipo: string; bytes: number } | null;
};

/** `signal` cancela o pedido: a medição termina com o que já tem, a câmera é solta e `executarTeste` rejeita com o motivo do cancelamento. */
export type OpcoesDoTeste = { pedido: PedidoDeTeste; video: HTMLVideoElement; duracaoMs: number; signal?: AbortSignal };
type ParcialDoTeste = Omit<ResultadoDoTeste, "pedido" | "nome" | "ok" | "erro">;
type FluxoAberto = OpcoesDoTeste & { fluxo: MediaStream; inicio: number };
type FluxoMedido = { fluxo: MediaStream; video: HTMLVideoElement; duracaoMs: number; limiarMs: number; signal?: AbortSignal };
type Encerramento = { video: HTMLVideoElement; fluxo: MediaStream };

/** O limiar de quadro lento: o dobro do intervalo esperado para a taxa (33 ms a 60 fps, 67 ms a 30). */
const limiarDe = (fps: number): number => Math.round(2000 / fps);

/** `{tipo, bytes}` da gravação, sem o blob, para o relatório. */
const resumirGravacao = (g: Gravacao | null): { tipo: string; bytes: number } | null => (g ? { tipo: g.tipo, bytes: g.bytes } : null);

const resultadoVazio = (pedido: PedidoDeTeste): ResultadoDoTeste => ({
  pedido,
  nome: nomeDoTeste(pedido),
  ok: false,
  abrirMs: null,
  configurado: null,
  capacidadeFpsMax: null,
  video: null,
  trilha: null,
  arquivo: null,
  luminancia: null,
  gravacao: null,
});

function resultadoDeTeste(pedido: PedidoDeTeste, parcial: ParcialDoTeste): ResultadoDoTeste {
  return { ...resultadoVazio(pedido), ok: true, ...parcial };
}

function resultadoDeErro(pedido: PedidoDeTeste, e: unknown): ResultadoDoTeste {
  return { ...resultadoVazio(pedido), erro: mensagemDeErro(e) };
}

/** `Nome: mensagem` do erro, curto; nunca lança. */
function mensagemDeErro(e: unknown): string {
  if (!e || typeof e !== "object") return String(e).slice(0, 300);
  const { name, message } = e as { name?: unknown; message?: unknown };
  const nome = typeof name === "string" ? name : "erro";
  return `${nome}: ${typeof message === "string" ? message : ""}`.slice(0, 300);
}

/** Solta a câmera e desliga o <video> mesmo se a medição falhar. */
function encerrar({ video, fluxo }: Encerramento): void {
  pararFluxo(fluxo);
  video.srcObject = null;
}

/** Roda a medição com o fluxo aberto e sempre o fecha no fim (inclusive quando ela rejeita). */
async function medirPedido(o: OpcoesDoTeste): Promise<ParcialDoTeste> {
  const inicio = performance.now();
  const fluxo = await navigator.mediaDevices.getUserMedia(restricoesDoTeste(o.pedido));
  return medirFluxoAberto({ ...o, fluxo, inicio }).finally(() => encerrar({ video: o.video, fluxo }));
}

/** Com o fluxo já aberto: liga a prévia, mede o <video> e a faixa, grava e fecha a conta do pedido. */
async function medirFluxoAberto({ pedido, video, duracaoMs, fluxo, inicio, signal }: FluxoAberto): Promise<ParcialDoTeste> {
  signal?.throwIfAborted();
  await ligarPrevia(video, fluxo);
  await esperarPrimeiroQuadro(video, signal);
  signal?.throwIfAborted();
  const abrirMs = Math.round(performance.now() - inicio);
  const limiarMs = limiarDe(pedido.fps);
  const luminancia = luminanciaDoVideo({ video });
  const { medida, gravacao } = await medirComGravacao({ pedido, fluxo }, () => medirFluxo({ fluxo, video, duracaoMs, limiarMs, signal }));
  signal?.throwIfAborted();
  const arquivo = gravacao ? await medirArquivoGravado({ video, blob: gravacao.blob, limiarMs, signal }) : null;
  signal?.throwIfAborted();
  return { abrirMs, configurado: configuracaoDe(fluxo), capacidadeFpsMax: capacidadeDeFps(fluxo), luminancia, ...medida, arquivo, gravacao: resumirGravacao(gravacao) };
}

/** Mede o <video> e a faixa ao mesmo tempo, na mesma janela. */
async function medirFluxo({ fluxo, video, duracaoMs, limiarMs, signal }: FluxoMedido): Promise<Medida> {
  const [porVideo, porTrilha] = await Promise.all([medirQuadrosDoVideo({ video, ms: duracaoMs, limiarMs, signal }), medirQuadrosDaTrilha({ fluxo, ms: duracaoMs, limiarMs, signal })]);
  return { video: porVideo, trilha: porTrilha };
}

/** Executa um pedido do roteiro e devolve o resultado (com `erro` em vez de lançar; só o cancelamento por `signal` rejeita, depois de soltar a câmera). */
export async function executarTeste(o: OpcoesDoTeste): Promise<ResultadoDoTeste> {
  try {
    return resultadoDeTeste(o.pedido, await medirPedido(o));
  } catch (e) {
    o.signal?.throwIfAborted();
    return resultadoDeErro(o.pedido, e);
  }
}
