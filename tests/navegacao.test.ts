import { beforeEach, describe, expect, it, vi } from "vitest";

// Caracterização de `registrarNivel` (navegacao.ts): o que vai para o histórico do WebView e quando, com o `popstate` e o `history.back()` simulados.
// O `history.back()` é assíncrono de verdade; aqui o teste decide quando o `popstate` dele chega (`popstate()`).

const log: string[] = [];
vi.mock("$app/navigation", () => ({
  afterNavigate: () => {},
  goto: () => {},
  pushState: () => log.push("pushState"),
}));

let ouvinte: (() => void) | null = null;
vi.stubGlobal("window", {
  addEventListener: (tipo: string, f: () => void) => {
    log.push(`ouvir ${tipo}`);
    ouvinte = f;
  },
});
vi.stubGlobal("history", { back: () => log.push("back") });
const popstate = () => ouvinte?.();

const { registrarNivel } = await import("../src/lib/navegacao");

beforeEach(() => {
  log.length = 0;
});

describe("registrarNivel", () => {
  it("o 1º registro passa a ouvir o popstate (uma vez só) e cria a entrada; o Voltar fecha o de cima", () => {
    const a = vi.fn(() => log.push("fechou a"));
    const b = vi.fn(() => log.push("fechou b"));
    registrarNivel(a);
    const desfazerB = registrarNivel(b);
    popstate();
    expect(log).toEqual(["ouvir popstate", "pushState", "pushState", "fechou b"]);
    desfazerB(); // já fechado pelo Voltar: nada no histórico
    popstate();
    expect(log).toEqual(["ouvir popstate", "pushState", "pushState", "fechou b", "fechou a"]);
    popstate(); // pilha vazia: nada
    expect(log).toHaveLength(5);
  });

  it("fechado pela tela: volta no histórico e ignora o popstate desse back; um nível aberto no meio espera o popstate para entrar", () => {
    const fecharA = vi.fn();
    const desfazerA = registrarNivel(fecharA);
    desfazerA();
    expect(log).toEqual(["pushState", "back"]);
    const fecharB = vi.fn();
    const desfazerB = registrarNivel(fecharB); // o back ainda não voltou: o pushState fica adiado
    expect(log).toEqual(["pushState", "back"]);
    popstate(); // o popstate do back: ignorado, e o adiado entra
    expect(fecharA).not.toHaveBeenCalled();
    expect(log).toEqual(["pushState", "back", "pushState"]);
    popstate();
    expect(fecharB).toHaveBeenCalledOnce();
    desfazerB();
    expect(log).toEqual(["pushState", "back", "pushState"]);
  });

  it("um nível adiado que fecha antes de entrar não cria entrada nem volta no histórico", () => {
    registrarNivel(vi.fn())();
    const fechar = vi.fn();
    const desfazer = registrarNivel(fechar);
    desfazer(); // fechou antes do popstate: tirado da pilha, sem back (não chegou a entrar)
    popstate();
    expect(log).toEqual(["pushState", "back"]);
    expect(fechar).not.toHaveBeenCalled();
  });
});
