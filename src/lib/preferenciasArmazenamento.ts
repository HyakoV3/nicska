// O apoio das preferências (preferencias.ts e vizinhas): ler e guardar um objeto no localStorage sem nunca lançar, e a marca de "já aconteceu uma vez".
// Falha de armazenamento ou JSON inválido vale o padrão de quem lê; ao guardar, vale só nesta sessão.

/** Um objeto lido do armazenamento, ainda sem conferir os campos. */
export type Guardado = Record<string, unknown>;

export const ehNumero = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

export const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** O objeto guardado em `chave`, ou nulo (ausente, JSON inválido, não é objeto, sem armazenamento). */
export function lerObjeto(chave: string): Guardado | null {
  try {
    const bruto = localStorage.getItem(chave);
    const o = bruto ? JSON.parse(bruto) : null;
    return o && typeof o === "object" && !Array.isArray(o) ? (o as Guardado) : null;
  } catch {
    return null; // sem armazenamento ou JSON inválido: vale o padrão
  }
}

export function guardar(chave: string, valor: unknown) {
  try {
    localStorage.setItem(chave, JSON.stringify(valor));
  } catch {
    /* sem armazenamento: vale só nesta sessão */
  }
}

/** Algo que acontece uma única vez na vida do app (um aviso visto, um primeiro passo feito): guardado como `{ [campo]: true }` em `chave`. */
export function marcaDeUmaVez(chave: string, campo: "visto" | "feito") {
  const marca = { [campo]: true };
  const ler = (): boolean => lerObjeto(chave)?.[campo] === true;
  const salvar = (): void => guardar(chave, marca);
  return { ler, salvar };
}
