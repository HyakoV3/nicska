import { describe, expect, it } from "vitest";
import { Detector, analisar, fracaoDeTom, pisoDeNivel, temposEmMs, type Evento, type OpcoesDetector } from "../src/lib/detector";

// Teste de CARACTERIZAÇÃO do detector: grava a saída EXATA de hoje (amostra de cada evento, ordem, frações de tom com todos os dígitos) para sinais
// sintéticos variados. Não diz se a saída está certa (isso é o detector.test.ts e o apito.test.ts); diz que uma refatoração não mudou nada. Se este
// teste falhar depois de uma mudança que NÃO devia mexer na detecção, a mudança está errada; só se atualiza o snapshot quando a mudança de
// precisão é proposital e medida.

function ruidoFixo(semente: number) {
  let s = semente >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff - 0.5;
  };
}

type Som =
  | { tipo: "tiro"; t: number; nivel: number; cauda?: number }
  | { tipo: "eco"; t: number; nivel: number; atraso: number }
  | {
      tipo: "apito";
      t: number;
      nivel: number;
      dur: number;
      hz: number;
      rampa: number;
    }
  | { tipo: "voz"; t: number; nivel: number; dur: number };

function sinal(taxa: number, duracao: number, fundo: number, sons: Som[], semente = 11): Float32Array {
  const a = (s: number) => Math.round(s * taxa);
  const x = new Float32Array(a(duracao));
  const r = ruidoFixo(semente);
  for (let i = 0; i < x.length; i++) x[i] = fundo * 2 * r();
  const tiro = (ini: number, nivel: number, cauda: number, sem: number) => {
    const rr = ruidoFixo(sem);
    for (let i = 0; i < a(1) && ini + i < x.length; i++) {
      const t = i / taxa;
      x[ini + i] += (nivel * Math.exp(-t / 0.015) + cauda * nivel * Math.exp(-t / 0.25)) * 2 * rr();
    }
  };
  for (const s of sons) {
    const ini = a(s.t);
    if (s.tipo === "tiro") tiro(ini, s.nivel, s.cauda ?? 0.12, ini + 3);
    else if (s.tipo === "eco") {
      tiro(ini, s.nivel, 0.12, ini + 5);
      tiro(ini + a(s.atraso), s.nivel * 0.4, 0.3, ini + 9);
    } else if (s.tipo === "apito") {
      for (let i = 0; i < a(s.dur) && ini + i < x.length; i++) {
        const rampa = s.rampa > 0 ? Math.min(1, i / a(s.rampa)) : 1;
        x[ini + i] += s.nivel * rampa * Math.sin((2 * Math.PI * s.hz * i) / taxa);
      }
    } else {
      // "voz": soma de harmônicos de 180 Hz com vibrato, sem tom fixo de apito
      for (let i = 0; i < a(s.dur) && ini + i < x.length; i++) {
        const t = i / taxa;
        const f = 180 + 15 * Math.sin(2 * Math.PI * 5 * t);
        let v = 0;
        for (let h = 1; h <= 6; h++) v += Math.sin(2 * Math.PI * f * h * t) / h;
        x[ini + i] += s.nivel * 0.4 * v * Math.min(1, t / 0.03);
      }
    }
  }
  return x;
}

type Caso = {
  nome: string;
  taxa: number;
  x: () => Float32Array;
  opcoes?: Partial<OpcoesDetector>;
};

const C48 = 48000;
const casos: Caso[] = [
  { nome: "silêncio absoluto", taxa: C48, x: () => new Float32Array(C48 * 2) },
  { nome: "só ruído de fundo", taxa: C48, x: () => sinal(C48, 3, 0.01, []) },
  {
    nome: "ruído alto (perto do piso)",
    taxa: C48,
    x: () => sinal(C48, 3, 0.09, []),
  },
  {
    nome: "apito e cinco tiros",
    taxa: C48,
    x: () =>
      sinal(C48, 6, 0.002, [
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
      sinal(C48, 4, 0.003, [
        { tipo: "apito", t: 0.4, nivel: 0.5, dur: 0.6, hz: 2700, rampa: 0.15 },
        { tipo: "tiro", t: 1.5, nivel: 0.7 },
        { tipo: "tiro", t: 1.75, nivel: 0.7 },
      ]),
  },
  {
    nome: "apito fora da frequência (3200 Hz) e tiros",
    taxa: C48,
    x: () =>
      sinal(C48, 3, 0.002, [
        { tipo: "apito", t: 0.3, nivel: 0.6, dur: 0.4, hz: 3200, rampa: 0.002 },
        { tipo: "tiro", t: 1.2, nivel: 0.7 },
      ]),
  },
  {
    nome: "tiros com eco do estande",
    taxa: C48,
    x: () =>
      sinal(C48, 4, 0.004, [
        { tipo: "eco", t: 0.5, nivel: 0.8, atraso: 0.09 },
        { tipo: "eco", t: 1.4, nivel: 0.7, atraso: 0.15 },
        { tipo: "eco", t: 2.6, nivel: 0.9, atraso: 0.05 },
      ]),
  },
  {
    nome: "tiros colados (tempo morto) e cauda longa",
    taxa: C48,
    x: () =>
      sinal(C48, 3, 0.002, [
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
      sinal(C48, 4, 0.002, [
        { tipo: "voz", t: 0.3, nivel: 0.5, dur: 0.8 },
        { tipo: "apito", t: 1.6, nivel: 0.5, dur: 0.5, hz: 2700, rampa: 0.002 },
        { tipo: "tiro", t: 2.5, nivel: 0.7 },
      ]),
  },
  {
    nome: "dois apitos (só o primeiro vale) e tiro sobre o segundo",
    taxa: C48,
    x: () =>
      sinal(C48, 4, 0.002, [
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
      sinal(C48, 3, 0.002, [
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
      sinal(C48, 4, 0.003, [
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
      sinal(C48, 3, 0.002, [
        { tipo: "tiro", t: 0.5, nivel: 0.1 },
        { tipo: "tiro", t: 1.2, nivel: 0.9 },
      ]),
  },
  {
    nome: "44,1 kHz",
    taxa: 44100,
    x: () =>
      sinal(44100, 4, 0.003, [
        { tipo: "apito", t: 0.4, nivel: 0.6, dur: 0.5, hz: 2700, rampa: 0.002 },
        { tipo: "tiro", t: 1.5, nivel: 0.7 },
        { tipo: "eco", t: 2.2, nivel: 0.6, atraso: 0.1 },
      ]),
  },
  {
    nome: "16 kHz",
    taxa: 16000,
    x: () =>
      sinal(16000, 3, 0.003, [
        { tipo: "apito", t: 0.4, nivel: 0.6, dur: 0.5, hz: 2700, rampa: 0.05 },
        { tipo: "tiro", t: 1.5, nivel: 0.7 },
      ]),
  },
  {
    nome: "saturado (clipping)",
    taxa: C48,
    x: () => {
      const y = sinal(C48, 2, 0.002, [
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
function emBlocos(x: Float32Array, taxa: number, tam: number, opcoes?: Partial<OpcoesDetector>): Evento[] {
  const d = new Detector(taxa, opcoes);
  const ev: Evento[] = [];
  for (let i = 0; i < x.length; i += tam) ev.push(...d.processar(x.subarray(i, Math.min(x.length, i + tam))));
  return ev;
}

describe("caracterização do detector (saída exata congelada)", () => {
  for (const c of casos) {
    it(c.nome, () => {
      const x = c.x();
      const r = analisar(x, c.taxa, c.opcoes);
      const blocos128 = emBlocos(x, c.taxa, 128, c.opcoes);
      // o tamanho do bloco não pode mudar nada
      for (const tam of [1, 37, 4096]) expect(emBlocos(x, c.taxa, tam, c.opcoes)).toEqual(blocos128);
      expect({
        resultado: r,
        eventos: blocos128,
        tempos: temposEmMs(r, { taxa: c.taxa, inicioEstimadoAmostra: Math.round(c.taxa * 0.3) }),
      }).toMatchSnapshot();
    });
  }

  it("janela do apito: apito fora dela reabre a procura", () => {
    const x = sinal(C48, 5, 0.002, [
      { tipo: "apito", t: 0.3, nivel: 0.6, dur: 0.4, hz: 2700, rampa: 0.002 },
      { tipo: "apito", t: 2.0, nivel: 0.6, dur: 0.4, hz: 2700, rampa: 0.002 },
      { tipo: "tiro", t: 3.0, nivel: 0.7 },
      { tipo: "tiro", t: 3.4, nivel: 0.7 },
    ]);
    const lento = sinal(C48, 5, 0.002, [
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
    const x = sinal(C48, 4, 0.002, [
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
    const x = sinal(C48, 1, 0.01, [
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
