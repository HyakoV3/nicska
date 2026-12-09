// As preferências do vídeo: como registrar a tentativa, a qualidade, a retenção, a última limpeza de vídeos soltos, o overlay e os avisos de uma vez só do
// vídeo. preferencias.ts reexporta tudo.
import { ehNumero, guardar, lerObjeto, limitar, marcaDeUmaVez } from "./preferenciasArmazenamento";
import { normalizarQualidade, qualidadePadrao, type Qualidade } from "./video/formato";
import { ESPACO_DE_VIDEO, PRAZOS_DE_VIDEO, limitesDeVideoPadrao, type LimitesDeVideo } from "./video/politica";

/** Como registrar a tentativa: só o áudio (padrão, celular no bolso) ou áudio + vídeo (alguém filma ou tripé). Lembra a última escolha; a câmera é a traseira por padrão. */
export type Registro = { modo: "audio" | "video"; camera: "traseira" | "frontal" };

const CHAVE_REGISTRO = "prefs.registro";

export const registroPadrao = (): Registro => ({ modo: "audio", camera: "traseira" });

export function lerRegistro(): Registro {
  const p = registroPadrao();
  const o = lerObjeto(CHAVE_REGISTRO);
  if (o?.modo === "video") p.modo = "video";
  if (o?.camera === "frontal") p.camera = "frontal";
  return p;
}

export function salvarRegistro(r: Registro) {
  guardar(CHAVE_REGISTRO, r);
}

/** O aviso de privacidade do vídeo (rostos no estande, fica só no aparelho) aparece uma única vez. */
export const { ler: lerAvisoVideoVisto, salvar: salvarAvisoVideoVisto } = marcaDeUmaVez("prefs.avisoVideoVisto", "visto");

/** A qualidade do vídeo (resolução e quadros por segundo), em Ajustes → Vídeo. Padrão 720p30 (4K só a 30 fps); qualquer outra coisa guardada vale o padrão. */
const CHAVE_QUALIDADE = "prefs.videoQualidade";

export function lerQualidade(): Qualidade {
  const q = qualidadePadrao();
  const o = lerObjeto(CHAVE_QUALIDADE);
  if (o?.altura === 1080 || o?.altura === 2160) q.altura = o.altura;
  if (o?.fps === 60) q.fps = 60;
  return normalizarQualidade(q);
}

export function salvarQualidade(q: Qualidade) {
  guardar(CHAVE_QUALIDADE, q);
}

/** A retenção dos vídeos (Ajustes → Retenção): espaço reservado e prazo. O espaço é limitado ao que o controle oferece; o prazo, a 7, 30 ou 90 dias, ou nenhum. */
const CHAVE_RETENCAO = "prefs.videoRetencao";

export function lerRetencao(): LimitesDeVideo {
  const r = limitesDeVideoPadrao();
  const o = lerObjeto(CHAVE_RETENCAO);
  if (ehNumero(o?.bytes)) r.bytes = limitar(o.bytes, ESPACO_DE_VIDEO.min, ESPACO_DE_VIDEO.max);
  if (o && "dias" in o && (PRAZOS_DE_VIDEO as readonly unknown[]).includes(o.dias)) r.dias = o.dias as number | null;
  return r;
}

export function salvarRetencao(r: LimitesDeVideo) {
  guardar(CHAVE_RETENCAO, r);
}

/** O que a última limpeza de vídeos soltos apagou (só gravada quando apagou algo): itens, bytes e quando. */
const CHAVE_ORFAOS = "prefs.videoOrfaos";
export type LimpezaDeOrfaos = { n: number; bytes: number; quando: number };

export function lerLimpezaDeOrfaos(): LimpezaDeOrfaos | null {
  const o = lerObjeto(CHAVE_ORFAOS);
  return o && ehNumero(o.n) && ehNumero(o.bytes) && ehNumero(o.quando) ? { n: o.n, bytes: o.bytes, quando: o.quando } : null;
}

export function salvarLimpezaDeOrfaos(r: LimpezaDeOrfaos) {
  guardar(CHAVE_ORFAOS, r);
}

/**
 * O overlay do vídeo (Ajustes → Overlay do vídeo e o botão no próprio player): `ligado` é o geral; as outras chaves ligam cada parte. Tudo ligado por padrão.
 * Avatar e nome desligados = dá para mostrar o vídeo sem identificar a pessoa. A posição dos blocos é fixa nesta fatia (avatar embaixo à esquerda, tempo
 * embaixo à direita, cabeçalho no alto); a posição ajustável fica para depois (docs/archive/ideia-gravar-video.md, achado 26 da revisão).
 */
export type PrefsOverlay = { ligado: boolean; avatar: boolean; nome: boolean; cabecalho: boolean; splits: boolean; marca: boolean };

const CHAVE_OVERLAY = "prefs.videoOverlay";
export const PARTES_DO_OVERLAY = ["avatar", "nome", "cabecalho", "splits", "marca"] as const;

export const overlayPadrao = (): PrefsOverlay => ({ ligado: true, avatar: true, nome: true, cabecalho: true, splits: true, marca: true });

export function lerOverlay(): PrefsOverlay {
  const p = overlayPadrao();
  const o = lerObjeto(CHAVE_OVERLAY) ?? {};
  for (const k of ["ligado", ...PARTES_DO_OVERLAY] as const) if (typeof o[k] === "boolean") p[k] = o[k];
  return p;
}

export function salvarOverlay(p: PrefsOverlay) {
  guardar(CHAVE_OVERLAY, p);
}

/** O aviso do enquadramento (distância, tela acesa, privacidade) aparece numa janela uma única vez; depois a tela de enquadrar mostra só Começar e Sair. */
export const { ler: lerAvisoEnquadrarVisto, salvar: salvarAvisoEnquadrarVisto } = marcaDeUmaVez("prefs.avisoEnquadrarVisto", "visto");
