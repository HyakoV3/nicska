import { afterEach, describe, expect, it, vi } from "vitest";
import { MotorIndisponivel, exportarEEntregar, type EntradaDaExportacao, type MotorDeExportacao, type PassosDaExportacao } from "../src/lib/video/exportacao";

// Caracterização (Q6): o roteiro de uma exportação, passo a passo (tela acesa, preparar, cada motor, progresso, avisos no console, entrega, falha, soltar),
// gravado antes da refatoração. Uma mudança de ordem, de etapa na mensagem ou de quantas vezes algo é chamado quebra aqui.

afterEach(() => vi.restoreAllMocks());

type Comportamento = "ok" | "indisponivel" | "falha" | "aborta" | "texto";

function cenario(o: { motores: [MotorDeExportacao["id"], Comportamento][]; preparar?: "ok" | "nulo" | "falha" | "sincrono"; entregar?: "ok" | "cancelado" | "falha"; abortarAntesDeEntregar?: boolean }) {
  const log: unknown[][] = [];
  const controle = new AbortController();
  vi.spyOn(console, "warn").mockImplementation((...a: unknown[]) => void log.push(["warn", ...a.map((x) => (x instanceof Error ? `${x.name}: ${x.message}` : x))]));
  const entrada: EntradaDaExportacao = { video: new Blob(["x"]), desenho: {} as never, soltar: () => void log.push(["entrada.soltar"]) };
  const motores: MotorDeExportacao[] = o.motores.map(([id, c]) => ({
    id,
    async exportar({ entrada: e, aoProgresso, sinal }) {
      log.push(["exportar", id, e === entrada, sinal === controle.signal]);
      aoProgresso(0.5);
      if (c === "indisponivel") throw new MotorIndisponivel(`${id} não serve`);
      if (c === "falha") throw new DOMException("codificador caiu", "EncodingError");
      if (c === "texto") throw "quebrou sem Error";
      if (c === "aborta") {
        controle.abort();
        throw new DOMException("parou", "AbortError");
      }
      if (o.abortarAntesDeEntregar) controle.abort();
      return new Blob([id], { type: "video/mp4" });
    },
  }));
  const preparar = o.preparar ?? "ok";
  const p: PassosDaExportacao = {
    manterTelaAcesa: () => (log.push(["tela"]), { soltar: () => void log.push(["tela.soltar"]) }),
    preparar:
      preparar === "sincrono"
        ? () => {
            log.push(["preparar"]);
            throw new Error("sem vídeo salvo");
          }
        : async (sinal) => {
            log.push(["preparar", sinal === controle.signal]);
            if (preparar === "falha") throw new Error("sem vídeo salvo");
            return preparar === "nulo" ? null : entrada;
          },
    motores,
    entregar: async (blob) => {
      log.push(["entregar", blob.type, await blob.text()]);
      if (o.entregar === "falha") throw new Error("folha fechou com erro");
      return o.entregar ?? "ok";
    },
  };
  const a = {
    aoProgresso: (f: number | null) => void log.push(["progresso", f]),
    aoMotor: (id: string) => void log.push(["motor", id]),
    aoEntregar: () => void log.push(["aoEntregar"]),
    aoFalhar: (d: string) => void log.push(["aoFalhar", d]),
  };
  return { rodar: async () => [await exportarEEntregar(p, { ...a, sinal: controle.signal }), log] as const };
}

describe("caracterização do roteiro da exportação", () => {
  const casos: [string, Parameters<typeof cenario>[0]][] = [
    ["primeiro motor serve", { motores: [["webcodecs", "ok"], ["tempo-real", "ok"]] }],
    ["recua do indisponível e da falha", { motores: [["webcodecs", "indisponivel"], ["tempo-real", "falha"]] }],
    ["recua e o segundo serve", { motores: [["webcodecs", "texto"], ["tempo-real", "ok"]] }],
    ["sem motores", { motores: [] }],
    ["cancelado no motor", { motores: [["webcodecs", "aborta"], ["tempo-real", "ok"]] }],
    ["cancelado antes de entregar", { motores: [["webcodecs", "ok"]], abortarAntesDeEntregar: true }],
    ["preparar sem vídeo", { motores: [["webcodecs", "ok"]], preparar: "nulo" }],
    ["preparar falha", { motores: [["webcodecs", "ok"]], preparar: "falha" }],
    ["preparar falha síncrono", { motores: [["webcodecs", "ok"]], preparar: "sincrono" }],
    ["entregar cancelado", { motores: [["webcodecs", "ok"]], entregar: "cancelado" }],
    ["entregar falha", { motores: [["webcodecs", "ok"]], entregar: "falha" }],
  ];
  for (const [nome, o] of casos) {
    it(nome, async () => {
      expect(await cenario(o).rodar()).toMatchSnapshot();
    });
  }
});
