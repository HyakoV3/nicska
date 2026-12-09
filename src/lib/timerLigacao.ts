// A ligação do Timer da aba (src/lib/Timer.svelte): cria a escuta, o apito e o gravador de vídeo, monta o Timer e o prende ao app (segundo plano, serviço Android, vídeo).
import { armazenamento } from "./armazenamento";
import { Apito } from "./apito";
import { Escuta } from "./escuta";
import { contextoDaEscuta } from "./escutaOperacoes";
import type { Instantaneo } from "./timer";
import { criarTimerDoApp } from "./timerDoApp";
import { cancelarAoEsconder, interromperVideoAoEsconder, ligarServicoAndroid } from "./timerCicloDeVida";
import { GravadorDeVideo } from "./video/gravadorDeVideo";

/** Monta o Timer da aba. `protegida` lê se o serviço do Android assumiu a escuta; `soltar` desfaz tudo ao sair da aba. */
export function ligarTimerDaAba(aoMudar: (i: Instantaneo) => void, aoProteger: (p: boolean) => void, protegida: () => boolean) {
  const escuta = new Escuta();
  const apito = new Apito({ compartilhado: true, contexto: () => contextoDaEscuta(escuta)! });
  const video = new GravadorDeVideo(armazenamento);
  const timer = criarTimerDoApp({ escuta, apito, video, aoProteger });
  timer.aoMudar = aoMudar;
  const soltarEsconder = cancelarAoEsconder(timer, protegida);
  const soltarServico = ligarServicoAndroid(timer, aoProteger);
  const soltarVideo = interromperVideoAoEsconder(video);
  const soltar = () => {
    soltarEsconder();
    soltarServico();
    soltarVideo();
    timer.cancelar();
    escuta.soltar();
  };
  return { escuta, video, timer, soltar };
}
