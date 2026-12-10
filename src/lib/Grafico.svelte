<script lang="ts">
  import { escala } from "./estatisticas";
  import { maximoDe, minimoDe } from "./extremos";
  import QuadroDoGrafico from "./QuadroDoGrafico.svelte";

  // Gráfico de linhas em SVG, sem biblioteca. O tamanho acompanha a largura da tela e a fonte do sistema (tudo em rem, e o SVG é desenhado 1:1 com os pixels, então o
  // texto cresce a 200%). Cada série tem cor, forma de marcador e tracejado diferentes: nunca só a cor. Há sempre a tabela equivalente, num "Ver como tabela".
  type Ponto = { x: number; y: number | null };
  type Serie = { nome: string; pontos: Ponto[] };
  let {
    titulo,
    series,
    rotulosX,
    formatarY,
    unidadeY = "",
    zeroNoEixo = false,
  }: { titulo: string; series: Serie[]; rotulosX: string[]; formatarY: (v: number) => string; unidadeY?: string; zeroNoEixo?: boolean } = $props();

  const ESTILOS = [
    { cor: "var(--grafico-a)", forma: "circulo", tracejado: "none" },
    { cor: "var(--grafico-b)", forma: "quadrado", tracejado: "0.6rem 0.3rem" },
    { cor: "var(--grafico-c)", forma: "triangulo", tracejado: "0.15rem 0.3rem" },
    { cor: "var(--grafico-d)", forma: "losango", tracejado: "0.6rem 0.25rem 0.15rem 0.25rem" },
  ] as const;

  let largura = $state(320);
  let rem = $state(16);

  const margem = $derived({ esq: 3.6 * rem, dir: 1.6 * rem, topo: 0.8 * rem, base: 2.6 * rem });
  const altura = $derived(15 * rem);
  const valores = $derived(series.flatMap((s) => s.pontos.map((p) => p.y).filter((y): y is number => y !== null)));
  const eixoY = $derived(valores.length ? escala(zeroNoEixo ? 0 : minimoDe(valores), maximoDe(valores)) : escala(0, 1));
  const n = $derived(rotulosX.length);
  const xDe = (x: number) => margem.esq + (n <= 1 ? (largura - margem.esq - margem.dir) / 2 : ((x - 1) / (n - 1)) * (largura - margem.esq - margem.dir));
  const yDe = (y: number) => margem.topo + (1 - (y - eixoY.min) / (eixoY.max - eixoY.min)) * (altura - margem.topo - margem.base);
  /** No máximo ~6 rótulos no eixo X, para não se sobreporem. */
  const passoX = $derived(Math.max(1, Math.ceil(n / Math.max(2, Math.floor((largura - margem.esq) / (4.5 * rem))))));
  const rotulosVisiveis = $derived(rotulosX.flatMap((texto, i) => (i % passoX === 0 || i === n - 1 ? [{ x: xDe(i + 1), texto }] : [])));

  function caminho(s: Serie): string {
    const pontos = [...s.pontos].sort((a, b) => a.x - b.x);
    // "L" continua o traço; depois de uma lacuna (y nulo) ou no começo é "M".
    return pontos.map((p, i) => (p.y === null ? "" : `${i > 0 && pontos[i - 1].y !== null ? "L" : "M"}${xDe(p.x).toFixed(1)} ${yDe(p.y).toFixed(1)}`)).join("");
  }
  /** O marcador de cada ponto, centrado em (cx, cy), com raio r. */
  function marcador(forma: (typeof ESTILOS)[number]["forma"], cx: number, cy: number, r: number): string {
    if (forma === "quadrado") return `M${cx - r} ${cy - r}h${2 * r}v${2 * r}h${-2 * r}z`;
    if (forma === "triangulo") return `M${cx} ${cy - r * 1.2}L${cx + r * 1.15} ${cy + r * 0.9}H${cx - r * 1.15}z`;
    if (forma === "losango") return `M${cx} ${cy - r * 1.3}L${cx + r * 1.3} ${cy}L${cx} ${cy + r * 1.3}L${cx - r * 1.3} ${cy}z`;
    return `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
  }
  const valorEm = (s: Serie, x: number) => s.pontos.find((p) => p.x === x)?.y ?? null;
</script>

<QuadroDoGrafico
  {titulo}
  unidade={unidadeY}
  vazio={valores.length === 0}
  descricao={`${titulo}: ${series.map((s) => s.nome).join(", ")}`}
  {altura}
  {margem}
  eixoY={{ marcas: eixoY.marcas, yDe, formatar: formatarY }}
  rotulosX={rotulosVisiveis}
  bind:largura
  bind:rem
>
  {#snippet desenho()}
    {#each series as s, i (s.nome)}
      {@const e = ESTILOS[i % ESTILOS.length]}
      <path d={caminho(s)} class="linha" style:stroke={e.cor} style:stroke-dasharray={e.tracejado} />
      {#each s.pontos as p (p.x)}
        {#if p.y !== null}<path d={marcador(e.forma, xDe(p.x), yDe(p.y), 0.32 * rem)} class="marca" style:fill={e.cor} />{/if}
      {/each}
    {/each}
  {/snippet}
  {#snippet abaixo()}
    <ul class="legenda">
      {#each series as s, i (s.nome)}
        {@const e = ESTILOS[i % ESTILOS.length]}
        <li>
          <svg width={1.6 * rem} height={1.1 * rem} aria-hidden="true">
            <line x1="0" x2={1.6 * rem} y1={0.55 * rem} y2={0.55 * rem} class="linha" style:stroke={e.cor} style:stroke-dasharray={e.tracejado} />
            <path d={marcador(e.forma, 0.8 * rem, 0.55 * rem, 0.3 * rem)} class="marca" style:fill={e.cor} />
          </svg>
          {s.nome}
        </li>
      {/each}
    </ul>
  {/snippet}
  {#snippet tabela()}
    <thead><tr><th scope="col"></th>{#each series as s (s.nome)}<th scope="col">{s.nome}</th>{/each}</tr></thead><tbody>
      {#each rotulosX as r, i (i)}
        <tr>
          <th scope="row">{r}</th>
          {#each series as s (s.nome)}{@const v = valorEm(s, i + 1)}<td>{v === null ? "–" : formatarY(v)}</td>{/each}
        </tr>
      {/each}
    </tbody>
  {/snippet}
</QuadroDoGrafico>

<style>
  .linha { fill: none; stroke-width: 2.5; stroke-linejoin: round; }
  .marca { stroke: var(--superficie); stroke-width: 1; }
  .legenda { display: flex; flex-wrap: wrap; gap: 0.3rem 1rem; list-style: none; margin: 0.4rem 0; padding: 0; font-size: 0.9rem; }
  .legenda li { display: inline-flex; align-items: center; gap: 0.4rem; }
  .legenda svg { display: inline-block; max-width: 100%; }
</style>
