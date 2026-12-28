// Leitura do percurso e do atirador de um documento.
import { ehNumero, ehObjeto, type Objeto, inteiroEm, invalido, listaAte, semRepetidos, texto, textoDoId, textoOpcional } from "./campos";
import { opcional } from "./util";
import { LIMITES, type Atirador, type Percurso } from "./tipos";

/** Um inteiro de 1 a `max`, ou undefined se o campo não veio. */
const inteiroOpcional = (x: unknown, max: number, onde: string): number | undefined => (x == null ? undefined : inteiroEm(x, 1, max, onde));

/** Um número positivo até 1000, ou undefined se o campo não veio. */
function hitFactorOpcional(x: unknown, onde: string): number | undefined {
  if (x == null) return undefined;
  return ehNumero(x, 0.0001, 1000) ? x : invalido(onde, "numero_positivo");
}

/** As metas, se vieram: o tempo é um inteiro de 1 ms a 10 min e o hit factor um número positivo. */
function lerMetas(x: Objeto, onde: string) {
  const tempo = inteiroOpcional(x.meta_tempo_ms, 600_000, `${onde}.meta_tempo_ms`);
  const hf = hitFactorOpcional(x.meta_hf, `${onde}.meta_hf`);
  const comTempo = opcional(tempo !== undefined, { meta_tempo_ms: tempo });
  const comHf = opcional(hf !== undefined, { meta_hf: hf });
  return { ...comTempo, ...comHf };
}

/** Os campos opcionais do percurso (disparos mínimos, pontos máximos e divisão), na ordem do documento (docs/FORMATO.md). */
function lerOpcionais(x: Objeto, onde: string) {
  const disparos = inteiroOpcional(x.disparos_minimos, LIMITES.disparos, `${onde}.disparos_minimos`);
  const pontos = inteiroOpcional(x.pontos_maximos, 100_000, `${onde}.pontos_maximos`);
  const divisao = textoOpcional(x.divisao, LIMITES.texto, `${onde}.divisao`);
  const comDisparos = opcional(disparos !== undefined, { disparos_minimos: disparos });
  const comPontos = opcional(pontos !== undefined, { pontos_maximos: pontos });
  const comDivisao = opcional(divisao, { divisao });
  return { ...comDisparos, ...comPontos, ...lerMetas(x, onde), ...comDivisao };
}

export function lerPercurso(x: unknown, i: number): Percurso {
  const onde = `percursos[${i}]`;
  if (!ehObjeto(x)) return invalido(onde, "objeto");
  const id = textoDoId(x.id, `${onde}.id`);
  const nome = texto(x.nome, { max: LIMITES.texto, onde: `${onde}.nome` });
  const opcionais = lerOpcionais(x, onde);
  // A ordem das chaves é a do documento (docs/FORMATO.md): ler e escrever de volta dá o mesmo texto.
  return { id, nome, ...opcionais, criado_em: ehNumero(x.criado_em, 0, 8.64e15) ? Math.round(x.criado_em) : 0 };
}

export function lerAtirador(x: unknown, onde: string): Atirador {
  const a = ehObjeto(x) ? x : invalido(onde, "ausente");
  const id = textoDoId(a.id, `${onde}.id`);
  const nome = texto(a.nome, { max: LIMITES.texto, onde: `${onde}.nome` });
  const atirador: Atirador = { id, nome };
  const divisao = textoOpcional(a.divisao, LIMITES.texto, `${onde}.divisao`);
  if (divisao) atirador.divisao = divisao;
  return atirador;
}

/** A lista `atiradores` do backup (as outras pessoas), ou undefined se o backup não tem. */
export function lerOutrosAtiradores(x: unknown): Atirador[] | undefined {
  if (x == null) return undefined;
  const outros = listaAte(x, LIMITES.atiradores, "atiradores").map((a, i) => lerAtirador(a, `atiradores[${i}]`));
  semRepetidos(outros, "atiradores");
  return outros;
}
