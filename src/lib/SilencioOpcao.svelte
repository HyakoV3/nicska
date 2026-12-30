<script lang="ts">
  import LinhaComInfo from "./LinhaComInfo.svelte";
  import { i18n } from "./i18n/index.svelte";
  import { escolherSilencio, estadoDoSilencio, pedirAcessoAoSilencio } from "./silencio";

  // "Silenciar o celular enquanto o timer está armado": só no Android, onde a ponte existe. O acesso é concedido fora do app, então o estado é relido na volta.
  let { ocupado }: { ocupado: boolean } = $props();
  let estado = $state(estadoDoSilencio());
  let semTela = $state(false);
  const reler = () => (estado = estadoDoSilencio());
  function escolher(ligar: boolean) {
    semTela = !escolherSilencio(ligar);
    reler();
  }
</script>

<svelte:window onfocus={reler} />
<svelte:document onvisibilitychange={reler} />

{#if estado}
  <label><input type="checkbox" checked={estado.ligado} disabled={ocupado} onchange={(e) => escolher(e.currentTarget.checked)} /> <span>{i18n.t("timer.silenciar")}</span></label>
  <LinhaComInfo curto={i18n.t("timer.silenciar_ajuda_curto")} completo={i18n.t("timer.silenciar_ajuda")} id="ajuda-timer-silenciar" />
  {#if estado.ligado && !estado.permitido}
    <p class="meta" role="alert">{i18n.t("timer.silenciar_sem_acesso")}</p>
    <button type="button" class="botao" disabled={ocupado} onclick={() => (semTela = !pedirAcessoAoSilencio())}>{i18n.t("timer.silenciar_permitir")}</button>
    {#if semTela}<p class="meta" role="alert">{i18n.t("timer.silenciar_sem_tela")}</p>{/if}
  {/if}
{/if}

<style>
  label { display: flex; align-items: center; gap: 0.6rem; min-height: 3rem; }
  input { width: 1.5rem; height: 1.5rem; flex: none; }
  button { justify-self: start; }
</style>
