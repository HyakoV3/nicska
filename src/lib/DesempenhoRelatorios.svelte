<script lang="ts">
  import Aviso from "./Aviso.svelte";
  import { entregarArquivo, hoje, mensagemDeErro, versaoDoApp } from "./dados";
  import { data } from "./formatosHistorico";
  import { i18n } from "./i18n/index.svelte";
  import { apagarRelatoriosDeDesempenho, lerRelatoriosDeDesempenho } from "./preferencias";
  import { arquivoDeRelatorios, energiaFracaNoInicio, fpsConfigurado, fpsRealDaFase, linhaDaTabela, motivosDoRelatorio, resumoDaFase, type FaseDeMedicao } from "./video/desempenho";

  // Ajustes → Diagnóstico de desempenho: a lista dos relatórios guardados (data, qualidade, o que estava ligado e, por fase, o p95 e os quadros acima de 50 ms),
  // o botão que entrega TODOS num arquivo .json (a folha de compartilhar do aparelho; no navegador, baixa), o que copia uma linha por relatório no formato da
  // tabela de resultados de docs/medicoes-desempenho.md e o que apaga (com um segundo toque).
  const t = (c: Parameters<typeof i18n.t>[0], p?: Record<string, string | number>) => i18n.t(c, p);
  let relatorios = $state(lerRelatoriosDeDesempenho());
  let aviso = $state<{ tipo: "sucesso" | "erro"; texto: string } | null>(null);
  let apagando = $state(false);

  const FASES = [["standby", "ajustes.desempenho_antes"], ["correndo", "ajustes.desempenho_correndo"]] as const satisfies readonly (readonly [FaseDeMedicao, Parameters<typeof i18n.t>[0]])[];
  const quando = (iso: string) => {
    const ms = Date.parse(iso);
    return Number.isFinite(ms) ? data(ms) : iso;
  };
  const faseTexto = (r: (typeof relatorios)[number], fase: FaseDeMedicao, rotulo: Parameters<typeof i18n.t>[0]) => {
    const f = resumoDaFase(r, fase);
    const fps = fpsRealDaFase(r, fase); // o ENTREGUE pela câmera (o configurado vai na linha própria)
    return fps === null ? t("ajustes.desempenho_fase", { fase: t(rotulo), p95: f.p95Ms.toFixed(1), lentos: f.acima50, n: f.n }) : t("ajustes.desempenho_fase_fps", { fase: t(rotulo), p95: f.p95Ms.toFixed(1), lentos: f.acima50, n: f.n, fps });
  };
  const memoriaTexto = (r: (typeof relatorios)[number]) => {
    const m = r.memoria;
    if (!m || m.livreMinMb === null) return "";
    return t("ajustes.desempenho_memoria", { ram: m.ramFaixaGb ?? "?", livre: m.livreMinMb, queda: m.quedaLivreMb ?? "?" });
  };
  /** A adaptação automática à energia (A2): "adaptada (bateria baixa)"; vazio sem ela (ou num relatório antigo ou corrompido). */
  const adaptadaTexto = (r: (typeof relatorios)[number]) => {
    const motivos = motivosDoRelatorio(r).map((m) => t(`tela_video.motivo_${m}`).toLocaleLowerCase(i18n.idioma));
    return motivos.length ? t("ajustes.desempenho_adaptada", { motivos: motivos.join(", ") }) : "";
  };
  /** O cenário: qualidade, taxa e as chaves que estavam ligadas (o modo leve e a prévia sem imagem vêm dos campos próprios do relatório). */
  const cenario = (r: (typeof relatorios)[number]) =>
    [
      `${r.qualidadePedida.altura}p${r.qualidadePedida.fps}`,
      t("ajustes.lab_taxa_hz", { n: r.laboratorio?.taxaHz ?? 30 }),
      r.modoLeve === true ? t("ajustes.desempenho_leve") : "",
      r.previaSemImagem === true ? t("ajustes.desempenho_previa") : "",
      adaptadaTexto(r),
      r.laboratorio?.overlayAoVivo === false ? t("ajustes.desempenho_sem_overlay") : "",
      r.laboratorio?.gravarVideo === false ? t("ajustes.desempenho_sem_video") : "",
      r.bloqueiosDeToque === false ? t("ajustes.desempenho_sem_bloqueios") : "",
      r.latenciaDaEscuta === "balanced" ? t("ajustes.desempenho_escuta_balanced") : "",
    ]
      .filter(Boolean)
      .join(" · ");
  /** Bateria baixa (15% ou menos, fora da tomada) ou economia ligada no início, derivado de `bateria.inicio` e `energia.inicio`. */
  const energiaFraca = (r: (typeof relatorios)[number]) => (energiaFracaNoInicio(r) ? t("ajustes.desempenho_energia_fraca") : "");
  const marcas = (r: (typeof relatorios)[number]) => [cenario(r), energiaFraca(r)].filter(Boolean).join(" · ");

  /** O texto que não deu para copiar: fica à vista, para selecionar à mão. */
  let naoCopiado = $state<string | null>(null);
  async function copiarResumo() {
    aviso = null;
    apagando = false;
    naoCopiado = null;
    const texto = lerRelatoriosDeDesempenho().map((r) => linhaDaTabela(r, { cenario: cenario(r), observacoes: energiaFraca(r) })).join("\n");
    try {
      await navigator.clipboard.writeText(texto);
      aviso = { tipo: "sucesso", texto: t("ajustes.desempenho_copiado") };
    } catch {
      naoCopiado = texto;
      aviso = { tipo: "erro", texto: t("ajustes.desempenho_copiar_falhou") };
    }
  }

  async function compartilhar() {
    aviso = null;
    apagando = false;
    naoCopiado = null;
    try {
      const texto = JSON.stringify(arquivoDeRelatorios(lerRelatoriosDeDesempenho(), { app: versaoDoApp(), exportadoEm: new Date().toISOString() }), null, 2);
      await entregarArquivo(new Blob([texto], { type: "application/json" }), `nicska-desempenho-${hoje()}.json`);
      aviso = { tipo: "sucesso", texto: t("ajustes.desempenho_compartilhado") };
    } catch (e) {
      aviso = { tipo: "erro", texto: mensagemDeErro(e, t) };
    }
  }
  function apagar() {
    if (!apagando) return void (apagando = true);
    apagarRelatoriosDeDesempenho();
    relatorios = [];
    apagando = false;
    aviso = null;
    naoCopiado = null;
  }
</script>

<p class="meta">{t("ajustes.desempenho_ajuda")}</p>
{#if relatorios.length === 0}
  <p class="meta">{t("ajustes.desempenho_vazio")}</p>
{:else}
  <ul class="lista">
    {#each relatorios as r (r.quando)}
      <li>
        <strong>{quando(r.quando)}</strong> <span class="meta">{marcas(r)}</span>
        {#each FASES as [fase, rotulo] (fase)}<span class="linha">{faseTexto(r, fase, rotulo)}</span>{/each}
        {#if memoriaTexto(r)}<span class="linha">{memoriaTexto(r)}</span>{/if}
        {#if fpsConfigurado(r) !== null}<span class="meta">{t("ajustes.desempenho_configurado", { fps: fpsConfigurado(r) ?? 0 })}</span>{/if}
      </li>
    {/each}
  </ul>
  <div class="botoes">
    <button class="botao" onclick={compartilhar}>{t("ajustes.desempenho_compartilhar")}</button>
    <button class="botao" onclick={copiarResumo}>{t("ajustes.desempenho_copiar")}</button>
    <button class="botao" class:perigo={apagando} onclick={apagar}>{apagando ? t("ajustes.desempenho_apagar_certeza") : t("ajustes.desempenho_apagar")}</button>
  </div>
{/if}
{#if aviso}<Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>{/if}
{#if naoCopiado}<textarea class="resumo" readonly rows="4" aria-label={t("ajustes.desempenho_copiar")} value={naoCopiado}></textarea>{/if}

<style>
  .meta { margin: 0.4rem 0; }
  .lista { list-style: none; margin: 0.4rem 0 0.8rem; padding: 0; display: grid; gap: 0.2rem; }
  .lista li { display: grid; gap: 0.1rem; padding: 0.6rem 0; border-top: 0.0625rem solid var(--borda-controle); }
  .lista li:first-child { border-top: 0; }
  .linha { font-size: 0.9rem; font-variant-numeric: tabular-nums; }
  .botoes { display: grid; gap: 0.5rem; }
  .resumo { width: 100%; box-sizing: border-box; margin-top: 0.5rem; font: 0.8rem/1.3 monospace; }
</style>
