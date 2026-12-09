import { describe, expect, it, vi } from "vitest";
import { ESPERA_DO_APITO_MS, TEMPO_MAXIMO_MS, sortearAtraso } from "../src/lib/timer";
import { timerPadrao } from "../src/lib/preferencias";
import { MICROFONE, montar, nl } from "./timerFalsos";

// O caminho feliz do Timer (sorteio, atraso, apito, disparos, parar), com os falsos de tests/timerFalsos.ts. Os erros estão em tests/timerErros.test.ts; o modo vídeo, em tests/timerModoVideo.test.ts.

describe("sortearAtraso", () => {
  it("entre o mínimo e o máximo; fixo se iguais; extremos do sorteio", () => {
    expect(sortearAtraso({ minMs: 1000, maxMs: 4000 }, 0)).toBe(1000);
    expect(sortearAtraso({ minMs: 1000, maxMs: 4000 }, 0.5)).toBe(2500);
    expect(sortearAtraso({ minMs: 1000, maxMs: 4000 }, 1)).toBeLessThanOrEqual(4000);
    expect(sortearAtraso({ minMs: 2000, maxMs: 2000 }, 0.7)).toBe(2000);
    expect(sortearAtraso({ minMs: 4000, maxMs: 1000 }, 0)).toBe(1000);
  });
});

describe("Timer: uma tentativa completa", () => {
  it("parado → preparando → atraso → apito → escutando → resultado, com o apito detectado no microfone", async () => {
    const { t, r, escuta, apito, servico, evento, mudancas } = montar({ sorteio: 0.5 });
    expect(t.instantaneo.estado).toBe("parado");
    const inicio = t.iniciar(timerPadrao());
    expect(t.instantaneo.estado).toBe("preparando");
    await inicio;
    await nl();
    expect(t.instantaneo.estado).toBe("atraso");
    expect(t.instantaneo.atrasoMs).toBe(2500);
    expect(apito.agendar).toHaveBeenCalledWith(2.5);
    expect(servico.armar).toHaveBeenCalledTimes(1);
    expect(escuta.iniciar).toHaveBeenCalledWith({ sensibilidade: 0.6, tempoMortoMs: 60, esperarApito: true });

    await r.avancar(2500);
    expect(t.instantaneo.estado).toBe("apito");
    evento("apito", 12.52); // o microfone ouve o apito um pouco depois do agendado
    expect(t.instantaneo.estado).toBe("escutando");
    expect(t.instantaneo.inicio).toBe("detectado");
    expect(t.instantaneo.zeroS).toBe(12.52); // o cronômetro ao vivo da tela cheia do vídeo conta deste zero (V2b)

    evento("disparo", 12.52 + 1.48);
    evento("disparo", 12.52 + 1.73);
    expect(t.instantaneo.disparosMs).toEqual([1480, 1730]);
    await t.parar();
    expect(t.instantaneo.estado).toBe("resultado");
    const res = t.instantaneo.resultado!;
    expect(res.inicio).toBe("detectado");
    expect(res.disparosMs).toEqual([1480, 1730]);
    expect(res.resumo.total).toBe(1730);
    expect(res.resumo.splits).toEqual([250]);
    expect(res.atrasoMs).toBe(2500);
    expect(res.data).toBe("2026-11-22T10:00:00-03:00");
    expect(res.audio?.segundos).toBe(5);
    expect(res.zeroNoAudioS).toBeCloseTo(2.52, 6); // o zero (12,52 s no relógio do áudio) menos o começo da gravação (10 s)
    expect(servico.desarmar).toHaveBeenCalled();
    expect(mudancas.map((m) => m.estado)).toEqual(["preparando", "atraso", "apito", "escutando", "escutando", "escutando", "resultado"]);
  });

  it("um tom antes do instante agendado (voz, timer da baia vizinha) não é o apito: segue procurando o verdadeiro", async () => {
    const { t, r, escuta, evento } = montar({ sorteio: 0.5 }); // apito agendado para 12,5 s
    await t.iniciar(timerPadrao());
    r.avancar(1000);
    evento("apito", 11.2); // outro tom, bem antes
    expect(t.instantaneo.estado).toBe("atraso");
    expect(escuta.reabrirApito).toHaveBeenCalledTimes(1);
    r.avancar(1500);
    evento("apito", 12.52); // o nosso
    expect(t.instantaneo.estado).toBe("escutando");
    expect(t.instantaneo.inicio).toBe("detectado");
    evento("disparo", 13.52);
    expect(t.instantaneo.disparosMs).toEqual([1000]); // contado a partir do apito certo, não do tom falso
  });

  it("um tom depois da janela (o apito já passou) também é descartado, e o início vira estimado", async () => {
    const { t, r, escuta, evento } = montar({ sorteio: 0.5 });
    await t.iniciar(timerPadrao());
    r.avancar(2500);
    r.avancar(1500 + 10); // o app desiste e dá o início por estimado
    expect(t.instantaneo.inicio).toBe("estimado");
    evento("apito", 20); // já escutando: ignorado sem reabrir nada
    expect(escuta.reabrirApito).not.toHaveBeenCalled();
    expect(t.instantaneo.inicio).toBe("estimado");
  });

  it("o apito na borda da janela vale (50 ms antes do agendado)", async () => {
    const { t, r, evento } = montar({ sorteio: 0.5 });
    await t.iniciar(timerPadrao());
    r.avancar(2000);
    evento("apito", 12.5 - 0.05 + 0.001);
    expect(t.instantaneo.estado).toBe("escutando");
  });

  it("o aviso do Standby toca no começo do atraso e o atraso sorteado conta depois dele", async () => {
    const { t, r, avisar, apito, mudancas } = montar({ sorteio: 0.5, aviso: 150 });
    await t.iniciar(timerPadrao());
    expect(t.instantaneo.estado).toBe("atraso");
    expect(avisar).toHaveBeenCalledTimes(1);
    expect(apito.agendar).toHaveBeenCalledWith((150 + 2500) / 1000); // o aviso, e só então os 2,5 s sorteados
    expect(t.instantaneo.atrasoMs).toBe(2500); // o atraso mostrado é o sorteado, sem o aviso
    r.avancar(2500); // ainda não: faltam os 150 ms do aviso
    expect(t.instantaneo.estado).toBe("atraso");
    r.avancar(150);
    expect(t.instantaneo.estado).toBe("apito");
    expect(mudancas.map((m) => m.estado)).toContain("atraso");
  });

  it("sem aviso (duração 0) o atraso é o de sempre", async () => {
    const { t, apito } = montar({ sorteio: 0.5 });
    await t.iniciar(timerPadrao());
    expect(apito.agendar).toHaveBeenCalledWith(2.5);
  });

  it("se o aviso falhar (vibração, bipe), a tentativa segue sem ele", async () => {
    const { t, apito } = montar({ sorteio: 0.5, avisoFalha: true });
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});
    await t.iniciar(timerPadrao());
    expect(t.instantaneo.estado).toBe("atraso");
    expect(apito.agendar).toHaveBeenCalledWith(2.5);
    aviso.mockRestore();
  });

  it("cancelar durante o aviso não agenda apito nenhum", async () => {
    const { t, apito } = montar({ sorteio: 0.5 });
    const p = t.iniciar(timerPadrao());
    t.cancelar();
    await p;
    expect(apito.agendar).not.toHaveBeenCalled();
    expect(t.instantaneo.estado).toBe("parado");
  });

  it("disparos antes do apito no microfone não entram", async () => {
    const { t, r, evento } = montar();
    await t.iniciar(timerPadrao());
    await nl();
    await r.avancar(2500);
    evento("disparo", 5); // vizinho atirando antes do apito
    evento("apito", 12.52);
    evento("disparo", 12.52 + 1);
    expect(t.instantaneo.disparosMs).toEqual([1000]);
  });

  it("o apito não ouvido vira início estimado (instante agendado + latência de saída); disparos que chegaram antes entram", async () => {
    const { t, r, evento } = montar();
    await t.iniciar(timerPadrao());
    await nl();
    await r.avancar(2500);
    evento("disparo", 12.55 + 1); // chega antes de o app desistir do apito
    await r.avancar(ESPERA_DO_APITO_MS);
    expect(t.instantaneo.estado).toBe("escutando");
    expect(t.instantaneo.inicio).toBe("estimado");
    expect(t.instantaneo.disparosMs).toEqual([1000]); // zero estimado: 10 + 2,5 + 0,05 = 12,55 s
  });

  it("com fone: avisa, não espera o apito no microfone e o início é estimado", async () => {
    const { t, r, escuta } = montar({ fone: true });
    await t.iniciar(timerPadrao());
    await nl();
    expect(t.instantaneo.avisoDeFone).toBe(true);
    expect(escuta.iniciar).toHaveBeenCalledWith(expect.objectContaining({ esperarApito: false }));
    await r.avancar(2500 + 500);
    expect(t.instantaneo.estado).toBe("escutando");
    expect(t.instantaneo.inicio).toBe("estimado");
  });

  it("para sozinho depois de X s sem disparo, contados do último", async () => {
    const { t, r, evento } = montar();
    await t.iniciar({ ...timerPadrao(), silencioMs: 5000 });
    await nl();
    await r.avancar(2500);
    evento("apito", 12.52);
    await r.avancar(4000);
    evento("disparo", 12.52 + 4);
    await r.avancar(4900);
    expect(t.instantaneo.estado).toBe("escutando"); // o silêncio recomeçou no disparo
    await r.avancar(200);
    await nl();
    expect(t.instantaneo.estado).toBe("resultado");
    expect(t.instantaneo.resultado!.disparosMs).toEqual([4000]);
  });

  it("para sozinho no tempo máximo", async () => {
    const { t, r, evento } = montar();
    await t.iniciar({ ...timerPadrao(), silencioMs: 30000 });
    await nl();
    await r.avancar(2500);
    evento("apito", 12.52);
    for (let i = 0; i < 6; i++) await r.avancar(30000 - 1);
    await r.avancar(TEMPO_MAXIMO_MS);
    await nl();
    expect(t.instantaneo.estado).toBe("resultado");
  });

  it("depois do resultado, descartar volta ao início e uma nova tentativa começa", async () => {
    const { t, r, evento } = montar();
    await t.iniciar(timerPadrao());
    await nl();
    await r.avancar(2500);
    evento("apito", 12.52);
    await t.parar();
    expect(t.instantaneo.estado).toBe("resultado");
    t.descartar();
    expect(t.instantaneo.estado).toBe("parado");
    await t.iniciar(timerPadrao());
    expect(t.instantaneo.estado).not.toBe("parado");
  });
});

describe("Timer: cancelar em cada estado", () => {
  it("preparando (esperando o microfone): nada fica ligado quando o microfone chega", async () => {
    const { t, escuta } = montar();
    const p = t.iniciar(timerPadrao());
    t.cancelar();
    await p;
    await nl();
    expect(t.instantaneo.estado).toBe("parado");
    expect(escuta.soltar).toHaveBeenCalled();
  });

  it("atraso: cancela o apito agendado, solta tudo e não toca depois", async () => {
    const { t, r, apito, escuta, servico } = montar();
    await t.iniciar(timerPadrao());
    await nl();
    t.cancelar();
    expect(t.instantaneo.estado).toBe("parado");
    expect(apito.cancelar).toHaveBeenCalled();
    expect(escuta.soltar).toHaveBeenCalled();
    expect(servico.desarmar).toHaveBeenCalled();
    expect(r.pendentes).toBe(0);
  });

  it("apito: o botão Parar é o mesmo que cancelar", async () => {
    const { t, r } = montar();
    await t.iniciar(timerPadrao());
    await nl();
    await r.avancar(2500);
    expect(t.instantaneo.estado).toBe("apito");
    await t.parar();
    expect(t.instantaneo.estado).toBe("parado");
    expect(t.instantaneo.resultado).toBeNull();
  });

  it("escutando: cancelar descarta tudo, sem resultado", async () => {
    const { t, r, evento, escuta } = montar();
    await t.iniciar(timerPadrao());
    await nl();
    await r.avancar(2500);
    evento("apito", 12.52);
    evento("disparo", 13.5);
    t.cancelar();
    expect(t.instantaneo.estado).toBe("parado");
    expect(t.instantaneo.disparosMs).toEqual([]);
    expect(escuta.parar).not.toHaveBeenCalled();
    evento("disparo", 14); // eventos atrasados não ressuscitam a tentativa
    expect(t.instantaneo.disparosMs).toEqual([]);
  });

  it("depois do resultado: descartar", async () => {
    const { t, r, evento } = montar();
    await t.iniciar(timerPadrao());
    await nl();
    await r.avancar(2500);
    evento("apito", 12.52);
    await t.parar();
    t.cancelar();
    expect(t.instantaneo.estado).toBe("parado");
  });
});
