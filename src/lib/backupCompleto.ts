// O backup completo, exportar: o JSON de sempre (`nicska-backup/1`, em `nicska-backup.json`) mais o áudio e, se a pessoa quiser, o vídeo de cada tentativa, num .zip sem
// compressão (zip.ts). O `midia.json` (midiaDoBackup.ts) liga cada arquivo à tentativa. Os nomes dos arquivos no .zip são números, nunca o id da tentativa (um JSON
// adulterado poderia trazer `..` ou `/` num id). Quem abre o .zip em outro programa acha o `nicska-backup.json`; um app mais antigo só precisa dele.
// Importar (restauracaoDoBackup.ts) nunca apaga: só entra o que ainda não existe.
import { armazenamento } from "./armazenamento";
import { entregarArquivo, hoje, versaoDoApp } from "./dados";
import { montarBackup, type Atirador, type TentativaGuardada } from "./documento";
import { montarMidia, type ItemDeAudio, type ItemDeVideo, type Midia } from "./midiaDoBackup";
import type { MetaDoVideo } from "./armazenamento/videos";
import { salvarAtirador } from "./registro";
import { montarZip, type EntradaParaZip } from "./zip";

export const NOME_DO_JSON = "nicska-backup.json";
export const NOME_DA_MIDIA = "midia.json";

export type Progresso = (feitos: number, total: number) => void;
export type ResumoDaExportacao = { percursos: number; tentativas: number; audios: number; videos: number };

const emBytes = (texto: string): Uint8Array => new TextEncoder().encode(texto);

/** O áudio de uma tentativa, ou nulo se ela não tem (ou não está mais aqui). */
async function audioDe(t: TentativaGuardada): Promise<ItemDeAudio | null> {
  const blob = t.audio ? await armazenamento.audio(t.id) : null;
  return blob && t.audio ? { id: t.id, blob, tipo: t.audio.tipo, segundos: t.audio.segundos } : null;
}

/** O áudio de cada tentativa que tem (um por vez: cada um vem do IndexedDB inteiro para a memória). */
async function lerAudios(tentativas: readonly TentativaGuardada[]): Promise<ItemDeAudio[]> {
  const itens: (ItemDeAudio | null)[] = [];
  for (const t of tentativas) itens.push(await audioDe(t));
  return itens.filter((i): i is ItemDeAudio => i !== null);
}

/** O vídeo de uma tentativa salva (como `Blob` de pedaços: não vai inteiro para a memória), ou nulo se não tem. */
async function videoDe(meta: MetaDoVideo & { id: string }): Promise<ItemDeVideo | null> {
  const blob = meta.pedacos > 0 ? await armazenamento.video(meta.id) : null;
  return blob ? { id: meta.id, blob, meta } : null;
}

/** O vídeo de cada tentativa salva que tem. Vídeo solto, de tentativa que não foi salva, fica de fora. */
async function lerVideos(ids: ReadonlySet<string>): Promise<ItemDeVideo[]> {
  const itens: (ItemDeVideo | null)[] = [];
  for (const meta of (await armazenamento.metasDosVideos()).filter((m) => ids.has(m.id))) itens.push(await videoDe(meta));
  return itens.filter((i): i is ItemDeVideo => i !== null);
}

/** As entradas de mídia do .zip, na mesma ordem do `midia.json` (o nome vem dele). */
function entradasDeMidia(midia: Midia, itens: { audios: readonly ItemDeAudio[]; videos: readonly ItemDeVideo[] }): EntradaParaZip[] {
  return [...itens.audios.map((a) => ({ nome: midia.audios[a.id]!.arquivo, dados: a.blob })), ...itens.videos.map((v) => ({ nome: midia.videos[v.id]!.arquivo, dados: v.blob }))];
}

/**
 * Monta o backup completo e o entrega pela folha de compartilhamento. `videos`: levar também os vídeos (o arquivo fica bem maior). Joga `ErroDeZip` se passar de 4 GiB
 * (o .zip não tem ZIP64) ou de 65 534 arquivos: a mensagem manda exportar sem os vídeos.
 */
export async function exportarBackupCompleto(atirador: Atirador, opcoes: { videos: boolean; aoProgresso?: Progresso }): Promise<ResumoDaExportacao> {
  salvarAtirador(atirador);
  const { percursos, tentativas, atiradores } = await armazenamento.tudo();
  const audios = await lerAudios(tentativas);
  const videos = opcoes.videos ? await lerVideos(new Set(tentativas.map((t) => t.id))) : [];
  const midia = montarMidia(audios, videos);
  const json = JSON.stringify(montarBackup(versaoDoApp(), { atirador, percursos, tentativas, outros: atiradores }));
  const entradas = [{ nome: NOME_DO_JSON, dados: emBytes(json) }, { nome: NOME_DA_MIDIA, dados: emBytes(JSON.stringify(midia)) }, ...entradasDeMidia(midia, { audios, videos })];
  await entregarArquivo(await montarZip(entradas, { aoProgresso: opcoes.aoProgresso }), `nicska-backup-completo-${hoje()}.zip`);
  return { percursos: percursos.length, tentativas: tentativas.length, audios: audios.length, videos: videos.length };
}
