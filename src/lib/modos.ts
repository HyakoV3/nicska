// Modos de aparência (Automático, Claro, Escuro, Alto contraste) e o modo efetivo que o CSS vê. Sem runes, para os testes
// importarem direto; o estado e o localStorage ficam em src/lib/tema.svelte.ts.
//
// O CSS (src/lib/tema.css) só conhece o modo efetivo: o Automático vira data-tema="escuro" com o aparelho no escuro e fica
// sem atributo no claro (o padrão do CSS). Assim cada estilo tem uma paleta escura só, sem repetir em
// @media (prefers-color-scheme: dark). O script de src/app.html faz a mesma resolução antes da primeira pintura.

export const TEMAS = ["sistema", "claro", "escuro", "alto-contraste"] as const;
export type Tema = (typeof TEMAS)[number];

export const ehTema = (x: unknown): x is Tema => typeof x === "string" && (TEMAS as readonly string[]).includes(x);

/** A consulta de mídia do escuro do sistema (o app.html usa a mesma; conferido em tests/estilos.test.ts). */
export const CONSULTA_ESCURO = "(prefers-color-scheme: dark)";

/** O atributo data-tema do modo escolhido: o Automático vira "escuro" com o sistema no escuro, ou nenhum (claro). */
export function modoEfetivo(t: Tema, sistemaEscuro: boolean): Exclude<Tema, "sistema"> | undefined {
  if (t !== "sistema") return t;
  return sistemaEscuro ? "escuro" : undefined;
}
