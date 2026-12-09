<script lang="ts">
  import OverlayDoVideo from "./OverlayDoVideo.svelte";
  import { armazenamento } from "./armazenamento";
  import type { Percurso } from "./documento";
  import { i18n } from "./i18n/index.svelte";
  import { lerLaboratorio, lerOverlay } from "./preferencias";
  import { taxaEfetiva } from "./modoLeve";
  import { lerAtirador } from "./registro";
  import type { Instantaneo } from "./timer";
  import { dadosAoVivo, opcoesAoVivo, opcoesEssenciais, tempoAoVivoS } from "./video/aoVivo";
  import { ligarLacoDoCronometro } from "./video/lacoAoVivo";

  // O overlay AO VIVO da tela cheia (V2b): o mesmo OverlayDoVideo da Revisão, por cima da câmera, com STAND BY antes do apito e depois o cronômetro, os
  // splits e os disparos do Timer na hora. Só visual: o vídeo é gravado cru e o overlay da Revisão é redesenhado com os disparos revisados. O cronômetro
  // anda no relógio do áudio da escuta, o mesmo dos disparos; fora da escuta o laço nem roda. O laço só ATRIBUI o tempo quando o centésimo
  // mostrado mudou e passou o intervalo da taxa do Laboratório (padrão 30 Hz): nada de redesenhar o overlay inteiro a cada quadro da tela, por cima da câmera e dos
  // dois gravadores (deveAtualizar, video/aoVivo.ts). Abaixo de 60 Hz ele nem acorda a cada quadro: um temporizador alinhado à taxa (A7, video/lacoAoVivo.ts).
  let { snap, agoraDaEscutaS, percursoId, leve }: {
    snap: Instantaneo;
    /** O relógio do áudio da escuta agora (s), ou nulo sem escuta. */
    agoraDaEscutaS: () => number | null;
    percursoId: string | null;
    /** Modo leve (L-01), o de Ajustes ou o da adaptação à energia (A2), lido pela tela cheia ao abrir: só o essencial na tela, em caixas opacas (A4), e o cronômetro a no máximo 10 Hz; o vídeo e o overlay da Revisão não mudam. */
    leve: boolean;
  } = $props();

  const opcoes = $derived(leve ? opcoesEssenciais() : opcoesAoVivo(lerOverlay()));
  const atirador = lerAtirador(i18n.t("atirador.padrao"));
  /** A data do cabeçalho: hoje (a tentativa começa agora). */
  const data = new Date().toISOString();
  let percurso = $state<Percurso | null>(null);
  let tempoS = $state(-1);
  const taxaHz = $derived(taxaEfetiva(lerLaboratorio().taxaHz, leve));
  // Só o que o cronômetro usa, como valores simples: o laço não recomeça a cada disparo (o `snap` é um objeto novo a cada um).
  const estado = $derived(snap.estado);
  const zeroS = $derived(snap.zeroS);
  const dados = $derived(dadosAoVivo(snap, { atirador, percurso: percurso?.nome, divisao: percurso?.divisao, data }));

  // O nome e a divisão do percurso escolhido, para o cabeçalho.
  $effect(() => {
    const pid = percursoId;
    if (!pid) return void (percurso = null);
    let vivo = true;
    armazenamento.percursos().then((ps) => vivo && (percurso = ps.find((p) => p.id === pid) ?? null), () => {});
    return () => void (vivo = false);
  });
  // O cronômetro: um quadro por vez enquanto a escuta corre; antes dela, STAND BY (-1).
  $effect(() => {
    const e = estado;
    const z = zeroS;
    const ler = () => tempoAoVivoS(e, { zeroS: z, agoraS: agoraDaEscutaS() });
    const inicial = ler();
    tempoS = inicial;
    // Nunca ler `tempoS` aqui dentro: o efeito o escreve, e lê-lo o tornaria dependência (cada atualização reiniciaria o laço e anularia o limite de taxa).
    if (e === "escutando") return ligarLacoDoCronometro({ ler, mostrar: (s) => (tempoS = s), inicialS: inicial, taxaHz });
  });
</script>

<OverlayDoVideo {tempoS} {dados} {opcoes} reservaBaixo opaco={leve} />
