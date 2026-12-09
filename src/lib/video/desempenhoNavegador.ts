// A ligação do medidor de desempenho (desempenho.ts) com o navegador: requestAnimationFrame, PerformanceObserver("longtask"), o <video> da prévia e a câmera.
// O <video> é lido na hora (e religado quando muda, desempenhoReligar.ts): a prévia pode abrir depois do começo da medição ou ser recriada.
// Fino de propósito: a conta está no módulo puro.
import { abrirBateria, lerEnergia } from "../energia";
import { lerMemoria } from "../memoria";
import { ambienteDoAparelho, type AmbienteDoAparelho, type ConfigDaCamera, type DepsDoMedidor } from "./desempenho";
import { observarReligando } from "./desempenhoReligar";

/** De quanto em quanto tempo o medidor confere se o <video> da prévia (ou o fluxo dele) mudou (A8). Uma consulta ao DOM: barato. */
const CONFERIR_O_VIDEO_MS = 250;

const vigiarDeTemposEmTempos = (verificar: () => void): (() => void) => {
  const id = setInterval(verificar, CONFERIR_O_VIDEO_MS);
  return () => clearInterval(id);
};

/** As dependências reais. `video` e `fluxo` dizem onde olhar (a prévia e a câmera); podem devolver nulo. */
export function depsDoNavegador(onde: { video: () => HTMLVideoElement | null; fluxo: () => MediaStream | null }): DepsDoMedidor {
  return {
    pedirQuadro: (cb) => requestAnimationFrame(cb),
    cancelarQuadro: (id) => cancelAnimationFrame(id),
    agora: () => performance.now(),
    agoraIso: () => new Date().toISOString(),
    observarTarefasLongas: (cb) => {
      try {
        if (typeof PerformanceObserver === "undefined" || !PerformanceObserver.supportedEntryTypes?.includes("longtask")) return null;
        const o = new PerformanceObserver((lista) => lista.getEntries().forEach((e) => cb(e.duration)));
        o.observe({ type: "longtask" });
        return () => o.disconnect();
      } catch {
        return null;
      }
    },
    observarQuadrosEntregues: (cb, aoTrocar) => {
      if (typeof HTMLVideoElement === "undefined" || typeof HTMLVideoElement.prototype.requestVideoFrameCallback !== "function") return null;
      return observarReligando({ video: onde.video, vigiar: vigiarDeTemposEmTempos }, { quadro: cb, aoTrocar });
    },
    bateria: () => abrirBateria(),
    energia: () => lerEnergia(),
    memoria: () => lerMemoria(),
    qualidadeDoVideo: () => {
      const q = onde.video()?.getVideoPlaybackQuality?.();
      return q ? { descartados: q.droppedVideoFrames, total: q.totalVideoFrames } : null;
    },
    cameraReal: (): ConfigDaCamera | null => {
      const s = onde.fluxo()?.getVideoTracks()[0]?.getSettings?.();
      return s ? { largura: s.width ?? null, altura: s.height ?? null, fps: s.frameRate ?? null } : null;
    },
  };
}

/** O aparelho agora, dos globais da janela. */
export const ambienteDoNavegador = (): AmbienteDoAparelho => ambienteDoAparelho({ navigator: navigator as unknown as Record<string, unknown>, devicePixelRatio: window.devicePixelRatio, screen: window.screen });
