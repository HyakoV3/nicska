import { describe, expect, it } from "vitest";
import { Detector, analisar, fracaoDeTom, pisoDeNivel, temposEmMs, type Evento, type OpcoesDetector } from "../src/lib/detector";
import { sinal } from "./detectorSinais";

// Teste de CARACTERIZAÇÃO do detector: grava a saída EXATA de hoje (amostra de cada evento, ordem, frações de tom com todos os dígitos) para sinais
// sintéticos variados. Não diz se a saída está certa (isso é o detector.test.ts e o apito.test.ts); diz que uma refatoração não mudou nada. Se este
// teste falhar depois de uma mudança que NÃO devia mexer na detecção, a mudança está errada; só se atualiza o snapshot quando a mudança de
// precisão é proposital e medida.

type Caso = {
  nome: string;
  taxa: number;
  x: () => Float32Array;
  opcoes?: Partial<OpcoesDetector>;
};

const C48 = 48000;
const casos: Caso[] = [
  { nome: "silêncio absoluto", taxa: C48, x: () => new Float32Array(C48 * 2) },
  { nome: "só ruído de fundo", taxa: C48, x: () => sinal({ taxa: C48, duracao: 3, fundo: 0.01 }, []) },
  {
    nome: "ruído alto (perto do piso)",
    taxa: C48,
    x: () => sinal({ taxa: C48, duracao: 3, fundo: 0.09 }, []),
  },
  {
    nome: "apito e cinco tiros",
    taxa: C48,
    x: () =>
      sinal({ taxa: C48, duracao: 6, fundo: 0.002 }, [
        { tipo: "apito", t: 0.5, nivel: 0.6, dur: 0.5, hz: 2700, rampa: 0.002 },
        { tipo: "tiro", t: 1.8, nivel: 0.7 },
        { tipo: "tiro", t: 2.15, nivel: 0.6 },
        { tipo: "tiro", t: 2.4, nivel: 0.8 },
        { tipo: "tiro", t: 3.3, nivel: 0.3 },
        { tipo: "tiro", t: 3.42, nivel: 0.5 },
      ]),
  },
  {
    nome: "apito que sobe devagar (pelo tom) e tiros",
    taxa: C48,
    x: () =>
      sinal({ taxa: C48, duracao: 4, fundo: 0.003 }, [
        { tipo: "apito", t: 0.4, nivel: 0.5, dur: 0.6, hz: 2700, rampa: 0.15 },
        { tipo: "tiro", t: 1.5, nivel: 0.7 },
        { tipo: "tiro", t: 1.75, nivel: 0.7 },
      ]),
  },
  {
    nome: "apito fora da frequência (3200 Hz) e tiros",
    taxa: C48,
    x: () =>
      sinal({ taxa: C48, duracao: 3, fundo: 0.002 }, [
        { tipo: "apito", t: 0.3, nivel: 0.6, dur: 0.4, hz: 3200, rampa: 0.002 },
        { tipo: "tiro", t: 1.2, nivel: 0.7 },
      ]),
  },
  {
    nome: "tiros com eco do estande",
    taxa: C48,
    x: () =>
      sinal({ taxa: C48, duracao: 4, fundo: 0.004 }, [
        { tipo: "eco", t: 0.5, nivel: 0.8, atraso: 0.09 },
        { tipo: "eco", t: 1.4, nivel: 0.7, atraso: 0.15 },
        { tipo: "eco", t: 2.6, nivel: 0.9, atraso: 0.05 },
      ]),
  },
  {
    nome: "tiros colados (tempo morto) e cauda longa",
    taxa: C48,
    x: () =>
      sinal({ taxa: C48, duracao: 3, fundo: 0.002 }, [
        { tipo: "tiro", t: 0.5, nivel: 0.8, cauda: 0.4 },
        { tipo: "tiro", t: 0.55, nivel: 0.8, cauda: 0.4 },
        { tipo: "tiro", t: 0.59, nivel: 0.8, cauda: 0.4 },
        { tipo: "tiro", t: 0.7, nivel: 0.8, cauda: 0.4 },
        { tipo: "tiro", t: 1.6, nivel: 0.05 },
      ]),
  },
  {
    nome: "voz e apito depois",
    taxa: C48,
    x: () =>
      sinal({ taxa: C48, duracao: 4, fundo: 0.002 }, [
        { tipo: "voz", t: 0.3, nivel: 0.5, dur: 0.8 },
        { tipo: "apito", t: 1.6, nivel: 0.5, dur: 0.5, hz: 2700, rampa: 0.002 },
        { tipo: "tiro", t: 2.5, nivel: 0.7 },
      ]),
  },
  {
    nome: "dois apitos (só o primeiro vale) e tiro sobre o segundo",
    taxa: C48,
    x: () =>
      sinal({ taxa: C48, duracao: 4, fundo: 0.002 }, [
        { tipo: "apito", t: 0.3, nivel: 0.6, dur: 0.4, hz: 2700, rampa: 0.002 },
        { tipo: "apito", t: 1.5, nivel: 0.6, dur: 0.4, hz: 2700, rampa: 0.002 },
        { tipo: "tiro", t: 1.6, nivel: 0.7 },
        { tipo: "tiro", t: 2.5, nivel: 0.7 },
      ]),
  },
  {
    nome: "sem esperar apito",
    taxa: C48,
    opcoes: { esperarApito: false },
    x: () =>
      sinal({ taxa: C48, duracao: 3, fundo: 0.002 }, [
        { tipo: "apito", t: 0.3, nivel: 0.6, dur: 0.4, hz: 2700, rampa: 0.002 },
        { tipo: "tiro", t: 1.2, nivel: 0.7 },
        { tipo: "tiro", t: 1.9, nivel: 0.4 },
      ]),
  },
  {
    nome: "sensibilidade alta, tempo morto longo, apito a 3000 Hz",
    taxa: C48,
    opcoes: { sensibilidade: 0.95, tempoMortoMs: 200, frequenciaApito: 3000 },
    x: () =>
      sinal({ taxa: C48, duracao: 4, fundo: 0.003 }, [
        { tipo: "apito", t: 0.3, nivel: 0.3, dur: 0.5, hz: 3000, rampa: 0.01 },
        { tipo: "tiro", t: 1.2, nivel: 0.1 },
        { tipo: "tiro", t: 1.35, nivel: 0.2 },
        { tipo: "tiro", t: 1.7, nivel: 0.05 },
      ]),
  },
  {
    nome: "sensibilidade baixa",
    taxa: C48,
    opcoes: { sensibilidade: 0.1 },
    x: () =>
      sinal({ taxa: C48, duracao: 3, fundo: 0.002 }, [
        { tipo: "tiro", t: 0.5, nivel: 0.1 },
        { tipo: "tiro", t: 1.2, nivel: 0.9 },
      ]),
  },
  {
    nome: "44,1 kHz",
    taxa: 44100,
    x: () =>
      sinal({ taxa: 44100, duracao: 4, fundo: 0.003 }, [
        { tipo: "apito", t: 0.4, nivel: 0.6, dur: 0.5, hz: 2700, rampa: 0.002 },
        { tipo: "tiro", t: 1.5, nivel: 0.7 },
        { tipo: "eco", t: 2.2, nivel: 0.6, atraso: 0.1 },
      ]),
  },
  {
    nome: "16 kHz",
    taxa: 16000,
    x: () =>
      sinal({ taxa: 16000, duracao: 3, fundo: 0.003 }, [
        { tipo: "apito", t: 0.4, nivel: 0.6, dur: 0.5, hz: 2700, rampa: 0.05 },
        { tipo: "tiro", t: 1.5, nivel: 0.7 },
      ]),
  },
  {
    nome: "saturado (clipping)",
    taxa: C48,
    x: () => {
      const y = sinal({ taxa: C48, duracao: 2, fundo: 0.002 }, [
        { tipo: "apito", t: 0.2, nivel: 1.5, dur: 0.3, hz: 2700, rampa: 0.002 },
        { tipo: "tiro", t: 0.9, nivel: 3 },
        { tipo: "tiro", t: 1.3, nivel: 3 },
      ]);
      for (let i = 0; i < y.length; i++) y[i] = Math.max(-1, Math.min(1, y[i]));
      return y;
    },
  },
];

/** Roda o `Detector` direto, em blocos de `tam` amostras, e devolve os eventos em ordem. */
function emBlocos(g: { x: Float32Array; taxa: number; opcoes?: Partial<OpcoesDetector> }, tam: number): Evento[] {
  const { x, taxa, opcoes } = g;
  const d = new Detector(taxa, opcoes);
  const ev: Evento[] = [];
  for (let i = 0; i < x.length; i += tam) ev.push(...d.processar(x.subarray(i, Math.min(x.length, i + tam))));
  return ev;
}

describe("caracterização do detector (saída exata congelada)", () => {
  for (const c of casos) {
    it(c.nome, () => {
      const x = c.x();
      const gravacao = { x, taxa: c.taxa, opcoes: c.opcoes };
      const r = analisar(x, c.taxa, c.opcoes);
      const blocos128 = emBlocos(gravacao, 128);
      // o tamanho do bloco não pode mudar nada
      for (const tam of [1, 37, 4096]) expect(emBlocos(gravacao, tam)).toEqual(blocos128);
      expect({
        resultado: r,
        eventos: blocos128,
        tempos: temposEmMs(r, { taxa: c.taxa, inicioEstimadoAmostra: Math.round(c.taxa * 0.3) }),
      }).toMatchSnapshot();
    });
  }

  it("janela do apito: apito fora dela reabre a procura", () => {
    const x = sinal({ taxa: C48, duracao: 5, fundo: 0.002 }, [
      { tipo: "apito", t: 0.3, nivel: 0.6, dur: 0.4, hz: 2700, rampa: 0.002 },
      { tipo: "apito", t: 2.0, nivel: 0.6, dur: 0.4, hz: 2700, rampa: 0.002 },
      { tipo: "tiro", t: 3.0, nivel: 0.7 },
      { tipo: "tiro", t: 3.4, nivel: 0.7 },
    ]);
    const lento = sinal({ taxa: C48, duracao: 5, fundo: 0.002 }, [
      { tipo: "apito", t: 0.3, nivel: 0.5, dur: 0.6, hz: 2700, rampa: 0.2 },
      { tipo: "apito", t: 2.0, nivel: 0.5, dur: 0.6, hz: 2700, rampa: 0.2 },
      { tipo: "tiro", t: 3.0, nivel: 0.7 },
    ]);
    expect({
      dentro: analisar(x, C48, {}, { iniS: 0, fimS: 1 }),
      fora: analisar(x, C48, {}, { iniS: 1.5, fimS: 2.5 }),
      nenhuma: analisar(x, C48, {}, { iniS: 4, fimS: 4.5 }),
      lentoFora: analisar(lento, C48, {}, { iniS: 1.5, fimS: 2.6 }),
    }).toMatchSnapshot();
  });

  it("reabrirApito no meio de um tom: só um tom novo vale", () => {
    const x = sinal({ taxa: C48, duracao: 4, fundo: 0.002 }, [
      { tipo: "apito", t: 0.3, nivel: 0.6, dur: 0.8, hz: 2700, rampa: 0.002 },
      { tipo: "apito", t: 2.0, nivel: 0.6, dur: 0.4, hz: 2700, rampa: 0.1 },
      { tipo: "tiro", t: 3.0, nivel: 0.7 },
    ]);
    const d = new Detector(C48);
    const ev: (Evento & { vistas: number })[] = [];
    for (let i = 0; i < x.length; i += 128) {
      for (const e of d.processar(x.subarray(i, i + 128))) {
        ev.push({ ...e, vistas: d.amostrasVistas });
        if (e.tipo === "apito" && ev.filter((v) => v.tipo === "apito").length === 1) d.reabrirApito();
      }
    }
    expect(ev).toMatchSnapshot();
  });

  it("fracaoDeTom: valores exatos", () => {
    const x = sinal({ taxa: C48, duracao: 1, fundo: 0.01 }, [
      { tipo: "apito", t: 0.1, nivel: 0.5, dur: 0.3, hz: 2700, rampa: 0.01 },
      { tipo: "tiro", t: 0.6, nivel: 0.7 },
    ]);
    const valores: number[] = [];
    for (const hz of [2700, 2650, 3000, 1000]) {
      for (const taxa of [48000, 44100]) {
        for (let ini = 0; ini + 960 <= x.length; ini += 4321) valores.push(fracaoDeTom({ x, ini, fim: ini + 960, frequencia: hz, taxa }));
      }
    }
    valores.push(
      fracaoDeTom({ x, ini: 10, fim: 10, frequencia: 2700, taxa: C48 }),
      fracaoDeTom({ x, ini: 10, fim: 5, frequencia: 2700, taxa: C48 }),
      fracaoDeTom({
        x: new Float32Array(100),
        ini: 0,
        fim: 100,
        frequencia: 2700,
        taxa: C48,
      }),
    );
    expect(valores).toMatchSnapshot();
  });

  it("pisoDeNivel: valores exatos", () => {
    expect([-1, 0, 0.1, 0.5, 0.6, 0.95, 1, 2, NaN, Infinity].map(pisoDeNivel)).toMatchSnapshot();
  });
});
