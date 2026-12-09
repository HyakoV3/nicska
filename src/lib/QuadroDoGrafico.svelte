<script lang="ts">
  import { onMount, type Snippet } from "svelte";
  import { i18n } from "./i18n/index.svelte";
  import TabelaDeDados from "./TabelaDeDados.svelte";

  // O que os gráficos em SVG (Barras e Grafico) têm em comum: título com a unidade, o aviso sem dados, a área que mede a largura da tela, a fonte
  // do sistema em px (`rem`), a grade e os rótulos do eixo Y, os rótulos do eixo X e a tabela equivalente num "Ver como tabela".
  // O desenho (barras ou linhas), o que vem logo abaixo dele (legenda, nome do eixo) e as linhas da tabela vêm de quem usa.
  type EixoY = { marcas: number[]; yDe: (v: number) => number; formatar: (v: number) => string };
  let {
    titulo,
    unidade = "",
    vazio,
    descricao,
    altura,
    margem,
    eixoY,
    rotulosX,
    largura = $bindable(320),
    rem = $bindable(16),
    desenho,
    abaixo,
    tabela,
  }: {
    titulo: string;
    unidade?: string;
    vazio: boolean;
    /** O aria-label do SVG. */
    descricao: string;
    altura: number;
    margem: { esq: number; dir: number };
    eixoY: EixoY;
    /** Só os rótulos que aparecem, com a posição x de cada um. */
    rotulosX: { x: number; texto: string }[];
    largura?: number;
    rem?: number;
    desenho: Snippet;
    abaixo?: Snippet;
    tabela: Snippet;
  } = $props();

  onMount(() => {
    rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  });
</script>

<figure class="grafico">
  <figcaption>{titulo}{#if unidade}&nbsp;<span class="unidade">({unidade})</span>{/if}</figcaption>
  {#if vazio}
    <p class="meta">{i18n.t("grafico.sem_dados")}</p>
  {:else}
    <div class="area" bind:clientWidth={largura}>
      <svg width={largura} height={altura} viewBox={`0 0 ${largura} ${altura}`} role="img" aria-label={descricao}>
        {#each eixoY.marcas as m (m)}
          <line x1={margem.esq} x2={largura - margem.dir} y1={eixoY.yDe(m)} y2={eixoY.yDe(m)} class="grade" />
          <text x={margem.esq - 0.4 * rem} y={eixoY.yDe(m)} class="rotulo" text-anchor="end" dominant-baseline="middle">{eixoY.formatar(m)}</text>
        {/each}
        {#each rotulosX as r, i (i)}
          <text x={r.x} y={altura - 0.7 * rem} class="rotulo" text-anchor="middle">{r.texto}</text>
        {/each}
        {@render desenho()}
      </svg>
    </div>
    {@render abaixo?.()}
    <details>
      <summary>{i18n.t("grafico.tabela")}</summary>
      <TabelaDeDados legenda={titulo}>{@render tabela()}</TabelaDeDados>
    </details>
  {/if}
</figure>

<style>
  .grafico { margin: 0.6rem 0; min-width: 0; }
  figcaption { font-weight: 600; margin-bottom: 0.3rem; }
  .unidade { font-weight: 400; color: var(--suave); }
  .area { width: 100%; min-width: 0; overflow: hidden; box-sizing: border-box; background: var(--superficie); border: 0.0625rem solid var(--borda-controle); border-radius: 0.75rem; }
  svg { display: block; max-width: 100%; }
  .grade { stroke: var(--borda); stroke-width: 1; }
  .rotulo { fill: var(--suave); font-size: 0.75rem; }
  details { margin-top: 0.3rem; }
  summary { cursor: pointer; min-height: 2.75rem; display: flex; align-items: center; color: var(--acento); }
</style>
