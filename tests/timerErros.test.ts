import { describe, expect, it } from "vitest";
import { timerPadrao } from "../src/lib/preferencias";
import { montar, nl } from "./timerFalsos";

// Os erros do Timer (permissão, microfone, apito, escuta interrompida), com os falsos de tests/timerFalsos.ts. O caminho feliz está em tests/timer.test.ts.

describe("Timer: erros", () => {
  it("permissão negada: erro 'negada', nada armado, e dá para tentar de novo", async () => {
    const e = new Error("x");
    e.name = "NotAllowedError";
    const { t, servico, escuta } = montar({ falhaNoMicrofone: e });
    await t.iniciar(timerPadrao());
    expect(t.instantaneo.estado).toBe("erro");
    expect(t.instantaneo.erro).toBe("negada");
    expect(servico.armar).not.toHaveBeenCalled();
    expect(escuta.soltar).toHaveBeenCalled();
    t.descartar();
    expect(t.instantaneo.estado).toBe("parado");
  });

  it("áudio perdido (ligação, outro app): cancela e avisa na tela", async () => {
    const { t, r, escuta, apito } = montar();
    await t.iniciar(timerPadrao());
    await nl();
    await r.avancar(1000);
    escuta.aoInterromper!();
    expect(t.instantaneo.estado).toBe("erro");
    expect(t.instantaneo.erro).toBe("audio_perdido");
    expect(apito.cancelar).toHaveBeenCalled();
    expect(r.pendentes).toBe(0);
  });

  it("interrupção sem tentativa em andamento é ignorada", () => {
    const { t, escuta } = montar();
    escuta.aoInterromper!();
    expect(t.instantaneo.estado).toBe("parado");
  });

  it("tocar de novo no botão durante uma tentativa não começa outra", async () => {
    const { t, escuta } = montar();
    await t.iniciar(timerPadrao());
    await nl();
    await t.iniciar(timerPadrao());
    expect(escuta.iniciar).toHaveBeenCalledTimes(1);
  });

  // CONS-022 (07·TMR-002): o worklet já roda enquanto o microfone ainda abre (`preparando`); um tom nesse intervalo não é o apito, e o detector só diz "apito"
  // uma vez, então precisa ser reaberto, senão o apito verdadeiro passa sem ser ouvido.
  it("um tom de apito em preparando não é o apito: reabre o detector e a tentativa segue", async () => {
    const { t, escuta, evento } = montar({ sorteio: 0.5 });
    let abrir!: () => void;
    escuta.iniciar.mockImplementationOnce(() => new Promise<void>((ok) => (abrir = ok)));
    const p = t.iniciar(timerPadrao());
    expect(t.instantaneo.estado).toBe("preparando");
    evento("apito", 10.1);
    expect(escuta.reabrirApito).toHaveBeenCalledTimes(1);
    expect(t.instantaneo.estado).toBe("preparando");
    abrir();
    await p;
    await nl();
    expect(t.instantaneo.estado).toBe("atraso"); // o tom espúrio não virou zero nem estragou a tentativa
    evento("apito", 12.52);
    expect(t.instantaneo.estado).toBe("escutando");
    expect(t.instantaneo.inicio).toBe("detectado");
  });

  it("um tom de apito com a tentativa parada ou já cancelada é ignorado (não reabre nada)", async () => {
    const { t, escuta, evento } = montar();
    evento("apito", 1);
    await t.iniciar(timerPadrao());
    t.cancelar();
    evento("apito", 2);
    expect(escuta.reabrirApito).not.toHaveBeenCalled();
  });

  // CONS-023 (07·TMR-001), decidido: a interrupção durante a escuta, com tiros já feitos, entrega o que foi detectado marcado como incompleto.
  it("áudio perdido durante a escuta, com disparos já feitos, entrega o parcial marcado como incompleto", async () => {
    const { t, r, escuta, evento } = montar({ sorteio: 0.5 });
    await t.iniciar(timerPadrao());
    await nl();
    await r.avancar(2500);
    evento("apito", 12.52);
    evento("disparo", 13.5);
    evento("disparo", 14.0);
    expect(t.instantaneo.disparosMs).toHaveLength(2);
    escuta.aoInterromper!();
    await nl();
    expect(t.instantaneo.estado).toBe("resultado");
    expect(t.instantaneo.erro).toBeNull();
    expect(t.instantaneo.resultado?.incompleta).toBe(true);
    expect(t.instantaneo.resultado?.disparosMs).toHaveLength(2);
    expect(escuta.parar).toHaveBeenCalledTimes(1); // pede o áudio parcial
  });

  it("áudio perdido durante a escuta SEM disparos continua sendo erro (não há o que guardar)", async () => {
    const { t, r, escuta, evento } = montar({ sorteio: 0.5 });
    await t.iniciar(timerPadrao());
    await nl();
    await r.avancar(2500);
    evento("apito", 12.52);
    escuta.aoInterromper!();
    expect(t.instantaneo.estado).toBe("erro");
    expect(t.instantaneo.erro).toBe("audio_perdido");
    expect(t.instantaneo.resultado).toBeNull();
  });

  it("uma tentativa que termina normalmente não vem marcada como incompleta", async () => {
    const { t, r, evento } = montar({ sorteio: 0.5 });
    await t.iniciar(timerPadrao());
    await nl();
    await r.avancar(2500);
    evento("apito", 12.52);
    evento("disparo", 13.5);
    await t.parar();
    expect(t.instantaneo.resultado?.incompleta).toBeUndefined();
  });
});
