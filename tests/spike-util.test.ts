import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { esperarEvento, porSegundos } from "../src/lib/spike/util";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("esperarEvento (spike)", () => {
  it("o evento vindo dá verdadeiro e solta os ouvintes; o erro dá falso; o limite dá falso", async () => {
    const alvo = new EventTarget();
    const remover = vi.spyOn(alvo, "removeEventListener");
    const veio = esperarEvento({ alvo, nome: "seeked" }, 1000);
    alvo.dispatchEvent(new Event("seeked"));
    expect(await veio).toBe(true);
    expect(remover.mock.calls.map((c) => c[0])).toEqual(["seeked", "error"]);

    const erro = esperarEvento({ alvo, nome: "seeked" }, 1000);
    alvo.dispatchEvent(new Event("error"));
    expect(await erro).toBe(false);

    const limite = esperarEvento({ alvo, nome: "ended" }, 500);
    vi.advanceTimersByTime(499);
    let fim: boolean | null = null;
    void limite.then((v) => (fim = v));
    await Promise.resolve();
    expect(fim).toBeNull();
    vi.advanceTimersByTime(1);
    expect(await limite).toBe(false);
    alvo.dispatchEvent(new Event("ended"));
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("porSegundos (spike)", () => {
  it("chama a cada segundo com 1, 2, 3 e resolve depois da última; o relógio para", async () => {
    const vistos: number[] = [];
    let pronto = false;
    void porSegundos(3, (s) => vistos.push(s)).then(() => (pronto = true));
    vi.advanceTimersByTime(2000);
    await Promise.resolve();
    expect([vistos, pronto]).toEqual([[1, 2], false]);
    vi.advanceTimersByTime(1000);
    await Promise.resolve();
    expect([vistos, pronto]).toEqual([[1, 2, 3], true]);
    expect(vi.getTimerCount()).toBe(0);
  });
});
