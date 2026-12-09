// A faixa de baixo do overlay no canvas (V3), como a `.pe` do OverlayDoVideo.svelte: à esquerda o avatar e o nome (o nome corta com "…"), à direita os
// splits (os últimos 5, os mais antigos esmaecendo pela `opacidadeDoSplit`, o recém-ocorrido em destaque com "▸", negrito e o bloco de cor de tempo) e o
// cronômetro grande embaixo deles. Os dois lados ficam alinhados pela base, a 3u da borda de baixo; o lado dos tempos não encolhe, o do nome sim.
import { corDasIniciais, iniciais } from "../avatar";
import { SPLITS_VISIVEIS, opacidadeDoSplit, type AtiradorDoOverlay, type EstadoDoOverlay, type SplitDoOverlay } from "./overlay";
import type { Bloco, Composicao, MomentoDoOverlay } from "./overlayLayout";
import { alturaDaLinha, caixa, cortar, deslocar, linhaDeBase, textoEmCaixa, type AvatarDesenhado, type Cor, type Fonte, type Primitiva, type TextoDesenhado } from "./overlayPrimitivas";

/** Um split na pilha: o split, se é o recém-ocorrido e a opacidade pela idade. */
type ItemDaPilha = { split: SplitDoOverlay; recente: boolean; opacidade: number };
/** Quem atira (ou ninguém) e a largura livre para o avatar e o nome. */
type QuemNoEspaco = { quem: AtiradorDoOverlay | null; livre: number };
/** O avatar a desenhar: quem atira, a largura do lado do avatar e a altura do bloco (o centro fica em `lado`/2, `h`/2). */
type LugarDoAvatar = { quem: AtiradorDoOverlay; lado: number; h: number };
/** O texto sem o tipo e a opacidade (que vai à parte, 1 se omitida). */
type TextoSemTipo = Omit<TextoDesenhado, "tipo" | "opacidade">;

const texto = (t: TextoSemTipo, opacidade = 1): TextoDesenhado => ({ tipo: "texto", ...t, opacidade });

/** O cronômetro: o número grande na cor do tempo e o " s" pequeno e suave, na mesma linha de base. */
function cronometro(c: Composicao, ms: number): Bloco {
  const { p } = c;
  const { u } = p;
  const num: Fonte = { px: u * 11, peso: 700, display: true };
  const unid: Fonte = { px: u * 11 * 0.35, peso: 400, display: true };
  const valor = c.o.textos.seg(ms);
  const wNum = p.medir(valor, num);
  const w = wNum + p.medir(" s", unid) + 4 * u;
  const h = alturaDaLinha(num) + 0.8 * u;
  const base = linhaDeBase(0.4 * u, num);
  const numero = texto({ parte: "cronometro", x: 2 * u, y: base, texto: valor, fonte: num, cor: "tempo-ativo", alinhar: "left" });
  const unidade = texto({ parte: "cronometro", x: 2 * u + wNum, y: base, texto: " s", fonte: unid, cor: "suave", alinhar: "left" });
  const fundo = caixa(p, "cronometro", { x: 0, y: 0, w, h });
  return { pecas: [fundo, numero, unidade], w, h };
}

/** Um split: o número (coluna de 2,2 em, com "▸" no recém-ocorrido) e o tempo; o recente tem o bloco de cor de tempo e negrito. */
function split(c: Composicao, item: ItemDaPilha): Bloco {
  const { p } = c;
  const { u } = p;
  const peso = item.recente ? 800 : 400;
  const fn: Fonte = { px: u * 4, peso };
  const ft: Fonte = { px: u * 4, peso, display: true };
  const n = `${item.recente ? "▸" : ""}${item.split.n}`;
  const coluna = Math.max(u * 4 * 2.2, p.medir(n, fn)) + p.medir(" ", fn);
  const valor = c.o.textos.seg(item.split.splitMs);
  const w = coluna + p.medir(valor, ft) + 3.6 * u;
  const h = alturaDaLinha(fn) + 1.2 * u;
  const fundo = caixa(p, "split", { x: 0, y: 0, w, h }, item.opacidade);
  const corDoTexto: Cor = item.recente ? "tempo-sobre" : "texto";
  const base = linhaDeBase(0.6 * u, fn);
  const numero = texto({ parte: "split", x: 1.8 * u, y: base, texto: n, fonte: fn, cor: item.recente ? corDoTexto : "suave", alinhar: "left" }, item.opacidade);
  const tempo = texto({ parte: "split", x: 1.8 * u + coluna, y: base, texto: valor, fonte: ft, cor: corDoTexto, alinhar: "left" }, item.opacidade);
  const destaque: Primitiva = item.recente ? { ...fundo, cor: "tempo-fundo", alfa: 1 } : fundo;
  return { pecas: [destaque, numero, tempo], w, h };
}

/** Os splits empilhados (o mais antigo em cima) sobre o cronômetro, todos encostados à direita do bloco. */
function blocoDosTempos(c: Composicao, estado: EstadoDoOverlay): Bloco {
  const { u } = c.p;
  const visiveis = c.o.prefs.splits ? estado.splits.slice(-SPLITS_VISIVEIS) : [];
  const itens = visiveis.map((s, i) => split(c, { split: s, recente: estado.recente === s.n, opacidade: opacidadeDoSplit(visiveis.length - 1 - i) }));
  const pilha = [...itens, cronometro(c, estado.decorridoMs)];
  const w = Math.max(...pilha.map((b) => b.w));
  const pecas: Primitiva[] = [];
  let y = 0;
  pilha.forEach((b, i) => {
    pecas.push(...deslocar(b.pecas, [w - b.w, y]));
    y += b.h + (i === pilha.length - 2 ? 0.8 * u : 0.5 * u);
  });
  return { pecas, w, h: y - 0.5 * u };
}

/** O token da cor das iniciais ("var(--grafico-b)" → "grafico-b"). */
const corDoToken = (css: string): Cor => css.replace(/^var\(--|\)$/g, "") as Cor;

/** O avatar sem foto: moldura de 0,6u em volta de um círculo de 13u, com as iniciais na cor do atirador, centrado em (`lado`/2, `h`/2). */
function avatarDe(c: Composicao, centro: LugarDoAvatar): AvatarDesenhado {
  const { u } = c.p;
  const { quem } = centro;
  const fonte: Fonte = { px: 13 * u * 0.4, peso: 700 };
  return { tipo: "avatar", parte: "avatar", cx: centro.lado / 2, cy: centro.h / 2, r: 6.5 * u, borda: 0.6 * u, iniciais: iniciais(quem.nome), corFundo: corDoToken(corDasIniciais(quem.id)), fonte };
}

/** Avatar e nome ao lado, centrados na altura um do outro; o nome cabe em `livre`. */
function blocoDeQuem(c: Composicao, q: QuemNoEspaco): Bloco {
  const { p, o } = c;
  const { u } = p;
  const { quem } = q;
  const comAvatar = o.prefs.avatar && !!quem;
  const lado = comAvatar ? 14.2 * u : 0;
  const fonte: Fonte = { px: u * 4, peso: 700 };
  const pad: [number, number] = [u * 1.8, u * 0.6];
  const espaco = q.livre - lado - (comAvatar ? 1.6 * u : 0) - 2 * pad[0];
  const nome = o.prefs.nome && quem ? cortar(p, { texto: quem.nome, fonte, max: espaco }) : "";
  const hNome = nome ? alturaDaLinha(fonte) + 2 * pad[1] : 0;
  const h = Math.max(lado, hNome);
  const pecas: Primitiva[] = comAvatar && quem ? [avatarDe(c, { quem, lado, h })] : [];
  const x = comAvatar ? lado + 1.6 * u : 0;
  if (nome) pecas.push(...textoEmCaixa(p, { parte: "nome", texto: nome, fonte, cor: "texto", pad }, { x, y: (h - hNome) / 2 }).pecas);
  return { pecas, w: x + (nome ? p.medir(nome, fonte) + 2 * pad[0] : 0), h };
}

/** A faixa de baixo no quadro: os tempos à direita e quem atira à esquerda, com 2u de folga entre os dois. */
export function layoutDoPe(c: Composicao, m: MomentoDoOverlay): Primitiva[] {
  const { u } = c.p;
  const fundo = c.altura - 3 * u;
  const tempos = blocoDosTempos(c, m.estado);
  const quem = blocoDeQuem(c, { quem: m.dados.atirador ?? null, livre: c.largura - 6 * u - tempos.w - 2 * u });
  return [...deslocar(quem.pecas, [3 * u, fundo - quem.h]), ...deslocar(tempos.pecas, [c.largura - 3 * u - tempos.w, fundo - tempos.h])];
}
