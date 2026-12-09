import { describe, expect, it } from "vitest";
import { CHAVE_ESTILO, ESTILOS, ehEstilo, migrarEstilo } from "../src/lib/estilos";
import { CONSULTA_ESCURO, TEMAS, modoEfetivo } from "../src/lib/modos";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

// Lê o arquivo direto do disco: o Vitest devolve texto vazio para `.css?raw`, então o `?raw` não serve para o tema.css.
const ler = (caminho: string): string => readFileSync(new URL(`../${caminho}`, import.meta.url), "utf-8");
const appHtml = ler("src/app.html");
const temaCss = ler("src/lib/tema.css");

const outros = ESTILOS.filter((x) => x !== "normal");

// Executa o script do app.html de verdade num contexto isolado: aplica o que está salvo e não cria variável global.
// `salvo` null simula o localStorage bloqueado (getItem lança).
const scriptDoApp = appHtml.match(/<script>([\s\S]*?)<\/script[^>]*>/i)?.[1] ?? "";

type Salvo = Readonly<Record<string, string>> | null;
type Dataset = Record<string, string>;

function lerSalvoFalso(salvo: Salvo, k: string): string | null {
  if (salvo === null) throw new Error("bloqueado");
  return salvo[k] ?? null;
}

function executar(salvo: Salvo, sistemaEscuro = false) {
  const dataset: Dataset = {};
  const matchMedia = (q: string) => ({ matches: q === CONSULTA_ESCURO && sistemaEscuro });
  const localStorage = { getItem: lerSalvoFalso.bind(null, salvo) };
  const documentElement = { dataset };
  const contexto = { localStorage, matchMedia, document: { documentElement } };
  runInNewContext(scriptDoApp, contexto);
  return { aplicado: dataset, globais: Object.keys(contexto).sort() };
}

describe("migração dos estilos antigos", () => {
  it("pergaminho vira titânio, marinho vira telemetria, e o resto que não vale volta ao normal", () => {
    expect(migrarEstilo("pergaminho")).toBe("titanio");
    expect(migrarEstilo("marinho")).toBe("telemetria");
    for (const e of ESTILOS) expect(migrarEstilo(e)).toBe(e);
    for (const ruim of ["", "sepia", null, undefined, 3, "toString", "constructor"]) expect(migrarEstilo(ruim)).toBe("normal");
  });
});

describe("estilos de cor", () => {
  it("o normal vem primeiro e só os valores da lista valem", () => {
    expect(ESTILOS[0]).toBe("normal");
    for (const e of ESTILOS) expect(ehEstilo(e)).toBe(true);
    for (const ruim of ["", "Normal", "escuro", "claro", "sepia", null, undefined, 3, {}]) expect(ehEstilo(ruim)).toBe(false);
  });

  // O script de src/app.html aplica o estilo antes da primeira pintura e repete a lista à mão: se um estilo entrar ou sair
  // de ESTILOS e não do script, a tela piscaria (ou ficaria no normal) a cada abertura.
  describe("o script do app.html acompanha o módulo estilos.ts", () => {
    it("lê a mesma chave do localStorage", () => {
      expect(appHtml).toContain(`localStorage.getItem("${CHAVE_ESTILO}")`);
    });

    it("aplica exatamente os estilos que não são o normal (nem a mais, nem a menos)", () => {
      // A condição que atribui o atributo: só pode citar os estilos diferentes do normal.
      const condicao = appHtml.match(/if \(e === [^)]*\) document\.documentElement\.dataset\.estilo = e;/)?.[0] ?? "";
      expect(condicao, "não achei a linha que aplica o estilo").not.toBe("");
      const citados = [...condicao.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
      expect(citados.sort()).toEqual([...outros].sort());
    });

    it("aplica o modo e o estilo salvos antes da primeira pintura", () => {
      expect(executar({ tema: "escuro", estilo: "telemetria" }).aplicado).toEqual({ tema: "escuro", estilo: "telemetria" });
      expect(executar({ tema: "claro", estilo: "titanio" }).aplicado).toEqual({ tema: "claro", estilo: "titanio" });
      // os valores antigos do projeto de origem migram: pergaminho → titânio, marinho → telemetria
      expect(executar({ estilo: "pergaminho" }).aplicado).toEqual({ estilo: "titanio" });
      expect(executar({ estilo: "marinho" }).aplicado).toEqual({ estilo: "telemetria" });
      // com o sistema no claro, o modo "sistema" e o estilo "normal" não levam atributo, e valor desconhecido é ignorado
      expect(executar({ tema: "sistema", estilo: "normal" }).aplicado).toEqual({});
      expect(executar({ tema: "roxo", estilo: "sepia" }).aplicado).toEqual({});
      expect(executar({}).aplicado).toEqual({});
    });

    it("resolve o Automático para escuro com o sistema no escuro, antes da primeira pintura", () => {
      expect(executar({ tema: "sistema", estilo: "titanio" }, true).aplicado).toEqual({ tema: "escuro", estilo: "titanio" });
      expect(executar({}, true).aplicado).toEqual({ tema: "escuro" });
      expect(executar({ tema: "roxo" }, true).aplicado).toEqual({ tema: "escuro" });
      // o modo escolhido vence o sistema
      expect(executar({ tema: "claro" }, true).aplicado).toEqual({ tema: "claro" });
      expect(executar({ tema: "alto-contraste" }, true).aplicado).toEqual({ tema: "alto-contraste" });
    });

    it("sem localStorage, ainda segue o sistema", () => {
      expect(executar(null, true).aplicado).toEqual({ tema: "escuro" });
      expect(executar(null, false).aplicado).toEqual({});
    });

    it("não deixa variáveis globais (window.t, window.e)", () => {
      expect(executar({ tema: "escuro", estilo: "telemetria" }).globais).toEqual(["document", "localStorage", "matchMedia"]);
    });
  });

  it("o tema.css tem os dois blocos (claro e escuro) de cada estilo, sem @media (prefers-color-scheme)", () => {
    for (const e of outros) {
      const claro = temaCss.match(new RegExp(`^:root\\[data-estilo="${e}"\\] \\{`, "m"));
      const escuro = temaCss.match(new RegExp(`^:root\\[data-estilo="${e}"\\]\\[data-tema="escuro"\\] \\{`, "m"));
      expect(claro, `${e}: falta o bloco claro`).not.toBeNull();
      expect(escuro, `${e}: falta o bloco escuro`).not.toBeNull();
    }
    // O Automático é resolvido para data-tema pelo app.html e por tema.svelte.ts: uma paleta escura por estilo, sem cópia.
    expect(temaCss.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/prefers-color-scheme/);
  });

  it("o color-scheme fica só nos blocos do modo, não nos estilos", () => {
    const comColorScheme = [...temaCss.matchAll(/^(:root[^{]*) \{[^}]*color-scheme:/gm)].map((m) => m[1]);
    expect(comColorScheme.sort()).toEqual([":root", ':root[data-tema="alto-contraste"]', ':root[data-tema="claro"]', ':root[data-tema="escuro"]'].sort());
  });
});

describe("modo efetivo (o data-tema que o CSS vê)", () => {
  it("o Automático segue o sistema; os outros modos ficam como escolhidos", () => {
    expect(modoEfetivo("sistema", true)).toBe("escuro");
    expect(modoEfetivo("sistema", false)).toBeUndefined();
    for (const sistema of [false, true]) {
      expect(modoEfetivo("claro", sistema)).toBe("claro");
      expect(modoEfetivo("escuro", sistema)).toBe("escuro");
      expect(modoEfetivo("alto-contraste", sistema)).toBe("alto-contraste");
    }
  });

  it("o app.html usa a mesma consulta de mídia que modos.ts", () => {
    expect(appHtml).toContain(`matchMedia("${CONSULTA_ESCURO}")`);
  });
});

// Modo "alto contraste" (I-06): quarto modo, de paleta própria, que ignora o estilo.
describe("modo alto contraste", () => {
  const temas: readonly string[] = TEMAS;
  const tokensDo = (bloco: string) => [...bloco.matchAll(/--([\w-]+)\s*:/g)].map((m) => m[1]).sort();
  const blocoAlto = temaCss.match(/^:root\[data-tema="alto-contraste"\] \{([^}]*)\}/m)?.[1] ?? "";
  const blocoNormal = [...temaCss.matchAll(/^:root \{([^}]*)\}/gm)].map((m) => m[1]).find((b) => b.includes("--fundo")) ?? "";

  it("é um dos modos de TEMAS (o Automático continua sendo o primeiro)", () => {
    expect(temas[0]).toBe("sistema");
    expect(temas).toContain("alto-contraste");
  });

  it("o script do app.html aplica exatamente os modos que não são o Automático", () => {
    const condicao = appHtml.match(/if \(t === [^)]*\) document\.documentElement\.dataset\.tema = t;/)?.[0] ?? "";
    expect(condicao, "não achei a linha que aplica o modo").not.toBe("");
    const citados = [...condicao.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    expect(citados.sort()).toEqual(temas.filter((x) => x !== "sistema").sort());
  });

  it("aplica o alto contraste salvo antes da primeira pintura, com qualquer estilo", () => {
    // com o sistema no escuro ou no claro, o modo escolhido vence
    for (const escuro of [false, true]) {
      expect(executar({ tema: "alto-contraste", estilo: "telemetria" }, escuro).aplicado).toEqual({ tema: "alto-contraste", estilo: "telemetria" });
    }
  });

  it("o tema.css tem o bloco do modo, com todos os tokens do :root padrão", () => {
    expect(blocoAlto, "falta o bloco :root[data-tema=\"alto-contraste\"]").not.toBe("");
    expect(tokensDo(blocoAlto)).toEqual(tokensDo(blocoNormal));
    expect(blocoAlto).toContain("color-scheme: dark");
  });

  it("o bloco vem DEPOIS dos blocos dos estilos (empata na especificidade e vence pela ordem)", () => {
    const posAlto = temaCss.search(/^:root\[data-tema="alto-contraste"\] \{/m);
    const ultimoEstilo = temaCss.lastIndexOf(':root[data-estilo="');
    expect(posAlto).toBeGreaterThan(ultimoEstilo);
  });

});
