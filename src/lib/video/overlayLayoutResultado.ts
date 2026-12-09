// O resultado final do overlay no canvas (V3), como o `.resultado` do OverlayDoVideo.svelte: os pares rótulo/valor (total, 1º disparo, disparos, pontos e
// HF) e o selo de incompleta, em linhas que quebram e ficam centradas (o flex-wrap da tela), numa caixa centrada a 19u do alto.
import type { ResultadoDoOverlay } from "./overlay";
import type { Bloco, Composicao } from "./overlayLayout";
import { alturaDaLinha, caixa, deslocar, linhaDeBase, textoEmCaixa, type Borda, type CaixaDesenhada, type Fonte, type Pincel, type Primitiva } from "./overlayPrimitivas";

/** Um par do resultado: o rótulo ("Total") e o valor ("12,34"). */
type Par = { rotulo: string; valor: string };
/** Como repartir os blocos em linhas: a largura máxima de uma linha e o espaço entre dois blocos. */
type Repartir = { max: number; gap: number };
/** Como fluir os blocos: a largura máxima de uma linha e o espaço [entre blocos, entre linhas]. */
type Fluxo = { max: number; gap: [number, number] };
/** Onde assentar uma linha: o x do primeiro bloco, o topo e a altura da linha e o espaço entre blocos. */
type Assento = { x: number; y: number; h: number; gap: number };

/** Um par rótulo/valor do resultado ("Total" sobre "12,34"), os dois centrados. */
function parDoResultado(p: Pincel, par: Par): Bloco {
  const dt: Fonte = { px: p.u * 3.4, peso: 400 };
  const dd: Fonte = { px: p.u * 3.4 * 1.4, peso: 700, display: true };
  const w = Math.max(p.medir(par.rotulo, dt), p.medir(par.valor, dd));
  const base = { tipo: "texto" as const, parte: "resultado" as const, x: w / 2, alinhar: "center" as const, opacidade: 1 };
  const rotulo: Primitiva = { ...base, y: linhaDeBase(0, dt), texto: par.rotulo, fonte: dt, cor: "suave" };
  const valor: Primitiva = { ...base, y: linhaDeBase(alturaDaLinha(dt), dd), texto: par.valor, fonte: dd, cor: "texto" };
  return { pecas: [rotulo, valor], w, h: alturaDaLinha(dt) + alturaDaLinha(dd) };
}

/** O selo "⚠ INCOMPLETA": só a borda (cor do texto), dentro da caixa do resultado. */
function seloDeIncompleta(p: Pincel, texto: string): Bloco {
  const { u } = p;
  const fonte: Fonte = { px: u * 3.4, peso: 800 };
  const t = textoEmCaixa(p, { parte: "resultado", texto: `⚠ ${texto.toLocaleUpperCase()}`, fonte, cor: "texto", pad: [u * 1.4, u * 0.4] }, { x: 0, y: 0 });
  const [moldura, rotulo] = t.pecas;
  const contorno: Borda = { cor: "texto", largura: u * 0.3 };
  const borda = { ...(moldura as CaixaDesenhada), alfa: 0, raio: u, borda: contorno };
  return { pecas: [borda, rotulo], w: t.w, h: t.h };
}

/** Reparte os blocos em linhas de até `max` de largura (um bloco sozinho mais largo que `max` fica numa linha só dele). */
function emLinhas(blocos: Bloco[], r: Repartir): Bloco[][] {
  const linhas: Bloco[][] = [];
  let usado = 0;
  for (const b of blocos) {
    const atual = linhas.at(-1);
    const cabe = atual !== undefined && usado + r.gap + b.w <= r.max;
    usado = cabe ? usado + (r.gap + b.w) : b.w;
    if (cabe) atual.push(b);
    else linhas.push([b]);
  }
  return linhas;
}

/** Os blocos de uma linha lado a lado a partir de `a.x`, cada um centrado na altura da linha. */
function assentar(linha: Bloco[], a: Assento): Primitiva[] {
  const pecas: Primitiva[] = [];
  let x = a.x;
  for (const b of linha) {
    pecas.push(...deslocar(b.pecas, [x, a.y + (a.h - b.h) / 2]));
    x += b.w + a.gap;
  }
  return pecas;
}

/** Os blocos em linhas que quebram (como o flex-wrap centrado da tela): cada linha centrada; cada bloco centrado na altura da linha. */
function fluir(blocos: Bloco[], f: Fluxo): Bloco {
  const [gx, gy] = f.gap;
  const linhas = emLinhas(blocos, { max: f.max, gap: gx });
  const larguraDe = (l: Bloco[]) => l.reduce((s, b) => s + b.w, 0) + gx * (l.length - 1);
  const w = Math.max(...linhas.map(larguraDe));
  const alturas = linhas.map((l) => Math.max(...l.map((b) => b.h)));
  const topos: number[] = [];
  let y = 0;
  for (const h of alturas) {
    topos.push(y);
    y += h + gy;
  }
  const pecas = linhas.flatMap((l, i) => assentar(l, { x: (w - larguraDe(l)) / 2, y: topos[i], h: alturas[i], gap: gx }));
  return { pecas, w, h: y - gy };
}

/** Os blocos do resultado, na ordem da tela: total, 1º disparo, disparos, pontos e HF (se houver pontuação) e o selo (se incompleta). */
function blocosDoResultado(c: Composicao, r: ResultadoDoOverlay): Bloco[] {
  const { p } = c;
  const t = c.o.textos;
  const pares = [parDoResultado(p, { rotulo: t.total, valor: t.seg(r.totalMs) }), parDoResultado(p, { rotulo: t.primeiro, valor: t.seg(r.primeiroMs) }), parDoResultado(p, { rotulo: t.nDisparos, valor: String(r.n) })];
  if (r.pontos !== null) pares.push(parDoResultado(p, { rotulo: t.pontos(r.pontos), valor: r.hf === null ? "—" : t.hf(r.hf) }));
  if (r.incompleta) pares.push(seloDeIncompleta(p, t.incompleta));
  return pares;
}

/** O resultado final (total, 1º disparo, disparos, pontos e HF, selo de incompleta), numa caixa centrada a 19u do alto. */
export function layoutDoResultado(c: Composicao, r: ResultadoDoOverlay): Primitiva[] {
  const { p, largura } = c;
  const { u } = p;
  const pad: [number, number] = [u * 2.4, u * 1.2];
  const dentro = fluir(blocosDoResultado(c, r), { max: largura * 0.92 - 2 * pad[0], gap: [u * 3, u * 0.6] });
  const w = dentro.w + 2 * pad[0];
  const x = (largura - w) / 2;
  return [caixa(p, "resultado", { x, y: 19 * u, w, h: dentro.h + 2 * pad[1] }), ...deslocar(dentro.pecas, [x + pad[0], 19 * u + pad[1]])];
}
