// As preferências do Laboratório (Ajustes → Laboratório) e os relatórios de desempenho guardados. preferencias.ts reexporta tudo.
import { guardar, lerObjeto } from "./preferenciasArmazenamento";
import { acrescentarRelatorio, relatoriosDoTexto } from "./video/desempenhoLista";
import type { RelatorioDeDesempenho } from "./video/desempenhoTipos";

/**
 * O laboratório de desempenho (Ajustes → Laboratório): chaves só para DIAGNÓSTICO da gravação ao vivo na tela cheia, para achar o que trava no aparelho.
 * `overlayAoVivo` (padrão ligado): desligado, a tela cheia mostra só a câmera e o botão (nenhum overlay); `taxaHz` (60, 30 ou 10; padrão 30): quantas vezes
 * por segundo o cronômetro do overlay se atualiza; `medirDesempenho` (padrão ligado): grava um relatório de cada gravação (video/desempenho.ts);
 * `gravarVideo` (padrão sim): não = a câmera e a prévia abrem, mas o vídeo não é gravado (isola o custo da codificação; o áudio e o detector seguem).
 * `previaSemImagem` (padrão desligado, EXPERIMENTAL): com a tentativa correndo, a tela cheia solta a imagem da câmera do <video> (a faixa continua viva para o
 * gravador) para poupar CPU; o vídeo gravado não muda, mas o fps entregue medido pelo <video> some (o relatório marca isso).
 * `bloqueiosDeToque` (padrão ligado = como desde o 0.1.3): desligado, a tela cheia deixa de aplicar `touch-action: none` e `user-select: none` (e o
 * `touch-action` do <html> fica livre enquanto ela está aberta), para comparar com o 0.1.2 no mesmo APK (§8b das pendências). O viewport não muda.
 * `modoLeveComPrevia` (padrão desligado, EXPERIMENTAL): com o modo leve ligado, a prévia também fica sem imagem na corrida (como `previaSemImagem`), para o
 * cenário V4 de docs/medicoes-desempenho.md ser uma rodada só. Sem o modo leve, não faz nada.
 * `adaptarAEnergia` (padrão LIGADO, o objetivo do app): com bateria baixa, economia de energia ou calor, a gravação se adapta sozinha naquela vez (modo leve,
 * prévia sem imagem na corrida e no máximo 1080p30; video/adaptacao.ts). Desligado, grava sempre na qualidade escolhida.
 * `latenciaDaEscuta` (padrão "interactive" = como sempre, A12): o `latencyHint` do AudioContext da escuta; "balanced" serve para medir se poupa energia e
 * fps sem mudar a precisão do apito (cenário V3 de docs/medicoes-desempenho.md). Preferência guardada antes da chave existir lê "interactive".
 * Qualquer valor inválido guardado vale o padrão.
 */
export const TAXAS_DO_CRONOMETRO = [60, 30, 10] as const;
export type TaxaDoCronometro = (typeof TAXAS_DO_CRONOMETRO)[number];
export const LATENCIAS_DA_ESCUTA = ["interactive", "balanced"] as const;
export type LatenciaDaEscuta = (typeof LATENCIAS_DA_ESCUTA)[number];
export type PrefsLaboratorio = { overlayAoVivo: boolean; taxaHz: TaxaDoCronometro; medirDesempenho: boolean; gravarVideo: boolean; previaSemImagem: boolean; bloqueiosDeToque: boolean; modoLeveComPrevia: boolean; adaptarAEnergia: boolean; latenciaDaEscuta: LatenciaDaEscuta };

const CHAVE_LABORATORIO = "prefs.laboratorio";
const CHAVES_BOOLEANAS = ["overlayAoVivo", "medirDesempenho", "gravarVideo", "previaSemImagem", "bloqueiosDeToque", "modoLeveComPrevia", "adaptarAEnergia"] as const;

export const laboratorioPadrao = (): PrefsLaboratorio => ({ overlayAoVivo: true, taxaHz: 30, medirDesempenho: true, gravarVideo: true, previaSemImagem: false, bloqueiosDeToque: true, modoLeveComPrevia: false, adaptarAEnergia: true, latenciaDaEscuta: "interactive" });

export function lerLaboratorio(): PrefsLaboratorio {
  const p = laboratorioPadrao();
  const o = lerObjeto(CHAVE_LABORATORIO) ?? {};
  for (const k of CHAVES_BOOLEANAS) if (typeof o[k] === "boolean") p[k] = o[k];
  const hz = (TAXAS_DO_CRONOMETRO as readonly unknown[]).find((x) => x === o.taxaHz);
  if (hz !== undefined) p.taxaHz = hz as TaxaDoCronometro;
  const latencia = LATENCIAS_DA_ESCUTA.find((x) => x === o.latenciaDaEscuta);
  if (latencia !== undefined) p.latenciaDaEscuta = latencia;
  return p;
}

export function salvarLaboratorio(p: PrefsLaboratorio) {
  guardar(CHAVE_LABORATORIO, p);
}

/** Os relatórios de desempenho das últimas gravações (`diag.desempenho`), do mais novo ao mais velho; lidos com tolerância (o que não presta é descartado). */
const CHAVE_DESEMPENHO = "diag.desempenho";

export function lerRelatoriosDeDesempenho(): RelatorioDeDesempenho[] {
  try {
    return relatoriosDoTexto(localStorage.getItem(CHAVE_DESEMPENHO));
  } catch {
    return [];
  }
}

/** Põe o relatório no topo da lista guardada (no máximo 10 e um limite de tamanho: os mais velhos saem). Devolve a lista nova. */
export function guardarRelatorioDeDesempenho(r: RelatorioDeDesempenho): RelatorioDeDesempenho[] {
  const lista = acrescentarRelatorio(lerRelatoriosDeDesempenho(), r);
  guardar(CHAVE_DESEMPENHO, lista);
  return lista;
}

export function apagarRelatoriosDeDesempenho() {
  guardar(CHAVE_DESEMPENHO, []);
}
