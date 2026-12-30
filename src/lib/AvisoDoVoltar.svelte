<script lang="ts">
  import { botaoVoltar } from "./botaoVoltar.svelte";
  import { i18n } from "./i18n/index.svelte";
</script>

<!-- O contêiner fica sempre na página (só o texto entra e sai), para o leitor de tela anunciar. -->
<div class="aviso-voltar" role="status">
  {#if botaoVoltar.aviso}<span>{i18n.t(botaoVoltar.aviso)}</span>{/if}
</div>

<style>
  .aviso-voltar {
    position: fixed; left: 0; right: 0; z-index: 50; display: flex; justify-content: center; pointer-events: none;
    bottom: calc(var(--altura-navegacao, 0rem) + 6rem + env(safe-area-inset-bottom, 0rem)); /* acima das abas e do botão principal */
  }
  span { max-width: min(90vw, 24rem); padding: 0.6rem 1rem; text-align: center; background: var(--texto); color: var(--fundo); border-radius: 0.75rem; font-size: 0.9rem; line-height: 1.4; }
</style>
