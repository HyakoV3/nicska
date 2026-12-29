// Os endereços do projeto fora do app. No Android quem os abre é o navegador (ponte `NkSite`, PonteSite.kt): o app não tem a permissão de internet.
import type { Idioma } from "./i18n/index.svelte";

const SITE = "https://nicska.app";
const PREFIXO: Record<Idioma, string> = { pt: "/", en: "/en/", es: "/es/" };
const POLITICA: Record<Idioma, string> = { pt: "privacidade/", en: "privacy/", es: "privacidad/" };
export const EMAIL = "contato@nicska.app";

export const linksDoSite = (idioma: Idioma) => ({
  site: `${SITE}${PREFIXO[idioma]}`,
  politica: `${SITE}${PREFIXO[idioma]}${POLITICA[idioma]}`,
  contato: `mailto:${EMAIL}`,
});

type PonteSite = { abrir(endereco: string): boolean };

/** Abre pela ponte nativa, se houver; verdadeiro quando ela cuidou (no navegador o link segue sozinho). */
export function abrirPelaPonte(endereco: string): boolean {
  return (globalThis as { NkSite?: PonteSite }).NkSite?.abrir(endereco) ?? false;
}
