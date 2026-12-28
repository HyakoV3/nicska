<script lang="ts">
  import Icone from "./Icone.svelte";

  // O botão ⓘ que mostra ou esconde uma explicação: aria-expanded sempre, aria-controls só enquanto o texto existe (quem usa renderiza o texto com o mesmo id).
  let { aberto = $bindable(false), controla, rotulo }: { aberto?: boolean; controla: string; rotulo: string } = $props();
</script>

<button type="button" class="info" aria-expanded={aberto} aria-controls={aberto ? controla : undefined} aria-label={rotulo} onclick={() => (aberto = !aberto)}>
  <Icone nome="info" tamanho={20} />
</button>

<style>
  /* Alvo de toque de 2,75 rem; a margem negativa o deixa sem aumentar a linha em que está. */
  .info {
    flex: none; min-width: 2.75rem; min-height: 2.75rem; margin: -0.7rem -0.6rem -0.7rem 0; display: grid; place-items: center;
    background: transparent; border: 0; border-radius: 0.75rem; color: inherit; cursor: pointer;
  }
</style>
