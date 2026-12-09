// SPIKE S1, passo 3 (EXPERIMENTAL, descartável): as partes do relatório de uma execução da gravação (detector, vídeo B e áudio A).
import { BITS_POR_SEGUNDO } from "../audioComum";
import { bytesPorSegundo, derivaDoRelogio, intervalosEntreEstalos, razaoDoEsperado, type AmostraDeRelogio } from "./estatisticas";
import type { AudioAberto } from "./gravacaoAudio";
import { VIDEO_BITS_POR_SEGUNDO, type GravadorB, type VideoAberto, type contarEnquantoGrava } from "./gravacaoVideo";
import type { Entrada } from "./relatorio";
import { FPS_DO_MODO, entregouTaxa, type Modo } from "./restricoes";
import type { Bateria } from "./util";

/** O que a gravação mediu: as amostras do relógio, o vídeo B (blob, gravador, duração e fps) e os `getSettings()` do fim. */
export type Medido = { amostras: AmostraDeRelogio[]; blobB: Blob | null; gravadorB: GravadorB | null; segundosB: number; fps: ReturnType<ReturnType<typeof contarEnquantoGrava>["parar"]> | null; settingsFim: MediaTrackSettings | null };

export function relatarDetector(audio: AudioAberto): Entrada {
  const rel = audio.estalos.map((e) => ({ ...e, relS: Math.round((e.tempoCtxS - audio.inicioCtxS) * 1000) / 1000 }));
  return { disparos: rel.length, eventos: rel, intervalosMs: intervalosEntreEstalos(rel.map((e) => e.tempoCtxS)) };
}

export function relatarVideoB({ p, video, m, reproducao }: { p: { modo: Modo; segundos: number }; video: VideoAberto; m: Medido; reproducao: Entrada | null }): Entrada {
  const bytes = m.blobB?.size ?? 0;
  const pedida = FPS_DO_MODO[p.modo] ?? 0;
  return {
    mimePedido: m.gravadorB?.mimePedido ?? null, mimeDoGravador: m.gravadorB?.gravador.mimeType ?? null, tipoDoBlob: m.blobB?.type ?? null,
    bytes, pedacos: m.gravadorB?.pedacos.length ?? 0, bytesPorSegundo: bytesPorSegundo(bytes, m.segundosB),
    razaoDoEsperado: razaoDoEsperado({ bytes, segundos: m.segundosB, bits: VIDEO_BITS_POR_SEGUNDO + BITS_POR_SEGUNDO }),
    segundosGravados: Math.round(m.segundosB * 100) / 100, segundosPedidos: p.segundos,
    settingsInicio: video.settingsInicio, settingsFim: m.settingsFim, primeiroQuadro: video.primeiroQuadro,
    resolucaoMudou: video.settingsInicio.width !== m.settingsFim?.width || video.settingsInicio.height !== m.settingsFim?.height,
    entregouTaxaPedida: entregouTaxa(pedida, video.settingsInicio.frameRate),
    fps: m.fps?.resumo ?? null, quadrosApresentados: m.fps?.quadrosApresentados ?? null, reproducao,
  };
}

export function relatarAudioA({ t, segundosPedidos, filtros }: { t: { blob: Blob; tipo: string; segundos: number } | null; segundosPedidos: number; filtros: boolean | null }): Entrada {
  const bytes = t?.blob.size ?? 0;
  return {
    mime: t?.tipo ?? null, tipoDoBlob: t?.blob.type ?? null, bytes, segundos: t ? Math.round(t.segundos * 100) / 100 : 0, segundosPedidos,
    bytesPorSegundo: bytesPorSegundo(bytes, t?.segundos ?? 0), razaoDoEsperado: razaoDoEsperado({ bytes, segundos: t?.segundos ?? 0, bits: BITS_POR_SEGUNDO }), filtrosDesligados: filtros,
  };
}

/** As amostras do relógio (perf em ms inteiros, áudio em ms de precisão) e a deriva entre os dois. */
export function relatarRelogio(amostras: AmostraDeRelogio[]): Entrada {
  return { amostras: amostras.map(arredondarAmostra), ...derivaDoRelogio(amostras) };
}

const arredondarAmostra = (a: AmostraDeRelogio) => ({ perfMs: Math.round(a.perfMs), ctxS: Math.round(a.ctxS * 1000) / 1000 });

const bateriaEmPct = (b: Bateria) => (b ? { nivelPct: Math.round(b.nivel * 100), carregando: b.carregando } : null);

export const relatarBateria = (antes: Bateria, depois: Bateria): Entrada => ({ antes: bateriaEmPct(antes), depois: bateriaEmPct(depois) });
