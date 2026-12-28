import { describe, expect, it } from "vitest";
import { conferirDuracao } from "../src/lib/video/conferirDuracao";

describe("conferirDuracao", () => {
  it("joga quando o exportado termina bem antes do original", () => {
    expect(() => conferirDuracao(6.66, 19.4)).toThrow("vídeo curto: 6.7 s de 19.4 s");
  });
  it("aceita a diferença pequena e o exportado mais longo", () => {
    expect(() => conferirDuracao(18.4, 19.4)).not.toThrow();
    expect(() => conferirDuracao(20, 19.4)).not.toThrow();
  });
  it("sem uma das durações não confere", () => {
    expect(() => conferirDuracao(null, 19.4)).not.toThrow();
    expect(() => conferirDuracao(6.6, null)).not.toThrow();
  });
});
