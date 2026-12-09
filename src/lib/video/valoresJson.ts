// Guardas pequenas para ler o JSON de uma ponte nativa (câmera, memória, energia) sem confiar no formato: cada campo errado cai fora sozinho, e nada lança.

/** Um número finito e positivo, ou nulo. */
export const positivo = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) && x > 0 ? x : null);

/** A lista, ou vazia (o JSON pode trazer qualquer coisa no lugar). */
export const lista = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);

/** O objeto simples, ou nulo (lista e nulo não contam). */
export const objeto = (x: unknown): Record<string, unknown> | null => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : null);

/** O filtro que descarta os nulos de um `map` que pode falhar por item. */
export const existe = <T>(x: T | null): x is T => x !== null;
