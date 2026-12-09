// Os sinais sintéticos da caracterização do detector (tests/detector-caracterizacao.test.ts): ruído de fundo fixo e tiros, ecos, apitos e voz
// somados nele. Qualquer mudança aqui muda a entrada do detector e, com ela, os snapshots: as contas e a ordem delas são as de sempre.

export function ruidoFixo(semente: number) {
  let s = semente >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff - 0.5;
  };
}

export type Som =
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

/** A gravação inteira: taxa (Hz), duração (s), amplitude do ruído de fundo e a semente dele. */
export type Cena = { taxa: number; duracao: number; fundo: number; semente?: number };

/** O sinal em montagem e a taxa dele, para os sons se somarem nele. */
type Fita = { x: Float32Array; taxa: number };
/** Um tiro: começa na amostra `ini`, com um estalo forte e uma cauda (fração do nível), e ruído próprio da semente `sem`. */
type Tiro = { ini: number; nivel: number; cauda: number; sem: number };

const amostras = (f: Fita, s: number) => Math.round(s * f.taxa);

function somarTiro(f: Fita, p: Tiro): void {
  const rr = ruidoFixo(p.sem);
  for (let i = 0; i < amostras(f, 1) && p.ini + i < f.x.length; i++) {
    const t = i / f.taxa;
    f.x[p.ini + i] += (p.nivel * Math.exp(-t / 0.015) + p.cauda * p.nivel * Math.exp(-t / 0.25)) * 2 * rr();
  }
}

function somarApito(f: Fita, ini: number, s: Extract<Som, { tipo: "apito" }>): void {
  for (let i = 0; i < amostras(f, s.dur) && ini + i < f.x.length; i++) {
    const rampa = s.rampa > 0 ? Math.min(1, i / amostras(f, s.rampa)) : 1;
    f.x[ini + i] += s.nivel * rampa * Math.sin((2 * Math.PI * s.hz * i) / f.taxa);
  }
}

/** "Voz": soma de harmônicos de 180 Hz com vibrato, sem tom fixo de apito. */
function somarVoz(f: Fita, ini: number, s: Extract<Som, { tipo: "voz" }>): void {
  for (let i = 0; i < amostras(f, s.dur) && ini + i < f.x.length; i++) {
    const t = i / f.taxa;
    const fr = 180 + 15 * Math.sin(2 * Math.PI * 5 * t);
    let v = 0;
    for (let h = 1; h <= 6; h++) v += Math.sin(2 * Math.PI * fr * h * t) / h;
    f.x[ini + i] += s.nivel * 0.4 * v * Math.min(1, t / 0.03);
  }
}

function somar(f: Fita, s: Som): void {
  const ini = amostras(f, s.t);
  if (s.tipo === "tiro") return somarTiro(f, { ini, nivel: s.nivel, cauda: s.cauda ?? 0.12, sem: ini + 3 });
  if (s.tipo === "apito") return somarApito(f, ini, s);
  if (s.tipo === "voz") return somarVoz(f, ini, s);
  somarTiro(f, { ini, nivel: s.nivel, cauda: 0.12, sem: ini + 5 });
  somarTiro(f, { ini: ini + amostras(f, s.atraso), nivel: s.nivel * 0.4, cauda: 0.3, sem: ini + 9 });
}

/** O ruído de fundo da cena com os sons somados, na ordem dada. */
export function sinal(cena: Cena, sons: Som[]): Float32Array {
  const f: Fita = { x: new Float32Array(Math.round(cena.duracao * cena.taxa)), taxa: cena.taxa };
  const r = ruidoFixo(cena.semente ?? 11);
  for (let i = 0; i < f.x.length; i++) f.x[i] = cena.fundo * 2 * r();
  for (const s of sons) somar(f, s);
  return f.x;
}
