// Silenciar o celular enquanto o timer está armado. Quem liga e desliga o Não Perturbe é o Android (`Silencio.kt`, ponte `window.NkSilencio`);
// fora do Android a ponte não existe e a opção não aparece.

type Ponte = { ligado(): boolean; definir(ligar: boolean): void; permitido(): boolean; pedirAcesso(): boolean };

const ponte = (): Ponte | null => (globalThis as { NkSilencio?: Ponte }).NkSilencio ?? null;

export type EstadoDoSilencio = { ligado: boolean; permitido: boolean };

/** O estado da opção, ou null onde ela não existe. */
export function estadoDoSilencio(): EstadoDoSilencio | null {
  const p = ponte();
  return p ? { ligado: p.ligado(), permitido: p.permitido() } : null;
}

/** Guarda a escolha; ao ligar sem o acesso do Android, abre a tela onde ele é concedido. */
export function escolherSilencio(ligar: boolean): void {
  const p = ponte();
  if (!p) return;
  p.definir(ligar);
  if (ligar && !p.permitido()) p.pedirAcesso();
}

export function pedirAcessoAoSilencio(): void {
  ponte()?.pedirAcesso();
}
