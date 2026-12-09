import { describe, expect, it } from "vitest";
import { render } from "svelte/server";
import Barras from "../src/lib/Barras.svelte";
import Grafico from "../src/lib/Grafico.svelte";
import Graficos from "../src/lib/Graficos.svelte";
import type { TentativaGuardada } from "../src/lib/documento";

// Prende a marcação (SVG, legenda e tabela) dos gráficos renderizados no servidor: largura 320 e 1 rem = 16 px, os valores iniciais
// antes do onMount. Os comentários de hidratação e as classes de escopo do Svelte (svelte-xxxx) saem, porque mudam ao mover a
// marcação entre componentes sem mudar o que aparece na tela.
// As datas das tentativas aparecem na hora local: o fuso fica fixo para o snapshot não depender da máquina (o CI roda em UTC).
process.env.TZ = "America/Sao_Paulo";

const semComentarios = (html: string) => {
  let antes: string;
  do {
    antes = html;
    html = html.replace(/<!--[^]*?-->/g, "");
  } while (html !== antes);
  return html;
};
const limpar = (html: string) =>
  semComentarios(html)
    .replace(/\s*svelte-[a-z0-9]+/g, "")
    .replace(/ class=""/g, "");

const fmt = (v: number) => `${(v / 1000).toFixed(2)}`;

const tentativa = (id: string, data: string, disparos_ms: number[]): TentativaGuardada => ({
  id,
  percurso_id: "p1",
  data,
  quando: Date.parse(data),
  atraso_ms: 2310,
  inicio: "detectado",
  disparos_ms,
  editada: { apagados: 0, inseridos: 0 },
  detector: { versao: 1, sensibilidade: 0.6, tempo_morto_ms: 60 },
});
const TENTATIVAS = [
  tentativa("a", "2026-11-20T19:00:00-03:00", [1480, 1730, 1975, 2600]),
  tentativa("b", "2026-11-20T19:05:00-03:00", [1400, 1700, 2010]),
  tentativa("c", "2026-11-22T09:00:00-03:00", [1350, 1600, 1820, 2300, 2550]),
  tentativa("d", "2026-11-24T10:00:00-03:00", [1300, 1520, 1760]),
];

describe("gráficos: a marcação renderizada não muda", () => {
  it("Barras com destaque, unidade e rótulo do eixo X", () => {
    const { body } = render(Barras, {
      props: {
        titulo: "Splits",
        unidade: "s",
        rotuloX: "Disparo",
        formatar: fmt,
        barras: [
          { rotulo: "2", valor: 250, descricao: "1 → 2" },
          { rotulo: "3", valor: 640, destaque: true, descricao: "2 → 3" },
          { rotulo: "4", valor: 245 },
        ],
      },
    });
    expect(limpar(body)).toMatchSnapshot();
  });

  it("Barras sem dados e sem unidade", () => {
    expect(limpar(render(Barras, { props: { titulo: "Vazio", barras: [], formatar: fmt } }).body)).toMatchSnapshot();
  });

  it("Grafico com duas séries, lacuna e zero no eixo", () => {
    const { body } = render(Grafico, {
      props: {
        titulo: "Evolução",
        unidadeY: "s",
        rotulosX: ["20/11", "22/11", "24/11"],
        formatarY: fmt,
        zeroNoEixo: true,
        series: [
          { nome: "Total", pontos: [{ x: 1, y: 2600 }, { x: 2, y: null }, { x: 3, y: 1760 }] },
          { nome: "Primeiro", pontos: [{ x: 1, y: 1480 }, { x: 2, y: 1350 }, { x: 3, y: 1300 }] },
        ],
      },
    });
    expect(limpar(body)).toMatchSnapshot();
  });

  it("Grafico com quatro séries, um só ponto e sem dados", () => {
    const series = ["A", "B", "C", "D"].map((nome, i) => ({ nome, pontos: [{ x: 1, y: 100 * (i + 1) }] }));
    expect(limpar(render(Grafico, { props: { titulo: "Um", rotulosX: ["1"], formatarY: fmt, series } }).body)).toMatchSnapshot();
    expect(limpar(render(Grafico, { props: { titulo: "Nada", rotulosX: [], formatarY: fmt, series: [] } }).body)).toMatchSnapshot();
  });

  it.each(["visao", "analises", "comparar"] as const)("Graficos, seção %s", (secao) => {
    expect(limpar(render(Graficos, { props: { tentativas: TENTATIVAS, secao } }).body)).toMatchSnapshot();
  });
});
