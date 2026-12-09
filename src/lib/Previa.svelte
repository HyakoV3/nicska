<script lang="ts">
  import { onDestroy, onMount, untrack } from "svelte";
  import { i18n } from "./i18n/index.svelte";
  import { chaveDaPrevia } from "./video/avisos";
  import type { MotivoSemVideo } from "./video/fabricasDeVideo";
  import type { Camera, Qualidade } from "./video/formato";
  import { ESPERA_DA_CAMERA_MS, PREVIA_OCIOSA_MS, PreviaDaCamera, previaPodeFicar, standbyPodeComecar } from "./video/previa";

  // A câmera da tela cheia do modo vídeo (V2b): o <video> mudo com a imagem ao vivo ocupando o espaço todo (para enquadrar e, depois, por baixo do overlay
  // ao vivo), o "Ligar a câmera" quando ela está desligada e o motivo quando não abriu. Liga sozinha ao aparecer: é aqui (no enquadrar, antes do Standby)
  // que o Android pede a permissão da câmera. A regra de quando desligar é pura (`previaPodeFicar`): app oculto e 60 s parada no enquadrar. O fluxo sai por
  // `fluxo` (bindable) para o Standby emprestar ao gravador: o Android não abre a mesma câmera duas vezes.
  let { camera, qualidade, ocupado, semImagem = false, fluxo = $bindable(null), pronta = $bindable(false) }: {
    camera: Camera;
    /** A qualidade pedida à câmera: a de Ajustes, ou com o teto da adaptação à energia (A2, video/adaptacao.ts). */
    qualidade: Qualidade;
    /** Começou (Standby ou gravação): a câmera fica, porque é a imagem que está sendo gravada. */
    ocupado: boolean;
    /** Experimental (Laboratório, L-02): solta a imagem do <video> sem tocar na câmera. NUNCA zerar `fluxo` nem chamar `desligar()` por isso: a faixa emprestada terminaria e o vídeo gravado pararia no meio. */
    semImagem?: boolean;
    fluxo?: MediaStream | null;
    /** O Standby pode começar sozinho (`standbyPodeComecar`): com imagem, ou passada a espera com a câmera parada de abrir (A1). Só leitura para quem usa. */
    pronta?: boolean;
  } = $props();
  const t = (c: Parameters<typeof i18n.t>[0], p?: Record<string, string | number>) => i18n.t(c, p);

  const previa = new PreviaDaCamera();
  previa.aoMudar = () => (fluxo = previa.fluxo);
  let ligando = $state(false);
  let motivo = $state<MotivoSemVideo | null>(null);
  let recuouPara = $state<number | null>(null);
  let visivel = $state(!document.hidden);
  let tela = $state<HTMLVideoElement | null>(null);

  /** Abre a câmera. Chamado ao aparecer e pelo botão (depois de 60 s parada, ou de voltar do app oculto). */
  async function ligar() {
    ligando = true;
    motivo = null;
    const m = await previa.ligar(camera, qualidade);
    if (destruida) return; // fechou enquanto a câmera abria: nada de escrever `fluxo` no pai
    motivo = m;
    recuouPara = previa.recuouPara;
    ligando = false;
    fluxo = previa.fluxo;
  }
  function desligar() {
    previa.desligar();
    ligando = false;
    fluxo = null;
    recuouPara = null;
  }
  onMount(() => void ligar());
  // A qualidade baixou no enquadrar (A2, a reavaliação do térmico): reabre a câmera NESTA instância, só se ela está ligada, livre e não está abrindo. Desligada
  // (60 s parada, C14) fica desligada; abrindo, termina com a qualidade de antes.
  let aberta = untrack(() => `${qualidade.altura}p${qualidade.fps}`);
  $effect(() => {
    const chave = `${qualidade.altura}p${qualidade.fps}`;
    if (chave === aberta) return;
    aberta = chave;
    if (!untrack(() => !!fluxo && !ligando && !ocupado)) return;
    desligar();
    void ligar();
  });
  // A espera pela câmera conta desde que a prévia apareceu; enquanto ela ainda abre (a permissão na tela, câmera fria), `pronta` fica falso mesmo depois (A1).
  let esperaVencida = $state(false);
  $effect(() => {
    const relogio = setTimeout(() => (esperaVencida = true), ESPERA_DA_CAMERA_MS);
    return () => clearTimeout(relogio);
  });
  $effect(() => void (pronta = standbyPodeComecar({ temImagem: !!fluxo, ligando, esperaVencida })));
  let destruida = false;
  onDestroy(() => {
    destruida = true;
    desligar();
  });

  const situacao = (paradaHaMs: number) => ({ modoVideo: true, abaAtiva: true, visivel, ocupado, paradaHaMs });
  $effect(() => {
    const aoMudar = () => (visivel = !document.hidden);
    document.addEventListener("visibilitychange", aoMudar);
    return () => document.removeEventListener("visibilitychange", aoMudar);
  });
  // Escondeu o app: desliga já (também cancela uma câmera que ainda abria).
  $effect(() => {
    if ((fluxo || ligando) && !previaPodeFicar(situacao(0))) desligar();
  });
  // Parada no enquadrar: o relógio de 60 s recomeça a cada vez que ela liga (C14: calor e bateria).
  $effect(() => {
    if (!fluxo || ocupado) return;
    const desde = performance.now();
    const id = setTimeout(() => !previaPodeFicar(situacao(performance.now() - desde)) && desligar(), PREVIA_OCIOSA_MS);
    return () => clearTimeout(id);
  });
  $effect(() => {
    if (!tela) return;
    // Só a LIGAÇÃO com o elemento muda: a câmera e o fluxo seguem vivos para o gravador. Ao voltar a imagem, o `autoplay` retoma; o play() é um reforço.
    tela.srcObject = semImagem ? null : fluxo;
    if (!semImagem && fluxo) tela.play?.().catch(() => {});
  });
</script>

<div class="previa">
  {#if fluxo}
    {#if recuouPara}<p class="aviso-recuo" role="status">{t("registro.previa_recuou", { altura: recuouPara })}</p>{/if}
    <!-- Sem som (a imagem basta para enquadrar e o som do microfone não volta pelo alto-falante). -->
    <video bind:this={tela} autoplay muted playsinline aria-label={t("registro.previa_aria")}></video>
  {:else}
    <div class="sem-imagem">
      <p>{ligando ? t("registro.previa_ligando") : t("registro.previa_desligada")}</p>
      {#if !ocupado}<button class="botao" onclick={ligar} disabled={ligando}>{t("registro.previa_ligar")}</button>{/if}
      {#if motivo}<p role="status">{t(chaveDaPrevia(motivo))}</p>{/if}
    </div>
  {/if}
</div>

<style>
  /* Ocupa o contêiner inteiro (a camada da tela cheia). `contain`: a pessoa vê o quadro inteiro que será gravado, sem corte; sobra fundo preto. */
  .previa { position: absolute; inset: 0; display: grid; place-items: center; }
  video { width: 100%; height: 100%; object-fit: contain; }
  .aviso-recuo { position: absolute; top: 0.5rem; left: 0.5rem; right: 0.5rem; z-index: 1; margin: 0; padding: 0.4rem 0.6rem; border-radius: 0.5rem; background: var(--superficie); color: var(--texto); font-size: 0.85rem; text-align: center; }
  .sem-imagem { display: grid; gap: 0.8rem; justify-items: center; max-width: 30rem; padding: 6rem 1rem; text-align: center; }
  .sem-imagem p { margin: 0; }
</style>
