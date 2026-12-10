// A ligação do Timer da aba (src/lib/Timer.svelte): cria a escuta, o apito e o gravador de vídeo, monta o Timer e o prende ao app (segundo plano, serviço Android, vídeo).
import { armazenamento } from "./armazenamento";
import { Apito } from "./apito";
import { Escuta } from "./escuta";
import { contextoDaEscuta } from "./escutaOperacoes";
import type { Instantaneo, Timer } from "./timer";
import { criarTimerDoApp } from "./timerDoApp";
import { cancelarAoEsconder, interromperVideoAoEsconder, ligarServicoAndroid } from "./timerCicloDeVida";
import { GravadorDeVideo } from "./video/gravadorDeVideo";

/** Monta o Timer da aba. `protegida` lê se o serviço do Android assumiu a escuta; `soltar` desfaz tudo ao sair da aba. */
export function ligarTimerDaAba(aoMudar: (i: Instantaneo) => void, aoProteger: (p: boolean) => void, protegida: () => boolean) {
  const escuta = new Escuta();
  const apito = new Apito({ compartilhado: true, contexto: () => contextoDaEscuta(escuta) });
  const video = new GravadorDeVideo(armazenamento);
  const timer = criarTimerDoApp({ escuta, apito, video, aoProteger });
  timer.aoMudar = aoMudar;
  const ligados: (() => void)[] = [];
  const soltar = () => soltarDaAba(ligados, timer, escuta);
  try {
    ligarAoApp(ligados, timer, video, aoProteger, protegida);
  } catch (erro) {
    soltar(); // o que já foi ligado não pode vazar se uma ligação lançar
    throw erro;
  }
  return { escuta, video, timer, soltar };
}

/** Prende o Timer ao app, guardando em `ligados` cada desligar na hora em que a ligação dá certo (se uma lançar, as anteriores já estão na lista). */
function ligarAoApp(ligados: (() => void)[], timer: Timer, video: GravadorDeVideo, aoProteger: (p: boolean) => void, protegida: () => boolean): void {
  ligados.push(cancelarAoEsconder(timer, protegida));
  ligados.push(ligarServicoAndroid(timer, aoProteger));
  ligados.push(interromperVideoAoEsconder(video));
}

/** Desliga o que foi ligado ao app e depois cancela o Timer e solta a escuta. */
function soltarDaAba(ligados: (() => void)[], timer: Timer, escuta: Escuta): void {
  ligados.splice(0).forEach((desligar) => desligar());
  timer.cancelar();
  escuta.soltar();
}
