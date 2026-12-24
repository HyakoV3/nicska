// O `midia.json` do backup completo: liga cada arquivo de áudio/vídeo do .zip à tentativa dele e leva o que não está na tentativa. Escrever é montar a partir do que
// o app tem; ler confere tudo (o arquivo vem de fora): formato, tipos, tamanhos dos textos e a quantidade.
import { LIMITES } from "./documento";
import { ErroDeZip } from "./erroDeZip";
import type { MetaDoVideo } from "./armazenamento/videos";

export const FORMATO_MIDIA = "nicska-midia/1";
const MAX_TEXTO = 200;

export type AudioNoZip = { arquivo: string; tipo: string; segundos: number };
export type VideoNoZip = { arquivo: string; tipo: string; parcial: boolean; fixado: boolean; inicioDoVideoMs?: number; zeroNoAudioMs?: number };
export type Midia = { formato: typeof FORMATO_MIDIA; audios: Record<string, AudioNoZip>; videos: Record<string, VideoNoZip> };
export type ItemDeAudio = { id: string; blob: Blob; tipo: string; segundos: number };
export type ItemDeVideo = { id: string; blob: Blob; meta: MetaDoVideo };

/** O nome do arquivo no .zip: "audios/1.webm" (o n-ésimo, com a extensão do tipo: "audio/webm;codecs=opus" → "webm"; o que não der para ler vira "bin": quem manda é o tipo do `midia.json`). */
const arquivoNoZip = (pasta: "audios" | "videos", n: number, tipo: string): string =>
  `${pasta}/${n + 1}.${tipo.split("/")[1]?.split(";")[0]?.replace(/[^a-z0-9]/gi, "").toLowerCase() || "bin"}`;

/** O `midia.json`: cada arquivo do .zip ligado à tentativa dele. */
export function montarMidia(audios: readonly ItemDeAudio[], videos: readonly ItemDeVideo[]): Midia {
  const deAudio = (a: ItemDeAudio, n: number): [string, AudioNoZip] => [a.id, { arquivo: arquivoNoZip("audios", n, a.tipo), tipo: a.tipo, segundos: a.segundos }];
  const deVideo = ({ id, meta }: ItemDeVideo, n: number): [string, VideoNoZip] => [
    id,
    { arquivo: arquivoNoZip("videos", n, meta.tipo), tipo: meta.tipo, parcial: meta.parcial, fixado: meta.fixado, inicioDoVideoMs: meta.inicioDoVideoMs, zeroNoAudioMs: meta.zeroNoAudioMs },
  ];
  return { formato: FORMATO_MIDIA, audios: Object.fromEntries(audios.map(deAudio)), videos: Object.fromEntries(videos.map(deVideo)) };
}

const invalido = (): never => {
  throw new ErroDeZip("invalido");
};
const objeto = (x: unknown): Record<string, unknown> => (typeof x === "object" && x !== null && !Array.isArray(x) ? (x as Record<string, unknown>) : invalido());
const texto = (x: unknown): string => (typeof x === "string" && x.length > 0 && x.length <= MAX_TEXTO ? x : invalido());
const numero = (x: unknown): number => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : invalido());
const booleano = (x: unknown): boolean => (typeof x === "boolean" ? x : invalido());
const numeroOpcional = (x: unknown): number | undefined => (x === undefined ? undefined : numero(x));
const mapear = <T>(x: unknown, de: (v: unknown) => T): Record<string, T> => {
  const o = objeto(x);
  if (Object.keys(o).length > LIMITES.tentativas) invalido();
  return Object.fromEntries(Object.entries(o).map(([id, v]) => [id, de(v)]));
};

const audioDoManifesto = (x: unknown): AudioNoZip => {
  const o = objeto(x);
  return { arquivo: texto(o.arquivo), tipo: texto(o.tipo), segundos: numero(o.segundos) };
};

const videoDoManifesto = (x: unknown): VideoNoZip => {
  const o = objeto(x);
  return { arquivo: texto(o.arquivo), tipo: texto(o.tipo), parcial: booleano(o.parcial), fixado: booleano(o.fixado), inicioDoVideoMs: numeroOpcional(o.inicioDoVideoMs), zeroNoAudioMs: numeroOpcional(o.zeroNoAudioMs) };
};

/** Lê e confere o `midia.json`. Joga `ErroDeZip("invalido")` se não é o que o app escreve. */
export function lerMidia(conteudo: string): Midia {
  const o = objeto(JSON.parse(conteudo) as unknown);
  if (o.formato !== FORMATO_MIDIA) invalido();
  return { formato: FORMATO_MIDIA, audios: mapear(o.audios, audioDoManifesto), videos: mapear(o.videos, videoDoManifesto) };
}

