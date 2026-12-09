// Pôr vários ouvintes de uma vez e tirá-los todos juntos, na mesma ordem (o <video> escondido da exportação e o laço de quadros dele).

export type Ouvinte = [alvo: EventTarget, tipo: string, f: () => void];

/** Põe os ouvintes na ordem (`uma`: cada um some sozinho depois do 1º disparo) e devolve o que os tira, na mesma ordem. */
export function ouvir(ouvintes: readonly Ouvinte[], uma = false): () => void {
  for (const [alvo, tipo, f] of ouvintes) alvo.addEventListener(tipo, f, uma ? { once: true } : undefined);
  return () => {
    for (const [alvo, tipo, f] of ouvintes) alvo.removeEventListener(tipo, f);
  };
}
