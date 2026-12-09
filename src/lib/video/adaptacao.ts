// A adaptação automática da gravação à energia (A2 da auditoria, o caso do problema original: gravar com a bateria baixa perdia fps). Com a bateria em 15% ou
// menos fora da tomada, a economia de energia ligada ou o aparelho quente (estado térmico 2, "moderado", ou mais), a tela cheia aplica sozinha, SÓ NESTA
// gravação (nada é guardado): o modo leve (overlay ao vivo no essencial e cronômetro a 10 Hz), a prévia sem imagem na corrida e um teto de 1080p30 na
// câmera. Nunca sobe a qualidade escolhida (720p30 continua 720p30). A pessoa pode desligar a adaptação no Laboratório (`adaptarAEnergia`).
//
// Só funções puras: a decisão (`planoDeAdaptacao`), a reavaliação no enquadrar (`reavaliarPlano`, só para mais adaptação), o que vale na tela somando as
// preferências (`efeitosDaSessao`), o aviso da faixa (`avisoDaTela`) e o que entra no relatório de desempenho (`contextoDaAdaptacao`).
import { avisoDeEnergia, bateriaBaixa, type EstadoDeBateria } from "../energia";
import { previaSemImagemEfetiva } from "../modoLeve";
import { normalizarQualidade, type Altura, type Qualidade } from "./formato";

/** A partir de qual `PowerManager.currentThermalStatus` a gravação se adapta: 2 = THERMAL_STATUS_MODERATE (o limiar ainda precisa de calibração no aparelho). */
export const TERMICO_DE_ADAPTACAO = 2;
/** O teto da qualidade numa gravação adaptada. */
export const TETO_DA_ADAPTACAO: Qualidade = { altura: 1080, fps: 30 };

export type MotivoDaAdaptacao = "economia" | "bateria" | "termico";
/** O que a decisão lê: a bateria (`navigator.getBattery`), a economia e o térmico (ponte `NkEnergia`), a chave do Laboratório e a qualidade escolhida em Ajustes. */
export type EntradaDaAdaptacao = { bateria: EstadoDeBateria | null; economia: boolean | null; termico: number | null; adaptar: boolean; qualidade: Qualidade };
/** `motivos` vazio = sem adaptação. `qualidade` é a que a câmera pede (com o teto, se adaptada). */
export type PlanoDeAdaptacao = { motivos: MotivoDaAdaptacao[]; leve: boolean; previaSemImagem: boolean; qualidade: Qualidade };

/** Por que adaptar, na ordem em que a faixa os cita (o primeiro é o que ela mostra). Dado nulo (o aparelho não diz) não é motivo. */
export function motivosDeAdaptacao(e: Pick<EntradaDaAdaptacao, "bateria" | "economia" | "termico">): MotivoDaAdaptacao[] {
  const m: MotivoDaAdaptacao[] = [];
  if (e.economia === true) m.push("economia");
  if (bateriaBaixa(e.bateria)) m.push("bateria");
  if (e.termico !== null && e.termico >= TERMICO_DE_ADAPTACAO) m.push("termico");
  return m;
}

/** A qualidade com o teto de 1080p30: 4K vira 1080p e 60 fps vira 30; o que já está abaixo fica como está. */
export const comTeto = (q: Qualidade): Qualidade =>
  normalizarQualidade({ altura: Math.min(q.altura, TETO_DA_ADAPTACAO.altura) as Altura, fps: Math.min(q.fps, TETO_DA_ADAPTACAO.fps) as Qualidade["fps"] });

/** O plano desta gravação: com algum motivo e a chave ligada, modo leve, prévia sem imagem na corrida e o teto; senão, nada muda. */
export function planoDeAdaptacao(e: EntradaDaAdaptacao): PlanoDeAdaptacao {
  const motivos = e.adaptar ? motivosDeAdaptacao(e) : [];
  const adaptada = motivos.length > 0;
  return { motivos, leve: adaptada, previaSemImagem: adaptada, qualidade: adaptada ? comTeto(e.qualidade) : normalizarQualidade(e.qualidade) };
}

/** No enquadrar (o térmico pode subir): um plano já adaptado fica como está (nunca desfaz nem troca a câmera de novo); senão vale a decisão com a leitura nova. */
export const reavaliarPlano = (anterior: PlanoDeAdaptacao, e: EntradaDaAdaptacao): PlanoDeAdaptacao => (anterior.motivos.length > 0 ? anterior : planoDeAdaptacao(e));

/**
 * O que vale na tela somando as preferências e o plano: o modo leve (o de Ajustes ou o da adaptação) e a prévia sem imagem na corrida (a do Laboratório, a
 * do modo leve com a prévia, ou a da adaptação). Só o `semImagem` do <Previa>: o `fluxo` nunca é zerado.
 */
export function efeitosDaSessao(lab: { previaSemImagem: boolean; modoLeveComPrevia: boolean }, leveDeAjustes: boolean, plano: PlanoDeAdaptacao): { leve: boolean; semImagemNaCorrida: boolean } {
  const leve = leveDeAjustes || plano.leve;
  return { leve, semImagemNaCorrida: previaSemImagemEfetiva(lab, leve) || plano.previaSemImagem };
}

/** A faixa da tela cheia: "a gravação foi adaptada" (com o primeiro motivo), ou o aviso antigo de energia quando a adaptação está desligada. */
export type AvisoDaEnergia = { adaptada: true; motivo: MotivoDaAdaptacao } | { adaptada: false };

export function avisoDaTela(plano: PlanoDeAdaptacao, energia: { bateria: EstadoDeBateria | null; economia: boolean | null }): AvisoDaEnergia | null {
  const [motivo] = plano.motivos;
  if (motivo) return { adaptada: true, motivo };
  return avisoDeEnergia(energia.bateria, energia.economia) ? { adaptada: false } : null;
}

/** A adaptação no relatório de desempenho: os motivos e a qualidade que a pessoa escolheu (a `qualidadePedida` do relatório já é a com o teto). */
export type AdaptacaoNoRelatorio = { motivos: MotivoDaAdaptacao[]; qualidadeEscolhida: Qualidade };

/** Os campos do relatório que a adaptação muda: a qualidade pedida à câmera, o modo leve e a prévia sem imagem EFETIVOS e, se houve, a adaptação. */
export function contextoDaAdaptacao(plano: PlanoDeAdaptacao, efeitos: { leve: boolean; semImagemNaCorrida: boolean }, escolhida: Qualidade) {
  const base = { qualidadePedida: plano.qualidade, modoLeve: efeitos.leve, previaSemImagem: efeitos.semImagemNaCorrida };
  const adaptacao: AdaptacaoNoRelatorio | undefined = plano.motivos.length > 0 ? { motivos: [...plano.motivos], qualidadeEscolhida: escolhida } : undefined;
  return adaptacao ? { ...base, adaptacao } : base;
}
