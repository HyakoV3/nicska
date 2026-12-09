<script lang="ts">
  import { untrack } from "svelte";
  import AvisoDoFps from "./AvisoDoFps.svelte";
  import BotaoSegurar from "./BotaoSegurar.svelte";
  import Janela from "./Janela.svelte";
  import OverlayAoVivo from "./OverlayAoVivo.svelte";
  import Previa from "./Previa.svelte";
  import { i18n } from "./i18n/index.svelte";
  import { modoLeveLigado } from "./modoLeve";
  import { registrarNivel } from "./navegacao";
  import { soltarOrientacao, travarOrientacao } from "./orientacao";
  import { guardarRelatorioDeDesempenho, lerAvisoEnquadrarVisto, lerAvisoVideoVisto, lerLaboratorio, lerOverlay, lerQualidade, lerRegistro, salvarAvisoEnquadrarVisto, salvarAvisoVideoVisto } from "./preferencias";
  import { versaoDoApp } from "./dados";
  import { manterTelaAcesa } from "./telaAcesa";
  import { manterImersivo } from "./telaImersiva";
  import type { Instantaneo } from "./timer";
  import { contextoDaAdaptacao, efeitosDaSessao, type AvisoDaEnergia, type PlanoDeAdaptacao } from "./video/adaptacao";
  import { abrirAdaptacao } from "./video/adaptacaoDaTela";
  import { chaveDoSemVideo } from "./video/avisos";
  import { MedidorDeDesempenho } from "./video/desempenho";
  import { ambienteDoNavegador, depsDoNavegador } from "./video/desempenhoNavegador";
  import type { GravadorDeVideo } from "./video/gravadorDeVideo";
  import { acaoDoBotao, acaoDoVoltar, type FaseDaTelaCheia } from "./video/telaCheia";

  // A tela cheia do modo vídeo (V2b), por cima de tudo (<dialog> modal: camada de cima, o resto fica inerte). Passo 1, enquadrar: a câmera ocupa a tela, o
  // aviso de distância, o de privacidade na primeira vez e Começar / Sair. Passo 2, depois do Começar: o Standby de verdade (o Timer, com o fluxo desta câmera
  // emprestado ao gravador), o overlay AO VIVO por cima e um botão só, no fundo, no centro (a faixa de baixo do overlay, com avatar, splits e cronômetro, sobe acima dele; o cabeçalho fica no alto):
  // antes do apito um toque cancela, correndo é preciso segurar. As regras são puras (video/telaCheia.ts). Enquanto aberta: tela acesa, barras do sistema
  // escondidas e, depois do Começar, orientação travada (C8); tudo solto ao fechar, com erro ou não (os `$effect` desfazem ao desmontar).
  type Acoes = { aoComecar: () => void; aoSair: () => void; aoCancelar: () => void; aoParar: () => void };
  let { fase, snap, anuncio, agoraDaEscutaS, percursoId, fluxo = $bindable(null), gravador, aoComecar, aoSair, aoCancelar, aoParar }: Acoes & {
    fase: FaseDaTelaCheia;
    snap: Instantaneo;
    /** O que o leitor de tela ouve (o mesmo da aba: Standby e resultado), aqui dentro porque o resto da página fica inerte. */
    anuncio: string;
    agoraDaEscutaS: () => number | null;
    percursoId: string | null;
    fluxo?: MediaStream | null;
    /** O gravador do vídeo (para o medidor de desempenho saber quando chega cada pedaço); nulo se não há. */
    gravador?: () => GravadorDeVideo | null;
  } = $props();
  const t = (c: Parameters<typeof i18n.t>[0], p?: Record<string, string | number>) => i18n.t(c, p);

  const camera = lerRegistro().camera;
  // O Laboratório (Ajustes): lido uma vez ao abrir. Com o overlay ao vivo desligado, a tela mostra só a câmera e o botão.
  const lab = lerLaboratorio();
  const escolhida = lerQualidade();
  // A adaptação à energia (A2, video/adaptacaoDaTela.ts): decidida ao abrir (bateria, economia, térmico; a câmera só abre depois, em no máximo 0,5 s) e
  // reavaliada no enquadrar se o térmico subir. Soma-se ao modo leve de Ajustes (L-01) e às chaves do Laboratório (`efeitos`: o modo leve e a prévia sem
  // imagem na corrida que valem, L-02; só o `semImagem` do <Previa>, o `fluxo` fica). No Standby a imagem fica: é quando a pessoa confere o enquadramento.
  let plano = $state<PlanoDeAdaptacao | null>(null);
  let avisoDeEnergia = $state<AvisoDaEnergia | null>(null);
  const efeitos = $derived(plano && efeitosDaSessao(lab, modoLeveLigado(), plano));
  /** O que a adaptação muda no relatório de desempenho: a qualidade pedida, o modo leve e a prévia efetivos e, se houve, os motivos. */
  const noRelatorio = $derived(plano && efeitos ? contextoDaAdaptacao(plano, efeitos, escolhida) : {});
  const textoDaFaixa = $derived(
    avisoDeEnergia?.adaptada
      ? t("tela_video.aviso_adaptada", { motivo: t(`tela_video.motivo_${avisoDeEnergia.motivo}`) })
      : [t("tela_video.aviso_energia"), efeitos?.leve ? "" : t("tela_video.aviso_energia_leve")].join(" ").trim(),
  );
  $effect(() => abrirAdaptacao({ adaptar: lab.adaptarAEnergia, qualidade: escolhida }, { aoDecidir: (p) => (plano = p), aoAvisar: (a) => (avisoDeEnergia = a), enquadrando: () => fase === "enquadrar" }));
  // Bloqueios de toque (Laboratório, §8b): desligados, a tela cheia volta ao jeito do 0.1.2 (sem `touch-action: none` nem `user-select: none`, menu de toque longo
  // liberado) e o `touch-action: pan-x pan-y` do <html> (+layout.svelte) fica livre enquanto ela está aberta. O viewport (`user-scalable=no` em app.html) NÃO muda:
  // trocá-lo em tempo de execução pode deixar a página ampliada ao sair, e o efeito no WebView não foi testado.
  const bloqueios = lab.bloqueiosDeToque;
  $effect(() => {
    if (bloqueios) return;
    const raiz = document.documentElement;
    raiz.dataset.semBloqueiosDeToque = "";
    return () => void delete raiz.dataset.semBloqueiosDeToque;
  });
  const enquadrar = $derived(fase === "enquadrar");
  const botao = $derived(acaoDoBotao(fase));
  let caixa = $state<HTMLDialogElement | null>(null);
  // O aviso do enquadramento (distância, tela acesa e, se ainda não foi visto em Ajustes, a privacidade): UMA vez só, numa janela no meio da tela. Conta como visto já ao
  // aparecer (como o AvisoVoz); tocar fora, no Entendi ou no Voltar fecha, e a pessoa segue para Começar ou Sair. Depois dessa vez, a tela mostra só os dois botões.
  const primeiraVez = !lerAvisoEnquadrarVisto();
  const comPrivacidade = primeiraVez && !lerAvisoVideoVisto();
  if (primeiraVez) salvarAvisoEnquadrarVisto();
  if (comPrivacidade) salvarAvisoVideoVisto();
  let aviso = $state(primeiraVez);

  // Começa sozinho: com o aviso (se houver) fechado, o Standby parte quando a câmera da prévia estiver pronta; se ela falhar ou estiver desligada, parte
  // depois da espera (8 s) assim mesmo (o gravador abre a câmera, ou segue só com o áudio e avisa). Enquanto a prévia ainda abre a câmera, espera por ela
  // mesmo passados os 8 s: sem isso o gravador abriria a câmera uma segunda vez (A1; a regra é `standbyPodeComecar`, lida pela <Previa>). Quem não quer, toca em Sair.
  let previaPronta = $state(false);
  $effect(() => {
    if (enquadrar && !aviso && previaPronta) untrack(aoComecar);
  });

  // A dica "segure para parar": ao soltar cedo ou no Voltar com a tentativa correndo; some sozinha.
  let dica = $state(false);
  let relogioDaDica: ReturnType<typeof setTimeout> | null = null;
  function mostrarDica() {
    dica = true;
    if (relogioDaDica) clearTimeout(relogioDaDica);
    relogioDaDica = setTimeout(() => (dica = false), 4000);
  }
  $effect(() => () => void (relogioDaDica && clearTimeout(relogioDaDica)));

  /** O Voltar do Android e o Esc: o que a regra mandar para o passo de agora. */
  function voltar() {
    const a = acaoDoVoltar(fase);
    if (a === "sair") aoSair();
    else if (a === "cancelar") aoCancelar();
    else if (a === "dica") mostrarDica();
    return a;
  }
  // Um nível de Voltar enquanto aberta. Correndo, o Voltar só mostra a dica: o nível saiu da pilha, então `voltas` o registra de novo.
  let voltas = $state(0);
  $effect(() => {
    void voltas;
    return registrarNivel(() => {
      if (voltar() === "dica") voltas++;
    });
  });

  // Aberta enquanto montada. O navegador pode fechar um <dialog> sozinho (Esc repetido, que ele não deixa segurar para sempre): aí ela reabre, porque quem
  // fecha esta camada é o Timer (fim, cancelar, erro) ou o Sair, desmontando-a.
  let desmontando = false;
  $effect(() => {
    caixa?.showModal();
    return () => {
      desmontando = true;
      caixa?.close();
    };
  });
  const aoFechar = () => !desmontando && caixa && !caixa.open && caixa.showModal();
  $effect(() => {
    const tela = manterTelaAcesa();
    const barras = manterImersivo();
    return () => {
      tela.soltar();
      barras.soltar();
    };
  });
  $effect(() => {
    if (enquadrar) return;
    travarOrientacao();
    return soltarOrientacao;
  });
  // O medidor de desempenho (video/desempenho.ts): começa quando a tentativa começa (saiu do enquadrar), troca de fase quando a escuta começa e para ao fechar,
  // guardando o relatório. Só com "Medir desempenho" ligado no Laboratório. Nunca atrapalha a gravação: qualquer falha é ignorada.
  const medidor = lab.medirDesempenho
    ? new MedidorDeDesempenho(depsDoNavegador({ video: () => caixa?.querySelector("video") ?? null, fluxo: () => fluxo }))
    : null;
  $effect(() => {
    if (!medidor || enquadrar) return;
    untrack(() => {
      try {
        medidor.iniciar({ app: versaoDoApp(), ambiente: ambienteDoNavegador(), qualidadePedida: escolhida, cameraPedida: camera, overlay: lerOverlay(), laboratorio: lab, bloqueiosDeToque: lab.bloqueiosDeToque, latenciaDaEscuta: lab.latenciaDaEscuta, ...noRelatorio });
      } catch {
        /* sem medição */
      }
    });
    const soltarPedacos = gravador?.()?.ouvirPedacos(() => medidor.registrarPedaco());
    return () => {
      soltarPedacos?.();
      try {
        const r = medidor.parar();
        if (r) guardarRelatorioDeDesempenho(r);
      } catch {
        /* sem medição */
      }
    };
  });
  $effect(() => {
    // `medindo` não é reativo: ler `fase` e `enquadrar` ANTES de qualquer retorno, para o efeito rodar de novo quando elas mudam (a fase "correndo" depende disso).
    const f = fase;
    const parado = enquadrar;
    if (parado || !medidor?.medindo) return;
    medidor.marcarFase(f === "correndo" ? "correndo" : "standby");
  });
  $effect(() => {
    if (fluxo) medidor?.capturarCamera();
  });
  const cancelarEvento = (e: Event) => {
    e.preventDefault(); // o Esc passa por aqui: quem decide é a regra do Voltar
    voltar();
  };
</script>

<dialog bind:this={caixa} class="tela-cheia" class:bloqueios aria-label={t("tela_video.aria")} oncancel={cancelarEvento} onclose={aoFechar} oncontextmenu={(e) => bloqueios && e.preventDefault()}>
  {#if plano && efeitos}
    <!-- A câmera abre com a qualidade do plano; se a reavaliação do enquadrar a baixar, a <Previa> reabre a câmera (depois do Começar o plano não muda mais). -->
    <Previa {camera} qualidade={plano.qualidade} ocupado={!enquadrar} semImagem={efeitos.semImagemNaCorrida && fase === "correndo"} bind:fluxo bind:pronta={previaPronta} />
  {/if}
  <p class="so-leitor" role="status">{anuncio}</p>
  <!-- A faixa de energia (some em 6 s ou ao toque): "a gravação foi adaptada" e o motivo, ou, com a adaptação desligada, o aviso antigo. -->
  {#if avisoDeEnergia}<p class="aviso-energia" role="status" onpointerdown={() => (avisoDeEnergia = null)}>{textoDaFaixa}</p>{/if}

  {#if enquadrar}
    <!-- Sem "Começar": o Standby já foi pedido na aba. A câmera abre aqui (a permissão também) e, pronta, o Standby começa sozinho; até lá só há o Sair, grande, no fundo. -->
    <div class="canto"><button class="segurar-igual" onclick={aoSair}>{t("tela_video.sair")}</button></div>
    <!-- A3: a câmera abriu abaixo de 0,8x do fps pedido (pouca luz, economia); no enquadrar, quando ainda dá para acender a luz. -->
    {#if plano}<AvisoDoFps {fluxo} fps={plano.qualidade.fps} />{/if}
    {#if aviso}
      <Janela titulo={t("tela_video.enquadrar")} onfechar={() => (aviso = false)}>
        <p>{t("tela_video.distancia")}</p>
        <p>{t("tela_video.tela_acesa")}</p>
        {#if comPrivacidade}<p>{t("registro.privacidade")}</p>{/if}
        <button class="botao primario" onclick={() => (aviso = false)}>{t("registro.privacidade_entendi")}</button>
      </Janela>
    {/if}
  {:else}
    {#if lab.overlayAoVivo}<OverlayAoVivo {snap} {agoraDaEscutaS} {percursoId} leve={!!efeitos?.leve} />{/if}
    {#if snap.semVideo}<p class="aviso-video" role="status">{t(chaveDoSemVideo(snap.semVideo))}</p>{/if}
    <div class="canto">
      {#if botao}<BotaoSegurar acao={botao} {aoCancelar} {aoParar} aoCedo={mostrarDica} />{/if}
      {#if dica}<p class="dica" role="status">{t("tela_video.segure_dica")}</p>{/if}
    </div>
  {/if}
</dialog>

<style>
  /* A tela inteira, fundo preto (a câmera em `contain` deixa faixas). Texto claro sobre o preto; as caixas do overlay têm fundo próprio. */
  .tela-cheia {
    position: fixed; inset: 0; width: 100%; height: 100%; max-width: none; max-height: none; margin: 0; padding: 0; border: 0;
    background: black; color: white; overflow: hidden; box-sizing: border-box;
  }
  /* Os bloqueios de toque (padrão; o Laboratório pode desligá-los para comparar com o 0.1.2). */
  .tela-cheia.bloqueios {
    touch-action: none; /* sem zoom de pinça nem rolagem: o enquadramento e o overlay não mudam de escala durante a tentativa */
  }
  /* Nada aqui é para selecionar: o dedo segurando o botão (ou o vídeo) não pode abrir a seleção azul, o menu de toque longo nem o realce de toque do Android. */
  .tela-cheia.bloqueios, .tela-cheia.bloqueios :global(*) {
    user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent;
  }
  .tela-cheia::backdrop { background: black; }
  /* O botão no fundo, no centro (onde se espera o de parar de uma câmera); a faixa de baixo do overlay sobe acima dele (`reservaBaixo`), e a dica fica logo acima do botão. */
  .canto {
    position: absolute; bottom: max(0.8rem, env(safe-area-inset-bottom)); left: max(0.8rem, env(safe-area-inset-left)); right: max(0.8rem, env(safe-area-inset-right));
    display: flex; flex-direction: column-reverse; align-items: center; justify-content: flex-end; gap: 0.4rem;
  }
  .canto :global(button) { width: min(100%, 22rem); }
  .segurar-igual {
    display: grid; place-items: center; min-height: 4rem; padding: 0 1rem; box-sizing: border-box; border-radius: 1rem; border: 0.1875rem solid white;
    background: rgb(0 0 0 / 0.55); color: white; font-size: 1.3rem; font-weight: 700; cursor: pointer;
  }
  .segurar-igual:focus-visible { outline: 0.25rem solid var(--foco); outline-offset: 0.2rem; }
  :global(:root[data-tema="alto-contraste"]) .segurar-igual { background: black; }
  .dica, .aviso-video { margin: 0; padding: 0.5rem 0.7rem; border-radius: 0.6rem; background: black; color: white; border: 0.125rem solid white; font-weight: 600; }
  .aviso-energia { margin: 0; position: absolute; left: max(0.8rem, env(safe-area-inset-left)); right: max(0.8rem, env(safe-area-inset-right)); bottom: max(5rem, env(safe-area-inset-bottom)); padding: 0.4rem 0.7rem; border-radius: 0.6rem; background: black; color: white; border: 0.0625rem solid white; font-size: 0.9rem; text-align: center; opacity: 0.9; z-index: 2; }
  .aviso-video { position: absolute; left: max(0.8rem, env(safe-area-inset-left)); right: max(0.8rem, env(safe-area-inset-right)); top: max(0.8rem, env(safe-area-inset-top)); }
</style>
