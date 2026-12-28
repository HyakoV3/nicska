<script lang="ts">
  import { i18n } from "./i18n/index.svelte";
  import BotaoInfo from "./BotaoInfo.svelte";

  // A montagem padrão de uma ajuda opcional: a frase curta (UMA linha, até 40 caracteres, chave `*_curto`), o ⓘ ao lado e, ao tocar nele, o texto completo logo abaixo (fechado ao abrir a tela).
  // `id` liga o ⓘ (aria-controls) ao parágrafo completo; a frase curta tem o id `${id}-curto` (para um `aria-describedby`). O nome acessível do ⓘ leva a frase curta ("Mostrar ou esconder a explicação: …").
  // `papel`: a frase curta vira região viva (só ela: o botão e o texto completo não são reanunciados).
  let { curto, completo, id, papel }: { curto: string; completo: string; id: string; papel?: "status" } = $props();
  let aberto = $state(false);
</script>

<div class="linha-info">
  <p class="curto meta" id={`${id}-curto`} role={papel}>{curto}</p>
  <BotaoInfo bind:aberto controla={id} rotulo={i18n.t("ajustes.explicacao", { secao: curto })} />
</div>
{#if aberto}<p class="completo meta" {id}>{completo}</p>{/if}

<style>
  /* Rede de segurança da "uma linha": o texto curto nunca quebra; se não couber (letra grande), termina em "…" e o ⓘ (flex: none, no BotaoInfo) não sai da linha. */
  .linha-info { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; margin: 0.4rem 0; }
  .curto { flex: 1; min-width: 0; margin: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .completo { margin: 0.25rem 0 0.5rem; }
</style>
