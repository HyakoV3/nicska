<script lang="ts">
  import { i18n } from "./i18n/index.svelte";
  import { EMAIL, abrirPelaPonte, linksDoSite } from "./site";

  // Site, política de privacidade e contato, no idioma da interface.
  const links = $derived(linksDoSite(i18n.idioma));
  const itens = $derived([
    { href: links.site, texto: "nicska.app" },
    { href: links.politica, texto: i18n.t("sobre.politica") },
    { href: links.contato, texto: EMAIL },
  ]);
  function abrir(e: MouseEvent, href: string) {
    if (abrirPelaPonte(href)) e.preventDefault();
  }
</script>

<ul class="links">
  {#each itens as item (item.href)}
    <li><a href={item.href} target="_blank" rel="noopener" onclick={(e) => abrir(e, item.href)}>{item.texto}</a></li>
  {/each}
</ul>

<style>
  .links { list-style: none; margin: 1rem 0 0; padding: 0; }
  .links a { display: inline-flex; align-items: center; min-height: 2.75rem; color: var(--acento); }
</style>
