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

function guardarEPedir(p: Ponte, ligar: boolean): boolean {
  p.definir(ligar);
  return !ligar || p.permitido() || p.pedirAcesso();
}

/** A opção é acessória: se a ponte falhar, registra e devolve falso, sem deixar o erro subir para a tela. */
function semFalhar(chamada: () => boolean): boolean {
  try {
    return chamada();
  } catch (e) {
    console.warn("silencio: a ponte falhou", e);
    return false;
  }
}

/** Guarda a escolha; ao ligar sem o acesso do Android, abre a tela onde ele é concedido. Falso: não deu para abrir essa tela. */
export function escolherSilencio(ligar: boolean): boolean {
  const p = ponte();
  return p ? semFalhar(() => guardarEPedir(p, ligar)) : true;
}

/** Falso: não deu para abrir a tela onde o acesso é concedido. */
export function pedirAcessoAoSilencio(): boolean {
  const p = ponte();
  return p ? semFalhar(() => p.pedirAcesso()) : true;
}
