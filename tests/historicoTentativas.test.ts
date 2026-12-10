import { afterEach, describe, expect, it, vi } from "vitest";
import { armazenamento } from "../src/lib/armazenamento";
import { nomeDoPercursoPorId } from "../src/lib/historicoTentativas";

afterEach(() => vi.restoreAllMocks());

describe("nomeDoPercursoPorId", () => {
  it("devolve o nome do percurso, ou vazio se não existe", async () => {
    vi.spyOn(armazenamento, "percursos").mockResolvedValue([{ id: "p1", nome: "Stage 1" }] as never);
    expect(await nomeDoPercursoPorId("p1")).toBe("Stage 1");
    expect(await nomeDoPercursoPorId("x")).toBe("");
  });
  it("se a leitura dos percursos falha, devolve vazio em vez de rejeitar", async () => {
    vi.spyOn(armazenamento, "percursos").mockRejectedValue(new Error("banco"));
    expect(await nomeDoPercursoPorId("p1")).toBe("");
  });
});
