import { afterNavigate, goto, pushState } from "$app/navigation";
import { criarPilhaVoltar } from "./pilhaVoltar";

/**
 * Devolve a função "voltar" da tela. Se a pessoa chegou por navegação dentro do app, volta no
 * histórico (a lista reaparece como estava); se a tela foi aberta direto (ex.: app restaurado),
 * vai para a tela inicial. Chamar durante a inicialização do componente.
 */
export function usarVoltar() {
  let veioDeDentro = false;
  afterNavigate((n) => {
    veioDeDentro = n.from !== null;
  });
  return () => (veioDeDentro ? history.back() : goto("/", { replaceState: true }));
}

const pilha = criarPilhaVoltar();
let ignorarPop = 0;
let ouvindo = false;
/** `pushState` que esperam o `popstate` de um `history.back()` nosso ainda em andamento (o `back()` é assíncrono: um `pushState` no meio o desfaria). */
let adiados: (() => void)[] = [];

/** Os `pushState` adiados enquanto o `back()` não voltava: agora podem entrar, na ordem. */
function soltarAdiados(): void {
  const prontos = adiados;
  adiados = [];
  prontos.forEach((empurrar) => empurrar());
}

function aoVoltar() {
  if (ignorarPop <= 0) return void pilha.voltar();
  ignorarPop--; // o popstate de um `history.back()` nosso (nível fechado pela tela)
  if (ignorarPop === 0) soltarAdiados();
}

function ouvirVoltar(): void {
  if (ouvindo) return;
  window.addEventListener("popstate", aoVoltar);
  ouvindo = true;
}

/** Um nível aberto: o id na pilha e se a entrada dele já foi para o histórico. */
type Nivel = { id: number; entrou: boolean };

function empurrarEntrada(nivel: Nivel): void {
  if (!pilha.tem(nivel.id)) return; // fechado enquanto esperava: não chegou a criar a entrada
  pushState("", {});
  nivel.entrou = true;
}

function desfazerNivel(nivel: Nivel): void {
  if (!pilha.remover(nivel.id)) return; // já foi fechado pelo Voltar: a entrada do histórico já saiu
  if (!nivel.entrou) return;
  ignorarPop++;
  history.back();
}

/**
 * Registra um nível interno aberto (detalhe, menu, edição, confirmação): enquanto ele existir, o Voltar do sistema chama `fechar` em vez de sair da tela.
 * Devolve a função de desfazer, para o `$effect` que o abriu: se o nível foi fechado pela própria tela (não pelo Voltar), ela tira a entrada que criou no histórico.
 * Níveis abertos ao sair da tela deixam uma entrada vazia no histórico (um Voltar a mais ao retornar): limitação conhecida.
 */
export function registrarNivel(fechar: () => void): () => void {
  ouvirVoltar();
  const nivel: Nivel = { id: pilha.empilhar(fechar), entrou: false };
  const empurrar = () => empurrarEntrada(nivel);
  if (ignorarPop > 0) adiados.push(empurrar);
  else empurrar();
  return () => desfazerNivel(nivel);
}
