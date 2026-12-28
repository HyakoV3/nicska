<script lang="ts">
  import LinhaComInfo from "./LinhaComInfo.svelte";
  import Aviso from "./Aviso.svelte";
  import { exportarBackupCompleto } from "./backupCompleto";
  import { exportarBackup, importarTexto, mensagemDeErro } from "./dados";
  import { lerArquivo } from "./lerArquivo";
  import { importarBackupCompleto } from "./restauracaoDoBackup";
  import { i18n } from "./i18n/index.svelte";
  import { lerAtirador } from "./registro";
  import { parecidoComZip } from "./zip";

  // Dados do aparelho (Ajustes → Dados): exportar tudo e importar um arquivo do Nicska. Importar nunca apaga nada: só entra o que ainda não existe.
  const t = (c: Parameters<typeof i18n.t>[0], p?: Record<string, string | number>) => i18n.t(c, p);
  let aviso = $state<{ tipo: "sucesso" | "erro"; texto: string } | null>(null);
  let comVideos = $state(false);
  let andamento = $state<string | null>(null);

  /** Roda a ação e mostra o aviso de sucesso (texto devolvido) ou de erro. */
  async function comAviso(acao: () => Promise<string>) {
    aviso = null;
    aviso = await acao().then(
      (texto) => ({ tipo: "sucesso" as const, texto }),
      (e) => ({ tipo: "erro" as const, texto: mensagemDeErro(e, t) }),
    );
    andamento = null;
  }

  const mostrar = (chave: "dados.montando" | "dados.restaurando") => (n: number, total: number) => (andamento = t(chave, { n, total }));

  const exportarCompleto = () =>
    comAviso(async () => {
      const r = await exportarBackupCompleto(lerAtirador(i18n.t("atirador.padrao")), { videos: comVideos, aoProgresso: mostrar("dados.montando") });
      return t("dados.exportado_completo", { p: r.percursos, t: r.tentativas, a: r.audios, v: r.videos });
    });

  async function importarZip(arquivo: File) {
    const r = await importarBackupCompleto(arquivo, { meuId: lerAtirador().id, aoProgresso: mostrar("dados.restaurando") });
    const base = t("dados.importado_completo", { p: r.novas.percursos.length, t: r.novas.tentativas.length, j: r.novas.jaExistiam, a: r.audios, v: r.videos });
    return r.falhas > 0 ? `${base} ${t("dados.importado_falhas", { f: r.falhas })}` : base;
  }

  const exportar = () =>
    comAviso(async () => {
      const r = await exportarBackup(lerAtirador(i18n.t("atirador.padrao")));
      return t("historico.exportado", { p: r.percursos, t: r.tentativas }) + (r.grandeDemais ? ` ${t("historico.exportado_grande")}` : "");
    });

  async function importarArquivo(arquivo: File) {
    const { novas } = await importarTexto(await lerArquivo(arquivo), lerAtirador().id);
    return t("historico.importado", { p: novas.percursos.length, t: novas.tentativas.length, j: novas.jaExistiam });
  }

  function importar(e: Event) {
    const entrada = e.currentTarget as HTMLInputElement;
    const arquivo = entrada.files?.[0];
    entrada.value = "";
    if (!arquivo) return;
    return comAviso(async () => ((await parecidoComZip(arquivo)) ? importarZip(arquivo) : importarArquivo(arquivo)));
  }
</script>

<div class="dados">
  <LinhaComInfo curto={t("historico.backup_ajuda_curto")} completo={t("historico.backup_ajuda")} id="ajuda-historico-backup-ajuda" />
  <div class="acoes-linha">
    <button class="botao" onclick={exportar}>{t("historico.exportar")}</button>
    <label class="botao arquivo">{t("historico.importar")}<input type="file" accept="application/json,.json,application/zip,.zip" onchange={importar} /></label>
  </div>
  <div class="acoes-linha">
    <button class="botao" disabled={andamento !== null} onclick={exportarCompleto}>{t("dados.exportar_completo")}</button>
  </div>
  <label class="videos"><input type="checkbox" bind:checked={comVideos} />{t("dados.incluir_videos")}</label>
  {#if andamento}<p class="meta" role="status">{andamento}</p>{/if}
  {#if aviso}<Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>{/if}
</div>

<style>
  .dados { display: grid; gap: 0.6rem; }
  .videos { display: flex; align-items: center; gap: 0.5rem; }
  .acoes-linha { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .acoes-linha .botao { flex: 1; }
  .arquivo { position: relative; display: flex; align-items: center; justify-content: center; cursor: pointer; }
  .arquivo input { position: absolute; inset: 0; opacity: 0; cursor: pointer; width: 100%; height: 100%; }
</style>
