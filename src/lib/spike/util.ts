// SPIKE S1 (EXPERIMENTAL, descartável): pequenos auxiliares do navegador usados por mais de um passo.

/** Espera o evento `nome` em `alvo`; verdadeiro se veio, falso se passou `limiteMs` (ou veio `erro`). */
export function esperarEvento({ alvo, nome }: { alvo: EventTarget; nome: string }, limiteMs: number): Promise<boolean> {
  let entregar: (veio: boolean) => void = () => {};
  const espera = new Promise<boolean>((ok) => (entregar = ok));
  const aoVir = () => fim(true);
  const aoErro = () => fim(false);
  const timer = setTimeout(() => fim(false), limiteMs);
  function fim(veio: boolean): void {
    clearTimeout(timer);
    alvo.removeEventListener(nome, aoVir);
    alvo.removeEventListener("error", aoErro);
    entregar(veio);
  }
  alvo.addEventListener(nome, aoVir, { once: true });
  alvo.addEventListener("error", aoErro, { once: true });
  return espera;
}

/** Chama `aoSegundo(s)` a cada segundo (s = 1, 2, ...); depois da chamada de número `vezes` para e resolve. */
export function porSegundos(vezes: number, aoSegundo: (s: number) => void): Promise<void> {
  let s = 0;
  let terminar: () => void = () => {};
  const id = setInterval(() => {
    aoSegundo(++s);
    if (s < vezes) return;
    clearInterval(id);
    terminar();
  }, 1000);
  return new Promise((ok) => (terminar = ok));
}

export const dormir = (ms: number): Promise<void> => new Promise((ok) => setTimeout(ok, ms));

/** Uma cópia só com dados simples (sem funções nem Infinity), pronta para o JSON. */
export const simples = <T>(x: T): T => JSON.parse(JSON.stringify(x ?? null)) as T;

type ComMemoria = { memory?: { usedJSHeapSize: number } };

/** `performance.memory.usedJSHeapSize` (só o Chromium tem); nulo se não existe. */
export const memoriaJs = (): number | null => (performance as unknown as ComMemoria).memory?.usedJSHeapSize ?? null;

export type Bateria = { nivel: number; carregando: boolean } | null;

type LeituraDaBateria = { level: number; charging: boolean };
type ComBateria = { getBattery?: () => Promise<LeituraDaBateria> };

/** O nível da bateria (0 a 1) se `navigator.getBattery` existe. A temperatura não tem API no navegador. */
export async function lerBateria(): Promise<Bateria> {
  const nav = navigator as unknown as ComBateria;
  if (!nav.getBattery) return null;
  let b: LeituraDaBateria;
  try {
    b = await nav.getBattery();
  } catch {
    return null;
  }
  return { nivel: b.level, carregando: b.charging };
}

/** Mede quanto tempo (ms) leva `f` e devolve com o resultado. */
export async function cronometrar<T>(f: () => Promise<T>): Promise<{ ms: number; valor: T }> {
  const t0 = performance.now();
  const valor = await f();
  return { ms: Math.round((performance.now() - t0) * 100) / 100, valor };
}
