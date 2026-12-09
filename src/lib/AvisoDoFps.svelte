<script lang="ts">
  import { i18n } from "./i18n/index.svelte";
  import { fpsAbaixoDoPedido, fpsDoFluxo } from "./video/fpsDaCamera";

  // A faixa discreta do fps baixo (A3): a câmera configurou menos que 0,8x do fps pedido (pouca luz, economia de energia). Some ao toque; volta se a câmera
  // reabrir ainda lenta (outro fluxo). Lê o `getSettings()` do fluxo uma vez por fluxo: o configurado, não o entregue (esse é do relatório de desempenho).
  let { fluxo, fps }: { fluxo: MediaStream | null; fps: number } = $props();
  const configurado = $derived(fpsDoFluxo(fluxo));
  let fechadaPara = $state<MediaStream | null>(null);
  const visivel = $derived(!!fluxo && fechadaPara !== fluxo && fpsAbaixoDoPedido(fps, configurado));
</script>

{#if visivel}
  <p class="faixa-fps" role="status" onpointerdown={() => (fechadaPara = fluxo)}>{i18n.t("tela_video.fps_baixo", { fps: Math.round(configurado ?? 0), pedido: fps })}</p>
{/if}

<style>
  /* Discreta: pequena, no alto, translúcida; não cobre o enquadramento nem o botão do fundo. */
  .faixa-fps {
    position: absolute; top: max(0.6rem, env(safe-area-inset-top)); left: 0; right: 0; width: fit-content; max-width: calc(100% - 1.6rem); z-index: 2;
    margin: 0 auto; padding: 0.25rem 0.6rem; border-radius: 1rem; background: rgb(0 0 0 / 0.7); color: white; font-size: 0.8rem; text-align: center;
  }
  :global(:root[data-tema="alto-contraste"]) .faixa-fps { background: black; outline: 0.0625rem solid white; }
</style>
