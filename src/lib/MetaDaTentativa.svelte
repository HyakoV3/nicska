<script lang="ts">
  import { i18n } from "./i18n/index.svelte";
  import { avaliarMetas, type Avaliacao, type Feito, type Metas } from "./metas";
  import { formatarSegundos } from "./tentativa";

  // Uma linha por meta do percurso: bateu ou quanto faltou, sempre em texto (nunca só cor).
  let { metas, feito }: { metas: Metas; feito: Feito } = $props();
  const hf = (v: number) => new Intl.NumberFormat(i18n.idioma, { maximumFractionDigits: 4 }).format(v);
  const seg = (ms: number) => formatarSegundos(ms, i18n.idioma);
  function texto(a: Avaliacao): string {
    const formatar = a.tipo === "tempo" ? seg : hf;
    const valores = { meta: formatar(a.meta), falta: formatar(a.falta) };
    return i18n.t(`meta.${a.tipo}_${a.bateu ? "bateu" : "faltou"}`, valores);
  }
</script>

{#each avaliarMetas(metas, feito) as a (a.tipo)}
  <p class="meta alvo" class:bateu={a.bateu}>{texto(a)}</p>
{/each}

<style>
  .alvo { margin: 0.2rem 0; }
  .bateu { font-weight: 700; }
</style>
