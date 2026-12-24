// O backup completo, importar: o JSON entra como num backup comum (só o que ainda não existe) e depois o áudio e o vídeo entram nas tentativas daqui que ainda não os têm.
// Cada entrada é conferida pelo CRC-32 do .zip e o áudio também pelo `audio_sha256` da tentativa; o que não confere conta como falha e não entra.
import { armazenamento } from "./armazenamento";
import { NOME_DA_MIDIA, NOME_DO_JSON, type Progresso } from "./backupCompleto";
import { importarTexto } from "./dados";
import type { Novidades } from "./documento";
import { lerArquivo } from "./lerArquivo";
import { FORMATO_MIDIA, lerMidia, type AudioNoZip, type Midia, type VideoNoZip } from "./midiaDoBackup";
import { sha256Hex } from "./registro";
import { ErroDeZip, conferirCrc, dadosDe, listarZip, type EntradaDoZip } from "./zip";

const PEDACO_DO_VIDEO = 4 * 1024 * 1024;

const invalido = (): never => {
  throw new ErroDeZip("invalido");
};

type Zip = { arquivo: Blob; entradas: ReadonlyMap<string, EntradaDoZip> };
type Contagem = { audios: number; videos: number; falhas: number };
export type ResumoDaImportacao = Contagem & { novas: Novidades };

/** Os dados da entrada `nome`, já com o CRC conferido. Joga `ErroDeZip("invalido")` se ela não está no .zip. */
async function dadosConferidos(zip: Zip, nome: string): Promise<Blob> {
  const entrada = zip.entradas.get(nome);
  if (!entrada) return invalido();
  const dados = await dadosDe(zip.arquivo, entrada);
  await conferirCrc(dados, entrada);
  return dados;
}

type Item<T> = { zip: Zip; id: string; info: T };

/** Restaura o áudio da tentativa `id` se ela está aqui e ainda não tem áudio. Devolve se restaurou; joga se o arquivo está corrompido (CRC ou `audio_sha256`). */
async function restaurarAudio({ zip, id, info }: Item<AudioNoZip>): Promise<boolean> {
  const atual = await armazenamento.tentativaPorId(id);
  if (!atual || atual.audio) return false;
  const blob = await dadosConferidos(zip, info.arquivo);
  if (atual.audio_sha256 && (await sha256Hex(blob)) !== atual.audio_sha256) throw new Error("audio_sha256");
  return armazenamento.restaurarAudio(id, { blob, tipo: info.tipo, segundos: info.segundos });
}

/** Grava os pedaços do vídeo e a meta dele (fim, zero no áudio, fixado), na ordem que o app grava ao vivo. */
async function gravarVideo(dados: Blob, { id, info }: { id: string; info: VideoNoZip }): Promise<void> {
  await armazenamento.iniciarVideo(id, { tipo: info.tipo, inicioDoVideoMs: info.inicioDoVideoMs });
  for (let n = 0, inicio = 0; inicio < dados.size; n++, inicio += PEDACO_DO_VIDEO) await armazenamento.gravarPedaco({ id, n, dados: dados.slice(inicio, inicio + PEDACO_DO_VIDEO, info.tipo) });
  await armazenamento.finalizarVideo(id, info.parcial);
  if (info.zeroNoAudioMs !== undefined) await armazenamento.definirZeroDoVideo(id, info.zeroNoAudioMs);
  if (info.fixado) await armazenamento.fixarVideo(id, true);
}

/** Grava o vídeo; se falhar no meio (sem espaço), apaga o que gravou e joga. */
async function gravarOuDesfazer(dados: Blob, v: { id: string; info: VideoNoZip }): Promise<void> {
  await gravarVideo(dados, v).catch(async (e: unknown) => {
    await armazenamento.apagarVideo(v.id);
    throw e;
  });
}

/** Restaura o vídeo da tentativa `id` se ela está aqui e ainda não tem um vídeo inteiro. */
async function restaurarVideo({ zip, id, info }: Item<VideoNoZip>): Promise<boolean> {
  if (!(await armazenamento.tentativaPorId(id)) || (await armazenamento.metaDoVideo(id))?.finalizado) return false;
  await gravarOuDesfazer(await dadosConferidos(zip, info.arquivo), { id, info });
  return true;
}

type Tarefa = { tipo: "audios" | "videos"; fazer: () => Promise<boolean> };

const tarefasDe = (zip: Zip, midia: Midia): Tarefa[] => [
  ...Object.entries(midia.audios).map(([id, info]): Tarefa => ({ tipo: "audios", fazer: () => restaurarAudio({ zip, id, info }) })),
  ...Object.entries(midia.videos).map(([id, info]): Tarefa => ({ tipo: "videos", fazer: () => restaurarVideo({ zip, id, info }) })),
];

/** Restaura o áudio e o vídeo, um por vez. Um que falha não derruba os outros: conta como falha. */
async function restaurarMidia(zip: Zip, { midia, aoProgresso }: { midia: Midia; aoProgresso?: Progresso }): Promise<Contagem> {
  const tarefas = tarefasDe(zip, midia);
  const contagem: Contagem = { audios: 0, videos: 0, falhas: 0 };
  for (const [i, tarefa] of tarefas.entries()) {
    aoProgresso?.(i, tarefas.length);
    await tarefa.fazer().then(
      (restaurou) => void (restaurou && contagem[tarefa.tipo]++),
      () => void contagem.falhas++,
    );
  }
  aoProgresso?.(tarefas.length, tarefas.length);
  return contagem;
}

const SEM_MIDIA: Midia = { formato: FORMATO_MIDIA, audios: {}, videos: {} };

/** O `midia.json` do .zip, ou um vazio se ele não tem (um .zip só com o JSON também é aceito). */
async function midiaDoZip(zip: Zip): Promise<Midia> {
  if (!zip.entradas.has(NOME_DA_MIDIA)) return SEM_MIDIA;
  return lerMidia(await lerArquivo(await dadosConferidos(zip, NOME_DA_MIDIA)));
}

/**
 * Importa um backup completo (.zip): o JSON entra como num backup comum (só o que ainda não existe) e depois o áudio e o vídeo entram nas tentativas daqui que ainda não os têm.
 * Joga `ErroDeZip` se o arquivo não é um .zip do app ou está corrompido, e `ErroDeDocumento` se o JSON de dentro não presta.
 */
export async function importarBackupCompleto(arquivo: Blob, opcoes: { meuId: string; aoProgresso?: Progresso }): Promise<ResumoDaImportacao> {
  const zip: Zip = { arquivo, entradas: new Map((await listarZip(arquivo)).map((e) => [e.nome, e])) };
  const { novas } = await importarTexto(await lerArquivo(await dadosConferidos(zip, NOME_DO_JSON)), opcoes.meuId);
  const midia = await midiaDoZip(zip);
  return { novas, ...(await restaurarMidia(zip, { midia, aoProgresso: opcoes.aoProgresso })) };
}
