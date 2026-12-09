<script lang="ts">
  import type { Snippet } from "svelte";

  // Tabela de números com rolagem horizontal e legenda só para leitor de tela: a tabela equivalente dos gráficos e a comparação de sessões.
  // O conteúdo (thead e tbody) vem de quem usa; por isso o estilo das células é :global, preso a esta tabela.
  let { legenda, children }: { legenda: string; children: Snippet } = $props();
</script>

<div class="rolagem">
  <table>
    <caption class="so-leitor">{legenda}</caption>
    {@render children()}
  </table>
</div>

<style>
  .rolagem { overflow-x: auto; }
  table { border-collapse: collapse; font-variant-numeric: tabular-nums; width: 100%; }
  table :global(th), table :global(td) { padding: 0.35rem 0.5rem; text-align: right; border-top: 0.0625rem solid var(--borda); }
  table :global(td) { white-space: nowrap; }
  table :global(th[scope="row"]), table :global(thead th:first-child) { text-align: left; }
</style>
