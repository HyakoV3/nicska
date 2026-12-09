// O layout do overlay para o CANVAS (V3): a MESMA composição do OverlayDoVideo.svelte, agora em pixels do vídeo, para desenhar nos quadros exportados.
// Função pura: recebe o tamanho do quadro, o estado do instante (estadoDoOverlay), os dados e as opções, e devolve a lista de peças (overlayPrimitivas.ts).
// A medida é a da tela: u = 1% do lado MENOR do quadro, então 9:16 e 16:9 saem com o mesmo desenho. O cabeçalho fica no alto à esquerda e a marca no alto à
// direita; o STAND BY no centro antes do apito; o resultado no alto, no fim (overlayLayoutResultado.ts); a faixa de baixo (avatar, nome, splits e cronômetro) vem de overlayLayoutPe.ts.
// Os limites em rem da tela (clamp) não se aplicam: no arquivo não há fonte do sistema, só a proporção do quadro. Sem clarão do apito: é só da reprodução.
import type { PrefsOverlay } from "../preferencias";
import type { DadosDoOverlay, EstadoDoOverlay } from "./overlay";
import { layoutDoPe } from "./overlayLayoutPe";
import { layoutDoResultado } from "./overlayLayoutResultado";
import { alturaDaLinha, caixa, cortar, linhaDeBase, textoEmCaixa, type Fonte, type Medir, type Pincel, type Primitiva } from "./overlayPrimitivas";

/** Os textos já no idioma da tela e os formatos de número (o layout não conhece o i18n). */
export type TextosDoOverlay = {
  marca: string;
  standby: string;
  apito: string;
  total: string;
  primeiro: string;
  nDisparos: string;
  incompleta: string;
  /** Segundos no formato da tela ("12,34"), sem o " s". */
  seg: (ms: number) => string;
  pontos: (n: number) => string;
  hf: (hf: number) => string;
  /** A data do cabeçalho (dataDoCabecalho no idioma da tela). */
  data: (iso: string | undefined) => string;
};
/** As chaves de Ajustes (o que mostrar), os textos, o medidor de texto e o alto contraste. */
export type OpcoesDoLayout = { prefs: PrefsOverlay; textos: TextosDoOverlay; medir: Medir; altoContraste?: boolean };
/** O tamanho do quadro, em px do vídeo. */
export type QuadroDoOverlay = { largura: number; altura: number };
/** O instante a desenhar: o estado (fase, splits, cronômetro, resultado) e os dados (quem atira, cabeçalho). */
export type MomentoDoOverlay = { estado: EstadoDoOverlay; dados: DadosDoOverlay };
/** O instante e as opções: tudo o que o layout precisa além do tamanho do quadro. */
export type CenaDoOverlay = MomentoDoOverlay & { opcoes: OpcoesDoLayout };
/** O quadro em composição: o tamanho, o pincel (a medida `u`, o medidor e o alto contraste) e as opções. */
export type Composicao = QuadroDoOverlay & { p: Pincel; o: OpcoesDoLayout };
/** Um bloco montado na origem: as peças e o tamanho. */
export type Bloco = { pecas: Primitiva[]; w: number; h: number };

/** A marca no canto de cima à direita: o ícone do Nicska e, embaixo, o nome, numa caixa só (a mesma da tela: `.marca` do OverlayDoVideo). */
function layoutDaMarca(c: Composicao): Bloco {
  const { p, largura } = c;
  const nome = c.o.textos.marca;
  const { u } = p;
  const pad: [number, number] = [u * 1.4, u * 0.8];
  const fonte: Fonte = { px: u * 2.6, peso: 700 };
  const lado = u * 8;
  const w = Math.max(lado, p.medir(nome, fonte)) + 2 * pad[0];
  const h = pad[1] + lado + u * 0.4 + alturaDaLinha(fonte) + pad[1];
  const x = largura - 3 * u - w;
  const texto: Primitiva = { tipo: "texto", parte: "marca", x: x + w / 2, y: linhaDeBase(3 * u + pad[1] + lado + u * 0.4, fonte), texto: nome, fonte, cor: "texto", alinhar: "center", opacidade: 1 };
  const logo: Primitiva = { tipo: "logo", parte: "marca", x: x + (w - lado) / 2, y: 3 * u + pad[1], w: lado, h: lado };
  const fundo = caixa(p, "marca", { x, y: 3 * u, w, h });
  return { pecas: [fundo, logo, texto], w, h };
}

/** O cabeçalho (percurso · divisão · data) à esquerda e a marca à direita, no alto; o cabeçalho corta com "…" para não passar por baixo da marca. */
function layoutDoAlto(c: Composicao, dados: DadosDoOverlay): Primitiva[] {
  const { p, o } = c;
  const { u } = p;
  const pad: [number, number] = [u * 1.8, u * 0.6];
  const pecas: Primitiva[] = [];
  let livre = c.largura - 6 * u;
  if (o.prefs.marca) {
    const m = layoutDaMarca(c);
    pecas.push(...m.pecas);
    livre -= m.w + 2 * u;
  }
  const texto = [dados.percurso, dados.divisao, o.textos.data(dados.data)].filter(Boolean).join(" · ");
  const fonte: Fonte = { px: u * 3.6, peso: 600 };
  const cabe = o.prefs.cabecalho && texto ? cortar(p, { texto, fonte, max: livre - 2 * pad[0] }) : "";
  if (cabe) pecas.push(...textoEmCaixa(p, { parte: "cabecalho", texto: cabe, fonte, cor: "texto", pad }, { x: 3 * u, y: 3 * u }).pecas);
  return pecas;
}

/** O STAND BY grande e "Aguardando o apito" embaixo, numa caixa no centro do quadro. */
function layoutDoStandby(c: Composicao): Primitiva[] {
  const { p, largura, altura } = c;
  const { standby, apito: aguardando } = c.o.textos;
  const { u } = p;
  const grande: Fonte = { px: u * 11, peso: 800, display: true };
  const apito: Fonte = { px: u * 3.6, peso: 400 };
  const w = Math.max(p.medir(standby, grande), p.medir(aguardando, apito)) + 8 * u;
  const h = alturaDaLinha(grande) + 0.8 * u + alturaDaLinha(apito) + 4 * u;
  const x = (largura - w) / 2;
  const y = (altura - h) / 2;
  const base = { tipo: "texto" as const, parte: "standby" as const, x: largura / 2, alinhar: "center" as const, cor: "texto" as const, opacidade: 1 };
  const titulo: Primitiva = { ...base, y: linhaDeBase(y + 2 * u, grande), texto: standby, fonte: grande };
  const embaixo: Primitiva = { ...base, y: linhaDeBase(y + 2 * u + alturaDaLinha(grande) + 0.8 * u, apito), texto: aguardando, fonte: apito };
  return [caixa(p, "standby", { x, y, w, h }), titulo, embaixo];
}

/** As peças do overlay no `quadro` (px), no instante descrito pela `cena`; a ordem é a de pintar (o de trás primeiro). */
export function layoutDoOverlay(quadro: QuadroDoOverlay, cena: CenaDoOverlay): Primitiva[] {
  const { largura, altura } = quadro;
  const { estado, opcoes } = cena;
  const p: Pincel = { u: Math.min(largura, altura) / 100, medir: opcoes.medir, altoContraste: opcoes.altoContraste === true };
  const c: Composicao = { largura, altura, p, o: opcoes };
  const meio = estado.fase === "antes" ? layoutDoStandby(c) : estado.resultado ? layoutDoResultado(c, estado.resultado) : [];
  return [...layoutDoAlto(c, cena.dados), ...meio, ...layoutDoPe(c, cena)];
}
