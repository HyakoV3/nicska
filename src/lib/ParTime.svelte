<script lang="ts">
  import { onDestroy } from "svelte";
  import { Apito } from "./apito";
  import { timerEmUso } from "./botaoVoltar.svelte";
  import Cartao from "./Cartao.svelte";
  import ControleNumerico from "./ControleNumerico.svelte";
  import LinhaComInfo from "./LinhaComInfo.svelte";
  import { i18n } from "./i18n/index.svelte";
  import { ParTime, type EstadoDoPar } from "./parTime";
  import { LIMITES_PAR, lerPar, salvarPar } from "./preferencias";
  import { manterTelaAcesa } from "./telaAcesa";

  // O cartão do par time de treino na aba do Cronômetro: sem microfone. O atraso antes do apito é o mesmo das opções do timer.
  // `ocupado`: o Cronômetro está em uso (não dá para começar). `rodando` sobe para o Cronômetro não armar por cima.
  let { atrasoMinMs, atrasoMaxMs, ativa, ocupado, rodando = $bindable(false) }: { atrasoMinMs: number; atrasoMaxMs: number; ativa: boolean; ocupado: boolean; rodando?: boolean } = $props();
  const t = (c: Parameters<typeof i18n.t>[0], p?: Record<string, string | number>) => i18n.t(c, p);
  const L = LIMITES_PAR;
  const s = (ms: number) => t("timer.unid_s", { n: (ms / 1000).toLocaleString(i18n.idioma) });

  let prefs = $state(lerPar());
  let estado = $state<EstadoDoPar>({ fase: "parado", rep: 0 });
  let aberto = $state(false);
  let tela: ReturnType<typeof manterTelaAcesa> | null = null;

  // Os dois apitos dividem um contexto de áudio: o intervalo entre eles sai do mesmo relógio. Criado no 1º toque.
  let contexto: AudioContext | null = null;
  let fechamento: ReturnType<typeof setTimeout> | undefined;
  // Fecha o áudio quando o treino acaba (senão a saída fica aberta até o app fechar); `esperaMs` deixa o último apito terminar.
  function soltarContexto() {
    void contexto?.close().catch(() => {});
    contexto = null;
  }
  function fecharAudio(esperaMs: number) {
    clearTimeout(fechamento);
    fechamento = setTimeout(soltarContexto, esperaMs);
  }
  const opcoes = { contexto: () => (contexto ??= new AudioContext()), compartilhado: true };
  const par = new ParTime({
    partida: new Apito(opcoes),
    par: new Apito(opcoes),
    em: (ms, fn) => {
      const id = setTimeout(fn, ms);
      return () => clearTimeout(id);
    },
    sortear: Math.random,
    aoMudar: (e) => {
      estado = e;
      rodando = e.fase !== "parado";
      if (rodando) return;
      fecharAudio(1500);
      tela?.soltar();
      tela = null;
    },
  });

  function alternar() {
    if (rodando) return par.parar();
    clearTimeout(fechamento);
    tela = manterTelaAcesa();
    void par.iniciar({ ...$state.snapshot(prefs), atrasoMinMs, atrasoMaxMs });
  }
  function mudar(k: keyof typeof prefs, v: number) {
    prefs = { ...prefs, [k]: v };
    salvarPar($state.snapshot(prefs));
  }
  // O Voltar do Android não fecha o app no meio do Standby, da escuta (`ocupado`) ou do par time. Este cartão fica montado junto do Timer.
  $effect(() => {
    timerEmUso.agora = ocupado || rodando;
    return () => void (timerEmUso.agora = false);
  });
  // Sair da aba ou esconder o app para o treino: ninguém deve ouvir um apito que não espera.
  $effect(() => {
    if (!ativa && rodando) par.parar();
  });
  const aoEsconder = () => document.hidden && rodando && par.parar();
  onDestroy(() => {
    par.parar();
    fecharAudio(0);
  });
</script>

<svelte:document onvisibilitychange={aoEsconder} />

<Cartao titulo={t("par.titulo")} resumo={t("par.resumo", { par: s(prefs.parMs), n: prefs.repeticoes })} bind:aberto>
  <LinhaComInfo curto={t("par.ajuda_curto")} completo={t("par.ajuda")} id="ajuda-par" />
  <ControleNumerico rotulo={t("par.tempo")} valor={prefs.parMs} min={L.parMs.min} max={L.parMs.max} passo={L.parMs.passo} mostrar={s} desabilitado={rodando} aoMudar={(v) => mudar("parMs", v)} />
  <ControleNumerico rotulo={t("par.repeticoes")} valor={prefs.repeticoes} min={L.repeticoes.min} max={L.repeticoes.max} passo={L.repeticoes.passo} mostrar={String} desabilitado={rodando} aoMudar={(v) => mudar("repeticoes", v)} />
  <ControleNumerico rotulo={t("par.descanso")} valor={prefs.descansoMs} min={L.descansoMs.min} max={L.descansoMs.max} passo={L.descansoMs.passo} mostrar={s} desabilitado={rodando} aoMudar={(v) => mudar("descansoMs", v)} />
  {#if rodando}<p class="estado" role="status">{t(`par.fase_${estado.fase}` as Parameters<typeof t>[0], { rep: estado.rep, n: prefs.repeticoes })}</p>{/if}
  <button class="botao" class:primario={!rodando} class:perigo={rodando} disabled={ocupado} onclick={alternar}>{t(rodando ? "par.parar" : "par.comecar")}</button>
</Cartao>

<style>
  .estado { margin: 0.4rem 0; text-align: center; font-size: 1.1rem; font-weight: 600; }
</style>
