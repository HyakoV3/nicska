// Silenciar o celular enquanto o timer está armado. Quem liga e desliga o Não Perturbe é o Android (`Silencio.kt`, ponte `window.NkSilencio`);
// fora do Android a ponte não existe e a opção não aparece.

type Ponte = { ligado(): boolean; definir(ligar: boolean): void; permitido(): boolean; pedirAcesso(): boolean };

const ponte = (): Ponte | null => (globalThis as { NkSilencio?: Ponte }).NkSilencio ?? null;

export type EstadoDoSilencio = { ligado: boolean; permitido: boolean };

const doAparelho = (p: Ponte): EstadoDoSilencio => ({ ligado: p.ligado(), permitido: p.permitido() });

function ler(p: Ponte): EstadoDoSilencio | null {
  try {
    return doAparelho(p);
  } catch (e) {
    console.warn("silencio: a ponte falhou", e); // a opção é acessória: sem ela, o resto das opções do timer segue na tela
    return null;
  }
}

/** O estado da opção, ou null onde ela não existe. */
export function estadoDoSilencio(): EstadoDoSilencio | null {
  const p = ponte();
  return p ? ler(p) : null;
}

/** Guarda a escolha; ao ligar sem o acesso do Android, abre a tela onde ele é concedido. Falso: o aparelho não tem essa tela. */
export function escolherSilencio(ligar: boolean): boolean {
  const p = ponte();
  if (!p) return true;
  p.definir(ligar);
  return !ligar || p.permitido() || p.pedirAcesso();
}

/** Falso: o aparelho não tem a tela onde o acesso é concedido. */
export function pedirAcessoAoSilencio(): boolean {
  return ponte()?.pedirAcesso() ?? true;
}
