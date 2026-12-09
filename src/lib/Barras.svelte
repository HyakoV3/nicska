<script lang="ts">
  import { escala } from "./estatisticas";
  import QuadroDoGrafico from "./QuadroDoGrafico.svelte";

  // Gráfico de barras em SVG (os splits de uma tentativa por número do disparo, ou a distribuição dos splits). A barra em destaque (por exemplo o maior split, onde
  // está a transição ou a recarga) tem contorno grosso e um "▲" em cima, não só cor. A tabela equivalente fica num "Ver como tabela".
  type Barra = { rotulo: string; valor: number; destaque?: boolean; descricao?: string };
  let { titulo, barras, formatar, unidade = "", rotuloX = "" }: { titulo: string; barras: Barra[]; formatar: (v: number) => string; unidade?: string; rotuloX?: string } = $props();

  let largura = $state(320);
  let rem = $state(16);
  const margem = $derived({ esq: 3.6 * rem, dir: 1.6 * rem, topo: 1.4 * rem, base: 2.6 * rem });
  const altura = $derived(14 * rem);
  const eixo = $derived(escala(0, Math.max(0, ...barras.map((b) => b.valor)) || 1));
  const area = $derived(largura - margem.esq - margem.dir);
  const larguraBarra = $derived(Math.min(4 * rem, (area / Math.max(1, barras.length)) * 0.7));
  const xDe = (i: number) => margem.esq + ((i + 0.5) / Math.max(1, barras.length)) * area;
  const yDe = (v: number) => margem.topo + (1 - v / eixo.max) * (altura - margem.topo - margem.base);
  const passo = $derived(Math.max(1, Math.ceil(barras.length / Math.max(2, Math.floor(area / (3.2 * rem))))));
  const rotulosX = $derived(barras.flatMap((b, i) => (i % passo === 0 || i === barras.length - 1 ? [{ x: xDe(i), texto: b.rotulo }] : [])));
</script>

<QuadroDoGrafico {titulo} {unidade} vazio={barras.length === 0} descricao={titulo} {altura} {margem} eixoY={{ marcas: eixo.marcas, yDe, formatar }} {rotulosX} bind:largura bind:rem>
  {#snippet desenho()}
    {#each barras as b, i (i)}
      <rect x={xDe(i) - larguraBarra / 2} y={yDe(b.valor)} width={larguraBarra} height={Math.max(0, yDe(0) - yDe(b.valor))} class="barra" class:destaque={b.destaque} />
      {#if b.destaque}<text x={xDe(i)} y={yDe(b.valor) - 0.3 * rem} class="rotulo forte" text-anchor="middle">▲</text>{/if}
    {/each}
  {/snippet}
  {#snippet abaixo()}
    {#if rotuloX}<p class="meta eixo-x">{rotuloX}</p>{/if}
  {/snippet}
  {#snippet tabela()}
    <thead><tr><th scope="col">{rotuloX}</th><th scope="col">{unidade || titulo}</th></tr></thead><tbody>
      {#each barras as b, i (i)}
        <tr class:destaque={b.destaque}><th scope="row">{b.descricao ?? b.rotulo}</th><td>{formatar(b.valor)}{b.destaque ? " ▲" : ""}</td></tr>
      {/each}
    </tbody>
  {/snippet}
</QuadroDoGrafico>

<style>
  .forte { fill: var(--texto); font-size: 0.75rem; font-weight: 700; }
  .barra { fill: var(--grafico-b); }
  .barra.destaque { fill: var(--grafico-a); stroke: var(--texto); stroke-width: 2.5; }
  .eixo-x { margin: 0.2rem 0 0; text-align: center; font-size: 0.85rem; }
  tr.destaque { font-weight: 700; }
</style>
