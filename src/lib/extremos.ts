// Máximo e mínimo de uma lista sem espalhar os itens como argumentos: `Math.max(...lista)` estoura a pilha (`RangeError`) com centenas de milhares de itens.

/** O maior valor da lista (`-Infinity` se vazia, como `Math.max()`). */
export const maximoDe = (xs: readonly number[]): number => xs.reduce((m, x) => Math.max(m, x), -Infinity);

/** O menor valor da lista (`Infinity` se vazia, como `Math.min()`). */
export const minimoDe = (xs: readonly number[]): number => xs.reduce((m, x) => Math.min(m, x), Infinity);
