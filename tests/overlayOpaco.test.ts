import { readFileSync } from "node:fs";
import { compile } from "svelte/compiler";
import { render } from "svelte/server";
import { describe, expect, it } from "vitest";
import OverlayAoVivo from "../src/lib/OverlayAoVivo.svelte";
import OverlayDoVideo from "../src/lib/OverlayDoVideo.svelte";
import { overlayPadrao } from "../src/lib/preferencias";
import type { Instantaneo } from "../src/lib/timer";
import type { DadosDoOverlay } from "../src/lib/video/overlay";

// A4: no modo leve e na adaptação à energia, o overlay AO VIVO tem caixas opacas (sem a mistura translúcida com a câmera por baixo). A Revisão (que não
// passa `opaco`) fica com a mesma marcação e o mesmo CSS de antes; a exportação desenha no canvas (overlayCanvas.ts, presa em overlayCaracterizacao.test.ts).

// Só tira o hash de escopo do Svelte; os marcadores de comentário do SSR são os mesmos nas duas renderizações e ficam.
const limpar = (html: string) => html.replace(/\s*svelte-[a-z0-9]+/g, "");
const dados: DadosDoOverlay = { zeroNoVideoS: 2, disparosMs: [1200, 1500], atirador: { id: "a1", nome: "Maria" }, percurso: "El Presidente", data: "2026-11-23T12:00:00Z" };
const raiz = (html: string) => limpar(html).match(/<div class="([^"]*)" aria-hidden="true">/)?.[1].trim().split(/\s+/);

describe("OverlayDoVideo: a variante opaca", () => {
  const props = { tempoS: 3.4, dados, opcoes: overlayPadrao() };
  it("sem `opaco` (a Revisão), a raiz não ganha a classe; com, ganha", () => {
    expect(raiz(render(OverlayDoVideo, { props }).body)).toEqual(["overlay"]);
    expect(raiz(render(OverlayDoVideo, { props: { ...props, opaco: true } }).body)).toEqual(["overlay", "opaco"]);
  });
  it("fora a classe da raiz, a marcação é a mesma", () => {
    const comum = limpar(render(OverlayDoVideo, { props }).body);
    const opaca = limpar(render(OverlayDoVideo, { props: { ...props, opaco: true } }).body).replace('class="overlay opaco"', 'class="overlay"');
    expect(opaca).toBe(comum);
  });
  it("o CSS: a caixa comum segue translúcida (85%) e a opaca é a cor de fundo cheia, sem mistura", () => {
    const { css } = compile(readFileSync("src/lib/OverlayDoVideo.svelte", "utf8"), { filename: "OverlayDoVideo.svelte", css: "external" });
    const regra = (seletor: RegExp) => css!.code.match(new RegExp(`${seletor.source}\\s*\\{([^}]*)\\}`))?.[1].replace(/\s+/g, " ").trim();
    expect(regra(/\n\s*\.caixa\.svelte-[a-z0-9]+/)).toContain("color-mix(in srgb, var(--fundo) 85%, transparent)");
    // Mesma especificidade da caixa comum (o Svelte põe o escopo do filho em :where): vale por vir DEPOIS dela no CSS.
    expect(regra(/\.opaco\.svelte-[a-z0-9]+ \.caixa:where\(\.svelte-[a-z0-9]+\)/)).toBe("background: var(--fundo);");
    expect(css!.code.indexOf(".opaco.")).toBeGreaterThan(css!.code.search(/\n\s*\.caixa\.svelte-/));
  });
});

describe("OverlayAoVivo: opaco só no modo leve (o de Ajustes ou o da adaptação)", () => {
  const snap: Instantaneo = { estado: "parado", erro: null, atrasoMs: null, disparosMs: [], inicio: null, avisoDeFone: false, resultado: null };
  const props = { snap, agoraDaEscutaS: () => null, percursoId: null };
  it("leve: caixas opacas; normal: translúcidas, como antes", () => {
    expect(raiz(render(OverlayAoVivo, { props: { ...props, leve: true } }).body)).toEqual(["overlay", "opaco"]);
    expect(raiz(render(OverlayAoVivo, { props: { ...props, leve: false } }).body)).toEqual(["overlay"]);
  });
});
