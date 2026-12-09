import { describe, expect, it } from "vitest";
import { centesimosDe, deveAtualizar } from "../src/lib/video/aoVivo";
import { ligarLacoDoCronometro, proximoAlvoMs, usaTemporizador, type RelogioDoLaco } from "../src/lib/video/lacoAoVivo";

// A7: o laço do overlay ao vivo acorda só quando a taxa pede (temporizador numa grade de 1000/taxaHz) e não a cada vsync. Relógio falso: o tempo só anda
// quando o teste manda; os quadros da tela caem a cada 1000/vsyncHz ms e o temporizador pode atrasar (`atraso`).

type Agendado = { t: number; fn: () => void; id: number };

class RelogioFalso implements RelogioDoLaco {
  t = 0;
  private fila: Agendado[] = [];
  private proximoId = 1;
  esperas = 0;
  quadros = 0;
  constructor(private vsyncHz: number, private atraso: (n: number) => number = () => 0) {}
  agora = () => this.t;
  private pôr(t: number, fn: () => void) {
    const id = this.proximoId++;
    this.fila.push({ t, fn, id });
    return id;
  }
  esperar = (fn: () => void, ms: number) => this.pôr(this.t + ms + this.atraso(this.esperas++), fn);
  quadro = (fn: () => void) => {
    this.quadros++;
    const periodo = 1000 / this.vsyncHz;
    return this.pôr((Math.floor(this.t / periodo + 1e-9) + 1) * periodo, fn);
  };
  cancelarEspera = (id: unknown) => void (this.fila = this.fila.filter((a) => a.id !== id));
  cancelarQuadro = this.cancelarEspera;
  avancar(ate: number) {
    for (;;) {
      const prox = this.fila.reduce<Agendado | null>((m, a) => (!m || a.t < m.t ? a : m), null);
      if (!prox || prox.t > ate) break;
      this.fila = this.fila.filter((a) => a !== prox);
      this.t = prox.t;
      prox.fn();
    }
    this.t = ate;
  }
}

/** O cronômetro andando com o relógio (o áudio da escuta = o relógio da tela, apito no 0): conta as leituras e guarda o que foi mostrado e quando. */
function cenario(relogio: RelogioFalso) {
  const r = { leituras: 0, mostrados: [] as { t: number; s: number }[] };
  const ler = () => (r.leituras++, relogio.t / 1000);
  const mostrar = (s: number) => void r.mostrados.push({ t: relogio.t, s });
  return { r, ler, mostrar };
}

/** O laço de antes do A7 (requestAnimationFrame a cada vsync, decidindo com deveAtualizar), como referência. */
function lacoAntigo(relogio: RelogioFalso, l: { ler: () => number; mostrar: (s: number) => void; taxaHz: number }) {
  let ultimoCs = centesimosDe(0);
  let ultimoTs = relogio.agora();
  const quadro = () => {
    const novo = l.ler();
    const cs = centesimosDe(novo);
    const agora = relogio.agora();
    if (deveAtualizar({ ultimoMostradoCs: ultimoCs, novoCs: cs, ultimoTs, agoraTs: agora, taxaHz: l.taxaHz })) {
      l.mostrar(novo);
      ultimoCs = cs;
      ultimoTs = agora;
    }
    relogio.quadro(quadro);
  };
  relogio.quadro(quadro);
}

describe("usaTemporizador", () => {
  it("abaixo de 60 Hz, temporizador; a 60 Hz ou sem taxa válida, o vsync", () => {
    expect(usaTemporizador(10)).toBe(true);
    expect(usaTemporizador(30)).toBe(true);
    expect(usaTemporizador(60)).toBe(false);
    expect(usaTemporizador(0)).toBe(false);
    expect(usaTemporizador(Number.NaN)).toBe(false);
  });
});

describe("proximoAlvoMs", () => {
  it("o primeiro ponto da grade DEPOIS de agora, sem acumular o atraso", () => {
    expect(proximoAlvoMs({ inicioTs: 1000, agoraTs: 1000, taxaHz: 10, adiado: false, liberaTs: 0 })).toBe(1100);
    expect(proximoAlvoMs({ inicioTs: 1000, agoraTs: 1104, taxaHz: 10, adiado: false, liberaTs: 0 })).toBe(1200); // acordou 4 ms tarde: volta à grade
    expect(proximoAlvoMs({ inicioTs: 1000, agoraTs: 1250, taxaHz: 10, adiado: false, liberaTs: 0 })).toBe(1300); // perdeu um ponto: não tenta recuperar
  });
  it("adiado (a acordada anterior atrasou e a folga recusou): o fim da folga, não o ponto seguinte", () => {
    expect(proximoAlvoMs({ inicioTs: 0, agoraTs: 200, taxaHz: 10, adiado: true, liberaTs: 205 })).toBe(205);
    expect(proximoAlvoMs({ inicioTs: 0, agoraTs: 210, taxaHz: 10, adiado: true, liberaTs: 205 })).toBe(300); // folga já passou: grade
  });
});

describe("ligarLacoDoCronometro: acordadas", () => {
  it("10 Hz numa tela de 120 Hz: ~10 leituras por segundo (antes, uma por vsync: 120)", () => {
    const novo = new RelogioFalso(120);
    const a = cenario(novo);
    ligarLacoDoCronometro({ ler: a.ler, mostrar: a.mostrar, inicialS: 0, taxaHz: 10 }, novo);
    novo.avancar(1001.5);
    const antigo = new RelogioFalso(120);
    const b = cenario(antigo);
    lacoAntigo(antigo, { ler: b.ler, mostrar: b.mostrar, taxaHz: 10 });
    antigo.avancar(1001.5);
    expect(a.r.leituras).toBe(10);
    expect(novo.quadros).toBe(0);
    expect(b.r.leituras).toBe(120);
    expect(a.r.mostrados).toHaveLength(10); // cada acordada é uma atualização útil
  });
  it("30 Hz numa tela de 90 Hz: 30 leituras por segundo, 30 atualizações", () => {
    const relogio = new RelogioFalso(90);
    const a = cenario(relogio);
    ligarLacoDoCronometro({ ler: a.ler, mostrar: a.mostrar, inicialS: 0, taxaHz: 30 }, relogio);
    relogio.avancar(1001.5);
    expect(a.r.leituras).toBe(30);
    expect(a.r.mostrados).toHaveLength(30);
  });
  it("60 Hz: segue o vsync como antes (uma leitura por quadro)", () => {
    const relogio = new RelogioFalso(60);
    const a = cenario(relogio);
    ligarLacoDoCronometro({ ler: a.ler, mostrar: a.mostrar, inicialS: 0, taxaHz: 60 }, relogio);
    relogio.avancar(1001.5);
    expect(relogio.esperas).toBe(0);
    expect(a.r.leituras).toBe(60);
  });
  it("STAND BY parado (-1): nada mostrado e nenhuma acordada além da grade", () => {
    const relogio = new RelogioFalso(120);
    let leituras = 0;
    const mostrados: number[] = [];
    ligarLacoDoCronometro({ ler: () => (leituras++, -1), mostrar: (s) => void mostrados.push(s), inicialS: -1, taxaHz: 10 }, relogio);
    relogio.avancar(1001.5);
    expect(mostrados).toEqual([]);
    expect(leituras).toBe(10);
  });
  it("desligado, não lê mais nada", () => {
    const relogio = new RelogioFalso(120);
    const a = cenario(relogio);
    const desligar = ligarLacoDoCronometro({ ler: a.ler, mostrar: a.mostrar, inicialS: 0, taxaHz: 10 }, relogio);
    relogio.avancar(250);
    desligar();
    relogio.avancar(2001.5);
    expect(a.r.leituras).toBe(2);
  });
  it("o primeiro desenho não espera: o laço não mostra nada no ato (o inicial já está na tela) e a primeira atualização vem um passo depois", () => {
    const relogio = new RelogioFalso(120);
    const a = cenario(relogio);
    ligarLacoDoCronometro({ ler: a.ler, mostrar: a.mostrar, inicialS: 0, taxaHz: 10 }, relogio);
    expect(a.r.leituras).toBe(0);
    relogio.avancar(100);
    expect(a.r.mostrados).toEqual([{ t: 100, s: 0.1 }]);
  });
});

describe("ligarLacoDoCronometro: o que é mostrado (caracterização)", () => {
  for (const taxaHz of [10, 30]) {
    // O temporizador arredonda a espera para cima (nunca acorda antes do ponto da grade): o instante bate com o quadro antigo a menos de 1 ms, e o valor é o mesmo.
    it(`numa tela de 60 Hz a ${taxaHz} Hz, os mesmos valores nos mesmos instantes (±1 ms) que o laço antigo`, () => {
      const novo = new RelogioFalso(60);
      const a = cenario(novo);
      ligarLacoDoCronometro({ ler: a.ler, mostrar: a.mostrar, inicialS: 0, taxaHz }, novo);
      novo.avancar(2001.5);
      const antigo = new RelogioFalso(60);
      const b = cenario(antigo);
      lacoAntigo(antigo, { ler: b.ler, mostrar: b.mostrar, taxaHz });
      antigo.avancar(2001.5);
      const cs = (m: { t: number; s: number }[]) => m.map((x) => centesimosDe(x.s));
      expect(cs(a.r.mostrados)).toEqual(cs(b.r.mostrados));
      expect(a.r.mostrados).toHaveLength(2 * taxaHz);
      a.r.mostrados.forEach((m, i) => expect(Math.abs(m.t - b.r.mostrados[i].t)).toBeLessThan(1));
    });
  }
  it("cada valor mostrado é o tempo lido naquele instante (nada inventado nem atrasado)", () => {
    const relogio = new RelogioFalso(120, (n) => (n % 3) * 2);
    const a = cenario(relogio);
    ligarLacoDoCronometro({ ler: a.ler, mostrar: a.mostrar, inicialS: 0, taxaHz: 10 }, relogio);
    relogio.avancar(1001.5);
    for (const m of a.r.mostrados) expect(m.s).toBe(m.t / 1000);
  });
  it("uma acordada atrasada não faz perder a seguinte: a folga a adia só até o fim dela, e a grade retoma", () => {
    // A 30 Hz (passo 33,3 ms, folga 28,3 ms): a 1ª acordada atrasa 8 ms (42), a 2ª no horário (67) cairia antes da folga (70,3).
    const relogio = new RelogioFalso(120, (n) => (n === 0 ? 8 : 0));
    const a = cenario(relogio);
    ligarLacoDoCronometro({ ler: a.ler, mostrar: a.mostrar, inicialS: 0, taxaHz: 30 }, relogio);
    relogio.avancar(1001.5);
    const intervalos = a.r.mostrados.slice(1).map((m, i) => m.t - a.r.mostrados[i].t);
    expect(Math.max(...intervalos)).toBeLessThan(42);
    expect(a.r.mostrados.length).toBeGreaterThanOrEqual(29);
  });
});
