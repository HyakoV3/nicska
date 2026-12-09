import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { overlayPadrao, type PrefsOverlay } from "../src/lib/preferencias";
import { estadoDoOverlay, type DadosDoOverlay } from "../src/lib/video/overlay";
import { PALETA_DE_RECUO, medidorDe, pintarOverlay, type Recursos } from "../src/lib/video/overlayCanvas";
import { layoutDoOverlay, type OpcoesDoLayout, type TextosDoOverlay } from "../src/lib/video/overlayLayout";
import { criarDesenhista } from "../src/lib/video/quadroComOverlay";

// Teste de caracterização do overlay no canvas: prende, número a número, as peças do layout e as chamadas de pintura ao contexto 2D, para que as
// refatorações de estrutura (objetos de parâmetros, funções menores) não mudem nenhum pixel. Se um valor daqui mudar, o desenho mudou. A grade inteira
// vai como resumo SHA-256 do JSON (que guarda os números com precisão total), para o arquivo de snapshot não ficar enorme; um caso de cada vai por extenso.

/** O resumo exato de uma saída: qualquer número, texto ou ordem diferente muda o resumo. */
const resumo = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex");

const textos: TextosDoOverlay = {
  marca: "Nicska",
  standby: "STAND BY",
  apito: "Aguardando o apito",
  total: "Total",
  primeiro: "1º disparo",
  nDisparos: "Disparos",
  incompleta: "Incompleta",
  seg: (ms) => (ms / 1000).toFixed(2).replace(".", ","),
  pontos: (n) => `${n} pontos`,
  hf: (v) => `HF ${v.toFixed(4)}`,
  data: (iso) => (iso ? "23/11/2026" : ""),
};
/** Medidor falso que depende de cada letra e do peso, para pegar troca de texto ou de fonte. */
const medir = (t: string, f: { px: number; peso: number; display?: boolean }) =>
  Array.from(t).reduce((s, c) => s + ((c.codePointAt(0)! % 7) + 3) / 10, 0) * f.px * (f.peso >= 700 ? 0.62 : 0.55) * (f.display ? 1.05 : 1);
const opcoes = (prefs: Partial<PrefsOverlay> = {}, altoContraste?: boolean): OpcoesDoLayout => ({ prefs: { ...overlayPadrao(), ...prefs }, textos, medir, altoContraste });

const base: DadosDoOverlay = {
  zeroNoVideoS: 2,
  disparosMs: [1200, 1500, 1800, 2100, 2400, 2700, 3000],
  pontos: { A: 10, C: 2, D: 0, M: 0, NS: 0, procedimentais: 0, fator: "minor" },
  incompleta: true,
  atirador: { id: "a1", nome: "Maria Atiradora" },
  percurso: "El Presidente",
  divisao: "Production",
  data: "2026-11-23T12:00:00Z",
};
const variantes: Record<string, DadosDoOverlay> = {
  base,
  semAtirador: { ...base, atirador: null },
  semPontos: { ...base, pontos: undefined, incompleta: false },
  nomeLongo: { ...base, atirador: { id: "zz", nome: "Fulano de Tal com um Sobrenome Bem Comprido Mesmo" }, percurso: "Um percurso com um nome enorme que não cabe na largura" },
  semCabecalho: { ...base, percurso: undefined, divisao: undefined, data: undefined },
  umDisparo: { ...base, disparosMs: [800] },
  aoVivo: { zeroNoVideoS: 0, disparosMs: [500, 900], aoVivo: true, atirador: base.atirador },
};
const prefsVariantes: Record<string, [Partial<PrefsOverlay>, boolean?]> = {
  padrao: [{}],
  altoContraste: [{}, true],
  semAvatar: [{ avatar: false }],
  semNome: [{ nome: false }],
  semSplits: [{ splits: false }],
  semMarca: [{ marca: false }],
  semCabecalho: [{ cabecalho: false }],
  tudoDesligado: [{ avatar: false, nome: false, cabecalho: false, splits: false, marca: false }],
};
const quadros: [number, number][] = [
  [1280, 720],
  [720, 1280],
  [1920, 1080],
  [480, 480],
];
const instantes = [0, 1, 2.5, 3.6, 5.05, 6, 30];

/** Um contexto 2D falso que anota cada chamada e cada atribuição, na ordem. */
function contextoGravador(comRoundRect: boolean) {
  const log: unknown[] = [];
  const alvo: Record<string, unknown> = { globalAlpha: 1 };
  const semObjetos = (args: unknown[]) => args.map((x) => (typeof x === "object" && x !== null ? "<img>" : x));
  const gravar = (k: string) => (...args: unknown[]) => void log.push([k, ...semObjetos(args)]);
  const medirTexto = (t: string) => ({ width: t.length * 7.25 + String(alvo.font).length });
  const ler = (k: string | symbol): unknown => {
    if (k === "roundRect" && !comRoundRect) return undefined;
    if (k === "measureText") return medirTexto;
    return typeof k === "string" && k in alvo ? alvo[k] : gravar(String(k));
  };
  const escrever = (k: string | symbol, v: unknown) => {
    alvo[k as string] = v;
    log.push([`=${String(k)}`, v]);
    return true;
  };
  const ctx = new Proxy(alvo, { get: (_, k) => ler(k), set: (_, k, v) => escrever(k, v) });
  return { ctx, log };
}

describe("caracterização do layout do overlay", () => {
  for (const [nd, dados] of Object.entries(variantes))
    for (const [np, [prefs, ac]] of Object.entries(prefsVariantes))
      it(`${nd} / ${np}`, () => {
        const saida = quadros.map(([l, a]) => instantes.map((s) => layoutDoOverlay({ largura: l, altura: a }, { estado: estadoDoOverlay(s, dados), dados, opcoes: opcoes(prefs, ac) })));
        expect(resumo(saida)).toMatchSnapshot();
      });
});

describe("caracterização do layout do overlay, por extenso", () => {
  it("deitado e em pé, nos três momentos", () => {
    const saida = ([[1280, 720], [720, 1280]] as const).map(([l, a]) => [1, 5.05, 6].map((s) => layoutDoOverlay({ largura: l, altura: a }, { estado: estadoDoOverlay(s, base), dados: base, opcoes: opcoes() })));
    expect(saida).toMatchSnapshot();
  });
});

describe("caracterização da pintura do overlay", () => {
  const img = { width: 200, height: 100 } as unknown as CanvasImageSource;
  const recursos: Record<string, Recursos> = {
    semFoto: { paleta: PALETA_DE_RECUO, avatar: null, familia: "sans-serif", familiaDisplay: "Sora" },
    comFotoELogo: { paleta: { ...PALETA_DE_RECUO, texto: "#000" }, avatar: img, logo: img, familia: "sans-serif", familiaDisplay: "Sora" },
    logoSemTamanho: { paleta: PALETA_DE_RECUO, avatar: null, logo: {} as CanvasImageSource, familia: "a", familiaDisplay: "b" },
  };
  for (const [nr, r] of Object.entries(recursos))
    for (const comRoundRect of [true, false])
      for (const [s, ac] of [
        [1, false],
        [5.05, false],
        [6, true],
      ] as const)
        it(`${nr} / roundRect ${comRoundRect} / ${s}s / alto contraste ${ac}`, () => {
          const { ctx, log } = contextoGravador(comRoundRect);
          pintarOverlay({ ctx: ctx as never, recursos: r }, layoutDoOverlay({ largura: 1280, altura: 720 }, { estado: estadoDoOverlay(s, base), dados: base, opcoes: opcoes({}, ac) }));
          expect(resumo(log)).toMatchSnapshot();
        });

  it("por extenso: a pintura do fim com foto, logo e sem roundRect", () => {
    const { ctx, log } = contextoGravador(false);
    pintarOverlay({ ctx: ctx as never, recursos: recursos.comFotoELogo }, layoutDoOverlay({ largura: 1280, altura: 720 }, { estado: estadoDoOverlay(6, base), dados: base, opcoes: opcoes() }));
    expect(log).toMatchSnapshot();
  });

  it("medidorDe: mede pelo contexto, guarda no cache e esvazia passado o limite", () => {
    const { ctx, log } = contextoGravador(true);
    const m = medidorDe(ctx as never, { familia: "f", familiaDisplay: "d" });
    const fonte = { px: 10, peso: 400 };
    const a = m("abc", fonte);
    const b = m("abc", fonte);
    const c = m("abc", { ...fonte, display: true });
    expect([a, b, c]).toEqual([3 * 7.25 + "400 10.0px f".length, a, 3 * 7.25 + "400 10.0px d".length]);
    expect(log.filter((x) => (x as unknown[])[0] === "=font")).toHaveLength(2);
    for (let i = 0; i < 2002; i++) m(`t${i}`, fonte);
    const antes = log.length;
    m("abc", fonte); // o cache foi esvaziado ao passar de 2000: mede de novo
    expect(log.length).toBe(antes + 1);
  });
});

describe("caracterização do quadro da exportação (criarDesenhista)", () => {
  const img = { width: 200, height: 100 } as unknown as CanvasImageSource;
  for (const altoContraste of [false, true])
    for (const [l, a] of [
      [1280, 720],
      [720, 1280],
    ] as const)
      it(`${l}x${a} / alto contraste ${altoContraste}: imagem do vídeo e overlay de cada instante, sem "ao vivo"`, () => {
        const { ctx, log } = contextoGravador(true);
        const tela = { canvas: {} as OffscreenCanvas, ctx: ctx as never, largura: l, altura: a };
        const desenho = { dados: { ...base, aoVivo: true }, prefs: overlayPadrao(), textos, paleta: PALETA_DE_RECUO, avatar: null, logo: img, altoContraste };
        const desenhar = criarDesenhista(tela, desenho);
        for (const s of instantes) desenhar(img, s);
        expect(resumo(log)).toMatchSnapshot();
        expect(log.slice(0, 2)).toEqual([["=globalAlpha", 1], ["drawImage", "<img>", 0, 0, l, a]]);
      });
});
