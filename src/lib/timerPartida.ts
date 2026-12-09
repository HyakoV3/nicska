// Os passos de partida de uma tentativa que não dependem do estado do Timer: sortear o atraso, abrir o microfone e a câmera, fazer o aviso do
// Standby e agendar o apito.
import type { PrefsTimer } from "./preferencias";
import type { Agenda } from "./timerAgenda";
import type { FaseDeEscuta } from "./timerFase";
import type { Painel } from "./timerPainel";
import type { PedidoDeVideo } from "./video/gravadorDeVideo";
import { DURACAO_DO_APITO_MS, ESPERA_DO_APITO_MS, type Dependencias, type MotivoDoErroDoTimer, type OpcoesDeVideo } from "./timerTipos";

/** Atraso sorteado entre o mínimo e o máximo (ms, inteiro); fixo se iguais. */
export function sortearAtraso({ minMs, maxMs }: { minMs: number; maxMs: number }, aleatorio: number): number {
  const min = Math.min(minMs, maxMs);
  const max = Math.max(minMs, maxMs);
  return Math.round(min + (max - min) * Math.min(0.999999, Math.max(0, aleatorio)));
}

/** Abre o microfone com os ajustes da tentativa. Devolve o motivo do erro, "obsoleta" se a tentativa já foi cancelada enquanto abria (e então solta o que abriu), ou nulo se abriu. */
export async function abrirEscuta(d: Dependencias, t: { prefs: PrefsTimer; fone: boolean; minha: number; vigente: (minha: number) => boolean }): Promise<MotivoDoErroDoTimer | "obsoleta" | null> {
  let erro: MotivoDoErroDoTimer | null = null;
  try {
    await d.escuta.iniciar({ sensibilidade: t.prefs.sensibilidade, tempoMortoMs: t.prefs.tempoMortoMs, esperarApito: !t.fone });
  } catch (e) {
    erro = d.motivoDoErro(e);
  }
  if (t.vigente(t.minha)) return erro;
  if (erro === null) d.escuta.soltar();
  return "obsoleta";
}

/** A tentativa que abre o microfone e a câmera: `minha` é a geração dela, `vigente` diz se ainda é a atual. */
export type Abertura = { prefs: PrefsTimer; fone: boolean; minha: number; vigente: (minha: number) => boolean; id: string; video: OpcoesDeVideo | null; painel: Painel };

/** Abre o microfone e, com `video`, a câmera. Devolve o motivo do erro do microfone, "obsoleta" se a tentativa foi cancelada no meio, ou nulo. */
export async function abrirMicrofoneECamera(d: Dependencias, t: Abertura): Promise<MotivoDoErroDoTimer | "obsoleta" | null> {
  if (t.video) d.video?.preparar?.(t.id); // a faxina do banco (A6) não passa na frente enquanto o microfone abre
  const erro = await abrirEscuta(d, t);
  if (erro || !t.video) return erro;
  return (await abrirVideo(d, t)) ? null : "obsoleta";
}

/** Abre a câmera e começa o vídeo (o pré-roll é o próprio atraso do Standby, C5). Falso se a tentativa foi cancelada enquanto a câmera abria. */
async function abrirVideo(d: Dependencias, t: Abertura): Promise<boolean> {
  const pedido: PedidoDeVideo = { id: t.id, audio: d.escuta.fluxoDoMicrofone ?? null, ...t.video! };
  const inicioDoAudioMs = d.escuta.inicioDaGravacaoMs ?? undefined;
  if (inicioDoAudioMs !== undefined) pedido.inicioDoAudioMs = inicioDoAudioMs;
  const semVideo = d.video ? await d.video.iniciar(pedido) : "falhou";
  if (!t.vigente(t.minha)) return false;
  if (semVideo) t.painel.mudar({ semVideo });
  return true;
}

/** O que o Timer entrega para agendar o apito: os colaboradores, o instante do apito (ms a partir de agora) e quem começa a escuta estimada. */
export type AgendaDoApito = {
  d: Dependencias; prefs: PrefsTimer; agenda: Agenda; painel: Painel; fase: FaseDeEscuta;
  apitoEmMs: number;
  aoEstimar: (zero: number) => void;
};

/** Agenda a mudança para "apito" (com a vibração de partida) e, se o microfone não ouvir o apito a tempo (ou com fone, que nunca o ouve), o início estimado. */
export function agendarApito(a: AgendaDoApito): void {
  const fone = a.painel.atual.avisoDeFone;
  a.agenda.agendar(a.apitoEmMs, () => tocarOApito(a));
  a.agenda.agendar(a.apitoEmMs + (fone ? DURACAO_DO_APITO_MS : ESPERA_DO_APITO_MS), () => estimarSeNaoOuviu(a));
}

/** O instante do apito: a tela passa a "apito" (se ainda está no atraso) e a vibração de partida toca. */
function tocarOApito(a: AgendaDoApito): void {
  if (a.painel.atual.estado === "atraso") a.painel.mudar({ estado: "apito" });
  a.d.vibrarPartida?.(a.prefs);
}

/** A espera pelo apito no microfone acabou: se ele não foi ouvido, a escuta começa pelo instante estimado. */
function estimarSeNaoOuviu(a: AgendaDoApito): void {
  if (a.fase.podeEstimar(a.painel.atual.estado)) a.aoEstimar(a.fase.estimado!);
}

/** O aviso do Standby (vibração e bipe, se ligados): devolve quanto dura (ms). Se falhar, segue sem ele. */
export async function avisarSemFalha(d: Dependencias, prefs: PrefsTimer): Promise<number> {
  try {
    return Math.max(0, (await d.avisar?.(prefs)) ?? 0);
  } catch (e) {
    console.warn("timer: o aviso do Standby falhou; segue sem ele", e);
    return 0;
  }
}

/** Para a escuta e pega o áudio da tentativa; numa escuta cortada (`incompleta`) uma falha ao parar vira "sem áudio". */
export function pararEscuta(d: Dependencias, incompleta: boolean) {
  const parada = d.escuta.parar();
  return incompleta ? parada.catch(() => null) : parada;
}
