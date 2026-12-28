<script lang="ts">
  import { untrack } from "svelte";
  import ControleNumerico from "./ControleNumerico.svelte";
  import LinhaComInfo from "./LinhaComInfo.svelte";
  import { i18n } from "./i18n/index.svelte";

  // Dentro do cartão Reprocessar: "quantos tiros você deu?" acha a sensibilidade sobre o áudio guardado. `calibrar` devolve a achada (e já reprocessa com
  // ela) ou nulo; `aoUsar` a leva para as próximas tentativas.
  let { disparos, ocupado, descarta, calibrar, aoUsar }: {
    disparos: number;
    ocupado: boolean;
    /** Há edições à mão, que o reprocesso descarta. */
    descarta: boolean;
    calibrar: (tiros: number) => Promise<number | null>;
    aoUsar?: (sensibilidade: number) => void;
  } = $props();
  const t = (c: Parameters<typeof i18n.t>[0], p?: Record<string, string | number>) => i18n.t(c, p);
  const pct = (v: number) => Math.round(v * 100);

  let tiros = $state(untrack(() => Math.max(1, disparos)));
  let achada = $state<number | null | undefined>(undefined);
  let procurando = $state(false);
  let usada = $state(false);

  async function procurar() {
    procurando = true;
    usada = false;
    achada = await calibrar(tiros);
    procurando = false;
  }
  function usar() {
    aoUsar?.(achada!);
    usada = true;
  }
</script>

<LinhaComInfo curto={t("calibrar.ajuda_curto")} completo={t("calibrar.ajuda")} id="ajuda-calibrar" />
<ControleNumerico rotulo={t("calibrar.tiros")} valor={tiros} min={1} max={60} passo={1} mostrar={String} aoMudar={(v) => ((tiros = v), (achada = undefined))} />
<button class="botao" onclick={procurar} disabled={ocupado || procurando}>{t(procurando ? "calibrar.procurando" : descarta ? "calibrar.botao_descarta" : "calibrar.botao")}</button>
{#if achada === null}
  <p class="meta" role="status">{t("calibrar.nao_achou", { n: tiros })}</p>
{:else if achada !== undefined}
  <p class="meta" role="status">{t("calibrar.achou", { p: pct(achada) })}</p>
  {#if aoUsar}<button class="botao" onclick={usar} disabled={usada}>{t(usada ? "calibrar.usada" : "calibrar.usar")}</button>{/if}
{/if}
