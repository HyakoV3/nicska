// Os textos do Histórico montados a partir dos dados (sem estado): o aviso de uma importação e a marca do vídeo de uma tentativa.
import { i18n } from "./i18n/index.svelte";
import type { confirmarImportacao, Previa } from "./importacao";
import type { MetaDoVideo } from "./armazenamento/videos";

/** O aviso de sucesso de uma importação confirmada (com "de <nome>" quando veio compartilhada por outra pessoa). */
export function avisoDaImportacao(previa: Previa, n: Awaited<ReturnType<typeof confirmarImportacao>>): string {
  const de = previa.doc.origem === "compartilhado" && n.atiradores.length ? ` ${i18n.t("historico.importado_de", { nome: previa.doc.atirador.nome })}` : "";
  return i18n.t("historico.importado", { p: n.percursos.length, t: n.tentativas.length, j: n.jaExistiam }) + de;
}

/** As marcas do vídeo de uma tentativa na lista: "com vídeo", fixado e incompleto, separadas por " · ". */
export const marcasDoVideo = (m: MetaDoVideo): string =>
  [i18n.t("revisao_video.tem_video"), m.fixado ? i18n.t("revisao_video.fixado_curto") : "", m.parcial ? i18n.t("revisao_video.incompleto") : ""].filter(Boolean).join(" · ");
