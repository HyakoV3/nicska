<script lang="ts">
  import LinhaComInfo from "./LinhaComInfo.svelte";
  import Aviso from "./Aviso.svelte";
  import Cartao from "./Cartao.svelte";
  import { i18n } from "./i18n/index.svelte";
  import { definirModoLeve, deveSugerir, dispensarSugestao, lerModoLeve, memoriaDoAparelho } from "./modoLeve";

  // O cartão "Modo leve" de Ajustes (L-01): o interruptor e, em aparelho com pouca RAM, a SUGESTÃO "Ativar modo leve?" (nunca liga sozinho; some depois de ligada ou
  // dispensada). Vale na próxima gravação de vídeo (a tela cheia lê a preferência ao abrir).
  const t = (c: Parameters<typeof i18n.t>[0]) => i18n.t(c);

  let aberto = $state(false);
  let pref = $state(lerModoLeve());
  const sugerir = $derived(deveSugerir({ memoria: memoriaDoAparelho(), pref }));
  const escolher = (ligado: boolean) => {
    definirModoLeve(ligado);
    pref = lerModoLeve();
  };
  const dispensar = () => {
    dispensarSugestao();
    pref = lerModoLeve();
  };
</script>

{#if sugerir}
  <Aviso>
    {t("leve.sugestao")}
    <div class="acoes">
      <button type="button" class="botao" id="leve-ativar" onclick={() => escolher(true)}>{t("leve.ativar")}</button>
      <button type="button" class="botao" id="leve-dispensar" onclick={dispensar}>{t("leve.dispensar")}</button>
    </div>
  </Aviso>
{/if}

<Cartao id="cartao-leve" titulo={t("leve.titulo")} resumo={pref.ligado ? t("leve.resumo_ligado") : t("leve.resumo_desligado")} bind:aberto>
  <label class="opcao"><input type="checkbox" checked={pref.ligado} onchange={(e) => escolher(e.currentTarget.checked)} /> <span>{t("leve.interruptor")}</span></label>
  <LinhaComInfo curto={t("leve.ajuda_curto")} completo={t("leve.ajuda")} id="ajuda-leve-ajuda" />
</Cartao>

<style>
  .acoes { display: flex; gap: 0.5rem; margin-top: 0.5rem; }
  .botao { min-height: var(--toque-minimo, 3rem); }
  .opcao { display: flex; align-items: center; gap: 0.6rem; min-height: 3rem; font-weight: 600; }
  .opcao input { width: 1.5rem; height: 1.5rem; flex: none; }
</style>
