// Os falsos dos testes do medidor de desempenho (tests/desempenho*.test.ts): relógio, rAF e observadores falsos, o contexto do relatório e um relatório pronto.
import { MedidorDeDesempenho, ambienteDoAparelho, type ContextoDoRelatorio, type DepsDoMedidor, type RelatorioDeDesempenho } from "../src/lib/video/desempenho";
import { laboratorioPadrao, overlayPadrao } from "../src/lib/preferencias";

// Relógio, rAF e observadores falsos.
export function montar(extra: Partial<DepsDoMedidor> = {}) {
  let agora = 1000;
  const quadros: ((ts: number) => void)[] = [];
  const cancelados: number[] = [];
  const deps: DepsDoMedidor = {
    pedirQuadro: (cb) => (quadros.push(cb), quadros.length),
    cancelarQuadro: (id) => void cancelados.push(id),
    agora: () => agora,
    agoraIso: () => "2026-11-24T10:00:00.000Z",
    ...extra,
  };
  const m = new MedidorDeDesempenho(deps);
  /** Entrega um quadro com carimbo `ts` ao último callback pedido. */
  const quadro = (ts: number) => quadros[quadros.length - 1](ts);
  return { m, quadro, avancar: (ms: number) => (agora += ms), cancelados, quadros };
}
export const contexto = (): ContextoDoRelatorio => ({
  app: "0.1.4 (teste)",
  ambiente: ambienteDoAparelho({ navigator: { userAgent: "UA", hardwareConcurrency: 8, deviceMemory: 4 }, devicePixelRatio: 2.5, screen: { width: 1080, height: 2400 } }),
  qualidadePedida: { altura: 1080, fps: 60 },
  cameraPedida: "traseira",
  overlay: overlayPadrao(),
  laboratorio: laboratorioPadrao(),
});

export function relatorioFalso(quando: string, extra = ""): RelatorioDeDesempenho {
  const m = montar();
  m.m.iniciar(contexto());
  const r = m.m.parar()!;
  return { ...r, quando, app: r.app + extra };
}
