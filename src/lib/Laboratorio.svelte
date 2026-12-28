<script lang="ts">
  import LinhaComInfo from "./LinhaComInfo.svelte";
  import Aviso from "./Aviso.svelte";
  import Segmentos from "./Segmentos.svelte";
  import { i18n } from "./i18n/index.svelte";
  import { LATENCIAS_DA_ESCUTA, TAXAS_DO_CRONOMETRO, lerLaboratorio, salvarLaboratorio, type LatenciaDaEscuta, type PrefsLaboratorio, type TaxaDoCronometro } from "./preferencias";

  // Ajustes → Laboratório: chaves SÓ PARA DIAGNÓSTICO da gravação ao vivo na tela cheia (overlay ligado ou não, taxa do cronômetro, medir desempenho, gravar o
  // vídeo ou não), para achar o que trava no aparelho. Valem na próxima gravação; o relatório de cada uma registra os valores usados.
  const t = (c: Parameters<typeof i18n.t>[0], p?: Record<string, string | number>) => i18n.t(c, p);
  let prefs = $state<PrefsLaboratorio>(lerLaboratorio());
  const mudar = <K extends keyof PrefsLaboratorio>(k: K, v: PrefsLaboratorio[K]) => {
    prefs[k] = v;
    salvarLaboratorio($state.snapshot(prefs));
  };
</script>

<LinhaComInfo curto={t("ajustes.laboratorio_aviso_curto")} completo={t("ajustes.laboratorio_aviso")} id="ajuda-lab-aviso" />

<label class="opcao"><input type="checkbox" checked={prefs.adaptarAEnergia} onchange={(e) => mudar("adaptarAEnergia", e.currentTarget.checked)} /> <span>{t("ajustes.lab_adaptar")}</span></label>
<LinhaComInfo curto={t("ajustes.lab_adaptar_ajuda_curto")} completo={t("ajustes.lab_adaptar_ajuda")} id="ajuda-ajustes-lab-adaptar-ajuda" />

<label class="opcao"><input type="checkbox" checked={prefs.overlayAoVivo} onchange={(e) => mudar("overlayAoVivo", e.currentTarget.checked)} /> <span>{t("ajustes.lab_overlay")}</span></label>
<LinhaComInfo curto={t("ajustes.lab_overlay_ajuda_curto")} completo={t("ajustes.lab_overlay_ajuda")} id="ajuda-ajustes-lab-overlay-ajuda" />

<Segmentos id="lab-taxa" rotulo={t("ajustes.lab_taxa")} opcoes={TAXAS_DO_CRONOMETRO.map((n) => ({ valor: n, texto: t("ajustes.lab_taxa_hz", { n }) }))} valor={prefs.taxaHz} aoMudar={(v: TaxaDoCronometro) => mudar("taxaHz", v)} />
<LinhaComInfo curto={t("ajustes.lab_taxa_ajuda_curto")} completo={t("ajustes.lab_taxa_ajuda")} id="ajuda-ajustes-lab-taxa-ajuda" />

<label class="opcao"><input type="checkbox" checked={prefs.medirDesempenho} onchange={(e) => mudar("medirDesempenho", e.currentTarget.checked)} /> <span>{t("ajustes.lab_medir")}</span></label>
<LinhaComInfo curto={t("ajustes.lab_medir_ajuda_curto")} completo={t("ajustes.lab_medir_ajuda")} id="ajuda-ajustes-lab-medir-ajuda" />

<label class="opcao"><input type="checkbox" checked={prefs.gravarVideo} onchange={(e) => mudar("gravarVideo", e.currentTarget.checked)} /> <span>{t("ajustes.lab_gravar")}</span></label>
<LinhaComInfo curto={t("ajustes.lab_gravar_ajuda_curto")} completo={t("ajustes.lab_gravar_ajuda")} id="ajuda-ajustes-lab-gravar-ajuda" />

<label class="opcao"><input type="checkbox" checked={prefs.previaSemImagem} onchange={(e) => mudar("previaSemImagem", e.currentTarget.checked)} /> <span>{t("ajustes.lab_previa")}</span></label>
<LinhaComInfo curto={t("ajustes.lab_previa_ajuda_curto")} completo={t("ajustes.lab_previa_ajuda")} id="ajuda-ajustes-lab-previa-ajuda" />

<label class="opcao"><input type="checkbox" checked={prefs.modoLeveComPrevia} onchange={(e) => mudar("modoLeveComPrevia", e.currentTarget.checked)} /> <span>{t("ajustes.lab_leve_previa")}</span></label>
<LinhaComInfo curto={t("ajustes.lab_leve_previa_ajuda_curto")} completo={t("ajustes.lab_leve_previa_ajuda")} id="ajuda-ajustes-lab-leve-previa-ajuda" />

<label class="opcao"><input type="checkbox" checked={prefs.bloqueiosDeToque} onchange={(e) => mudar("bloqueiosDeToque", e.currentTarget.checked)} /> <span>{t("ajustes.lab_bloqueios")}</span></label>
<LinhaComInfo curto={t("ajustes.lab_bloqueios_ajuda_curto")} completo={t("ajustes.lab_bloqueios_ajuda")} id="ajuda-ajustes-lab-bloqueios-ajuda" />

<Segmentos id="lab-latencia" rotulo={t("ajustes.lab_latencia")} opcoes={LATENCIAS_DA_ESCUTA.map((l) => ({ valor: l, texto: t(`ajustes.lab_latencia_${l}`) }))} valor={prefs.latenciaDaEscuta} aoMudar={(v: LatenciaDaEscuta) => mudar("latenciaDaEscuta", v)} />
<LinhaComInfo curto={t("ajustes.lab_latencia_ajuda_curto")} completo={t("ajustes.lab_latencia_ajuda")} id="ajuda-ajustes-lab-latencia-ajuda" />

<style>
  .opcao { display: flex; align-items: center; gap: 0.6rem; min-height: 3rem; margin-top: 0.4rem; font-weight: 600; }
  .opcao input { width: 1.5rem; height: 1.5rem; flex: none; }
</style>
