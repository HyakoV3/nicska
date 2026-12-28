<script lang="ts">
  import LinhaComInfo from "./LinhaComInfo.svelte";
  import Aviso from "./Aviso.svelte";
  import { i18n } from "./i18n/index.svelte";
  import { lerCamerasFisicas, type CameraFisica } from "./video/cameraFisica";
  import { fpsDeAltaVelocidadeNo, fpsMaximoNo } from "./video/cameraFisicaTeto";
  import { rodarDiagnostico, type ProgressoDoDiagnostico, type RelatorioDaCamera } from "./video/cameraDiagnostico";
  import { nomeDoTeste, type RoteiroDoTeste } from "./video/cameraEstrategias";
  import type { ResultadoDoTeste } from "./video/cameraTeste";

  // Ajustes → Diagnóstico da câmera: lê o que o hardware declara (ponte NkCamera) e roda uma varredura de pedidos no <video> abaixo, medindo o fps que o <video>
  // apresenta, o que a faixa produz e o que sai no arquivo gravado. O resumo em texto no fim é o que a pessoa copia para colar de volta.
  const t = (c: Parameters<typeof i18n.t>[0], p?: Record<string, string | number>) => i18n.t(c, p);
  const TAMANHOS = { 720: { largura: 1280, altura: 720 }, 1080: { largura: 1920, altura: 1080 } } as const;

  let previa = $state<HTMLVideoElement>();
  let hardware = $state<CameraFisica[] | null>(null);
  let leu = $state(false);
  let resultados = $state<ResultadoDoTeste[]>([]);
  let relatorio = $state<RelatorioDaCamera | null>(null);
  let rodando = $state(false);
  let progresso = $state<{ feito: number; total: number; pedido: string | null } | null>(null);
  let erro = $state<string | null>(null);
  let aviso = $state<string | null>(null);
  let naoCopiado = $state<string | null>(null);

  const fpsDe = (q: { fps: number | null } | null) => (q?.fps == null ? "—" : `${Math.round(q.fps)}`);
  const configDe = (r: ResultadoDoTeste) => (r.configurado ? `${r.configurado.largura ?? "?"}×${r.configurado.altura ?? "?"} @ ${r.configurado.fps ?? "?"}` : "—");
  const mensagem = (e: unknown): string => (e instanceof Error ? `${e.name}: ${e.message}` : String(e));
  const rapidoTexto = (rapido: number | null): string => (rapido === null ? "" : ` (rápido ${rapido})`);

  const linhaDaAltura = (c: CameraFisica, altura: 720 | 1080): string =>
    `${altura}p: ${fpsMaximoNo(c, TAMANHOS[altura]) ?? "?"}${rapidoTexto(fpsDeAltaVelocidadeNo(c, TAMANHOS[altura]))}`;

  /** A linha de uma câmera: 720p e 1080p no pipeline normal, com a alta velocidade entre parênteses. */
  const hardwareLinha = (c: CameraFisica): string => `${c.lente} (id ${c.id}, ${c.nivel}) · ${([720, 1080] as const).map((altura) => linhaDaAltura(c, altura)).join(" · ")}`;

  function lerHardware() {
    hardware = lerCamerasFisicas();
    leu = true;
    erro = null;
  }

  function preparar() {
    rodando = true;
    erro = null;
    aviso = null;
    naoCopiado = null;
    resultados = [];
    relatorio = null;
    progresso = null;
  }

  function aplicarProgresso(p: ProgressoDoDiagnostico) {
    if (p.resultado) resultados = [...resultados, p.resultado];
    progresso = { feito: p.feito, total: p.total, pedido: p.pedido ? nomeDoTeste(p.pedido) : null };
  }

  function concluir() {
    if (relatorio) hardware = relatorio.hardware;
    leu = true;
    aviso = t("ajustes.cam_diag_pronto");
  }

  function parar() {
    rodando = false;
    progresso = null;
  }

  // Um controlador por varredura: Cancelar e o desmonte da tela abortam, e a varredura solta a câmera, o gravador e os quadros antes de rejeitar.
  let controle: AbortController | null = null;
  $effect(() => () => controle?.abort());

  async function rodar(roteiro: RoteiroDoTeste) {
    if (rodando || !previa) return;
    preparar();
    const ctrl = new AbortController();
    controle = ctrl;
    const opcoes = { roteiro, camera: "traseira" as const, duracaoMs: 2000, video: previa, signal: ctrl.signal };
    try {
      relatorio = await rodarDiagnostico(opcoes, aplicarProgresso);
      concluir();
    } catch (e) {
      if (ctrl.signal.aborted) aviso = t("ajustes.cam_diag_cancelado");
      else erro = mensagem(e);
    } finally {
      parar();
    }
  }

  async function copiar() {
    if (!relatorio) return;
    aviso = null;
    naoCopiado = null;
    const texto = JSON.stringify(relatorio, null, 2);
    try {
      await navigator.clipboard.writeText(texto);
      aviso = t("ajustes.cam_diag_copiado");
    } catch {
      naoCopiado = texto;
      aviso = t("ajustes.cam_diag_copiar_falhou");
    }
  }
</script>

<LinhaComInfo curto={t("ajustes.cam_diag_ajuda_curto")} completo={t("ajustes.cam_diag_ajuda")} id="ajuda-ajustes-cam-diag-ajuda" />
<LinhaComInfo curto={t("ajustes.cam_diag_permissao_curto")} completo={t("ajustes.cam_diag_permissao")} id="ajuda-cam-permissao" />

<div class="botoes">
  <button class="botao" onclick={lerHardware} disabled={rodando}>{t("ajustes.cam_diag_ler")}</button>
  <button class="botao primario" onclick={() => rodar("rapido")} disabled={rodando}>{t("ajustes.cam_diag_rapido")}</button>
  <button class="botao" onclick={() => rodar("completo")} disabled={rodando}>{t("ajustes.cam_diag_completo")}</button>
  {#if rodando}<button class="botao" onclick={() => controle?.abort()}>{t("ajustes.cam_diag_cancelar")}</button>{/if}
</div>

{#if progresso}
  <p class="meta" role="status">{t("ajustes.cam_diag_rodando", { feito: progresso.feito, total: progresso.total, pedido: progresso.pedido ?? "…" })}</p>
{/if}
{#if erro}<Aviso tipo="erro">{t("ajustes.cam_diag_erro", { erro })}</Aviso>{/if}
{#if aviso}<Aviso tipo="sucesso">{aviso}</Aviso>{/if}

<!-- O <video> fica sempre no DOM (é nele que a medição conta os quadros); durante a varredura, mostra a câmera de verdade. -->
<!-- svelte-ignore a11y_media_has_caption -->
<video bind:this={previa} class="previa" muted playsinline></video>

{#if leu}
  <h3>{t("ajustes.cam_diag_hardware")}</h3>
  {#if hardware === null}
    <p class="meta">{t("ajustes.cam_diag_sem_ponte")}</p>
  {:else if hardware.length === 0}
    <p class="meta">{t("ajustes.cam_diag_sem_camera")}</p>
  {:else}
    <ul class="hardware">{#each hardware as c (c.id)}<li>{hardwareLinha(c)}</li>{/each}</ul>
  {/if}
{/if}

{#if resultados.length > 0}
  <h3>{t("ajustes.cam_diag_resultados")}</h3>
  <div class="rolagem">
    <table>
      <thead>
        <tr>
          <th>{t("ajustes.cam_diag_col_pedido")}</th>
          <th>{t("ajustes.cam_diag_col_config")}</th>
          <th>{t("ajustes.cam_diag_col_video")}</th>
          <th>{t("ajustes.cam_diag_col_trilha")}</th>
          <th>{t("ajustes.cam_diag_col_arquivo")}</th>
          <th>{t("ajustes.cam_diag_col_luz")}</th>
        </tr>
      </thead>
      <tbody>
        {#each resultados as r (r.nome)}
          <tr class:falhou={!r.ok}>
            <td>{r.nome}</td>
            <td>{configDe(r)}</td>
            <td>{fpsDe(r.video)}</td>
            <td>{fpsDe(r.trilha)}</td>
            <td>{fpsDe(r.arquivo)}</td>
            <td>{r.luminancia ?? "—"}</td>
          </tr>
          {#if r.erro}<tr><td colspan="6" class="erro">{r.erro}</td></tr>{/if}
        {/each}
      </tbody>
    </table>
  </div>
{/if}

{#if relatorio}
  <h3>{t("ajustes.cam_diag_resumo")}</h3>
  <ul class="resumo">{#each relatorio.resumo.linhas as linha}<li>{linha}</li>{/each}</ul>
  <p class="conclusao"><strong>{t("ajustes.cam_diag_conclusao")}:</strong> {relatorio.resumo.conclusao}</p>
  <button class="botao" onclick={copiar}>{t("ajustes.cam_diag_copiar")}</button>
  {#if naoCopiado}<textarea class="texto" readonly rows="8" aria-label={t("ajustes.cam_diag_copiar")} value={naoCopiado}></textarea>{/if}
{/if}

<style>
  .botoes { display: grid; gap: 0.5rem; margin: 0.6rem 0; }
  .previa { display: block; width: 100%; max-height: 12rem; margin: 0.4rem 0 0.8rem; border-radius: 0.75rem; background: var(--superficie); object-fit: contain; }
  .hardware, .resumo { margin: 0.3rem 0 0.8rem; padding-left: 1.1rem; display: grid; gap: 0.25rem; font-size: 0.9rem; }
  .rolagem { overflow-x: auto; margin-bottom: 0.8rem; }
  table { border-collapse: collapse; width: 100%; font-size: 0.85rem; font-variant-numeric: tabular-nums; }
  th, td { padding: 0.35rem 0.5rem; text-align: right; white-space: nowrap; border-bottom: 0.0625rem solid var(--borda-controle); }
  th:first-child, td:first-child { text-align: left; }
  tr.falhou td { color: var(--perigo); }
  td.erro { text-align: left; white-space: normal; font-size: 0.8rem; }
  .conclusao { margin: 0.4rem 0 0.8rem; }
  .texto { width: 100%; box-sizing: border-box; margin-top: 0.5rem; font: 0.8rem/1.3 monospace; }
</style>
