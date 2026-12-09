// Preferência de aparência: Automático (padrão, segue o sistema), Claro, Escuro ou Alto contraste (I-06, baixa visão).
// Como o Automático vira o modo efetivo (data-tema) está em src/lib/modos.ts. O layout reaplica o modo quando o sistema
// troca claro/escuro com o app aberto. O Automático NÃO liga o alto contraste sozinho (prefers-contrast): não se sabe se a
// WebView repassa essa preferência, e mudar a cor de quem não escolheu surpreenderia.

import { CHAVE_ESTILO, ESTILOS, migrarEstilo, type Estilo } from "./estilos";
import { CONSULTA_ESCURO, TEMAS, ehTema, modoEfetivo, type Tema } from "./modos";

export { CONSULTA_ESCURO, ESTILOS, TEMAS, type Estilo, type Tema };

const CHAVE = "tema";

/** O valor guardado na chave, convertido; sem armazenamento (ou nada guardado) devolve o padrão. */
function lerSalvo<T>(chave: string, converter: (salvo: string) => T | undefined, padrao: T): T {
  try {
    const salvo = localStorage.getItem(chave);
    if (salvo !== null) return converter(salvo) ?? padrao;
  } catch {
    /* sem armazenamento: fica o padrão */
  }
  return padrao;
}

function guardar(chave: string, valor: string) {
  try {
    localStorage.setItem(chave, valor);
  } catch {
    /* preferência não salva */
  }
}

const sistemaEscuro = () => typeof matchMedia === "function" && matchMedia(CONSULTA_ESCURO).matches;

/** Define ou tira um atributo data-* do <html>. */
function marcar(nome: "tema" | "estilo", valor: string | undefined) {
  if (valor === undefined) delete document.documentElement.dataset[nome];
  else document.documentElement.dataset[nome] = valor;
}

/** Aplica o tema ao documento (chamado pelo layout sempre que a escolha muda ou o sistema troca claro/escuro). */
export function aplicarTema(t: Tema) {
  marcar("tema", modoEfetivo(t, sistemaEscuro()));
}

// --- Estilo de cor (normal, titânio, telemetria), independente do modo acima ---

/** Aplica o estilo ao documento. O normal é o padrão do CSS, então não leva atributo. */
export function aplicarEstilo(e: Estilo) {
  marcar("estilo", e === "normal" ? undefined : e);
}

// valores antigos do estilo (pergaminho, marinho) viram titânio e telemetria
let estiloAtual = $state<Estilo>(lerSalvo(CHAVE_ESTILO, migrarEstilo, "normal"));

export const estilo = {
  get atual(): Estilo {
    return estiloAtual;
  },
  set atual(v: Estilo) {
    estiloAtual = v;
    guardar(CHAVE_ESTILO, v);
  },
};

let atual = $state<Tema>(lerSalvo(CHAVE, (s) => (ehTema(s) ? s : undefined), "sistema"));

export const tema = {
  get atual(): Tema {
    return atual;
  },
  set atual(v: Tema) {
    atual = v;
    guardar(CHAVE, v);
  },
};
