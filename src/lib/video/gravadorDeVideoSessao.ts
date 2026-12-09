// A tentativa de vídeo em curso (V1b): abrir a câmera e a gravação, e encerrá-las (parar ou interromper). A classe `GravadorDeVideo` guarda o estado
// e delega aqui; o banco e a faxina ficam com o `GuardaDoVideo`.
import { cameraDaPrevia, abrirCameraPropria, geracoes } from "./cameraDaGravacao";
import { abrirGravacao, avisoDePedacos, type GravacaoDeVideo } from "./gravacaoDeVideo";
import type { GuardaDoVideo } from "./guardaDoVideo";
import type { FabricasDeVideo, MotivoSemVideo } from "./fabricasDeVideo";
import type { PedidoDeVideo } from "./gravadorDeVideo";

/** A gravação aberta (se houver) e o encerramento ainda pendente (para `parar` esperar o mesmo fim). */
export type SessaoDoVideo = { gravacao: GravacaoDeVideo | null; parada: Promise<void> | null };

export type ContextoDaSessao = {
  sessao: SessaoDoVideo;
  fabricas: FabricasDeVideo;
  geracoes: ReturnType<typeof geracoes>;
  guarda: GuardaDoVideo;
  avisos: ReturnType<typeof avisoDePedacos>;
};

/** Abre a câmera e a gravação para `p` e as deixa em `sessao`. Devolve o motivo de seguir só com áudio, ou nulo se gravando (nunca lança). */
export async function abrirSessao(ctx: ContextoDaSessao, p: PedidoDeVideo): Promise<MotivoSemVideo | null> {
  const vigente = ctx.geracoes.nova();
  const tipo = ctx.fabricas.formato();
  if (!tipo) return "sem_formato";
  const escolhida = cameraDaPrevia(p) ?? (await abrirCameraPropria(ctx.fabricas, { ...p, vigente }));
  if (typeof escolhida === "string") return escolhida;
  const g = abrirGravacao(ctx.fabricas, { id: p.id, audio: p.audio, tipo, ...escolhida });
  if (!g) return "falhou";
  ctx.sessao.gravacao = g;
  // A câmera que cai no meio (outro app a tomou, erro do gravador) para só o vídeo; o áudio e a tentativa seguem (C8).
  const aoCair = () => void (ctx.sessao.gravacao === g && encerrarSessao({ sessao: ctx.sessao, guarda: ctx.guarda, parcial: true }));
  g.comecar({ guarda: ctx.guarda, avisos: ctx.avisos, aoCair, relogio: ctx.fabricas.agora ?? agoraDoNavegador, inicioDoAudioMs: p.inicioDoAudioMs });
  return null;
}

/** Para a gravação de `p.sessao` (se houver): o último pedaço chega antes do fim; só depois dele a câmera é solta e o vídeo finalizado. */
export function encerrarSessao(p: { sessao: SessaoDoVideo; guarda: GuardaDoVideo; parcial: boolean }): Promise<void> {
  const { sessao, guarda, parcial } = p;
  const g = sessao.gravacao;
  if (!g) return sessao.parada ?? guarda.escritas;
  sessao.gravacao = null;
  const parada = g
    .terminar()
    .then(() => guarda.finalizar(g.id, parcial))
    .finally(() => {
      if (sessao.parada === parada) sessao.parada = null;
    });
  sessao.parada = parada;
  return parada;
}

const agoraDoNavegador = () => performance.now();
