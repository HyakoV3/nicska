// As ações de uma tentativa salva na lista do Histórico: o hit factor, a fonte do overlay do vídeo, o áudio para enviar e o nome do percurso de destino.
import { armazenamento } from "./armazenamento";
import type { MetaDoVideo } from "./armazenamento/videos";
import type { Atirador, Percurso, Sessao, TentativaGuardada } from "./documento";
import { hitFactor, pontuar } from "./tentativa";
import { fonteDaTentativaSalva } from "./video/dadosDoOverlay";
import { metasDosVideos } from "./video/reproducao";

/** O hit factor da tentativa (nulo sem pontos guardados). */
export const hitFactorDaTentativa = (x: TentativaGuardada) => (x.pontos ? hitFactor(pontuar(x.pontos), x.disparos_ms.at(-1) ?? null) : null);

/** O vídeo com os tempos (V3) de uma tentativa salva: os disparos e os pontos guardados; o zero é o da meta do vídeo. */
export const overlayDaTentativa = (x: TentativaGuardada, { percurso, atirador }: { percurso: Percurso; atirador: Atirador }) => () => ({ fonte: fonteDaTentativaSalva(x, { percurso, atirador }) });

/** O áudio guardado da tentativa, para o envio (lido do banco só ao tocar em enviar). */
export const audioDaTentativa = (x: TentativaGuardada) => (x.audio ? { tipo: x.audio.tipo, obter: () => armazenamento.audio(x.id) } : null);

/** As metas dos vídeos das tentativas de todas as sessões (vazio se a leitura falha). */
export const metasDasTentativas = (sessoes: Sessao[]): Promise<Record<string, MetaDoVideo>> =>
  metasDosVideos(armazenamento, sessoes.flatMap((s) => s.tentativas.map((x) => x.id))).catch(() => ({}));

/** O nome do percurso com este id ("" se não existe ou se a leitura falha). */
export const nomeDoPercursoPorId = async (id: string): Promise<string> =>
  (await armazenamento.percursos().catch(() => [])).find((p) => p.id === id)?.nome ?? "";
