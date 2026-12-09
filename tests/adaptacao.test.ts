import { describe, expect, it } from "vitest";
import type { EstadoDeBateria } from "../src/lib/energia";
import {
  TERMICO_DE_ADAPTACAO,
  avisoDaTela,
  comTeto,
  contextoDaAdaptacao,
  efeitosDaSessao,
  motivosDeAdaptacao,
  planoDeAdaptacao,
  reavaliarPlano,
  type MotivoDaAdaptacao,
  type PlanoDeAdaptacao,
} from "../src/lib/video/adaptacao";
import type { Qualidade } from "../src/lib/video/formato";
import { MedidorDeDesempenho, ambienteDoAparelho, motivosDoRelatorio, relatoriosDoTexto, type ContextoDoRelatorio, type RelatorioDeDesempenho } from "../src/lib/video/desempenho";
import { laboratorioPadrao } from "../src/lib/preferenciasLaboratorio";
import { overlayPadrao } from "../src/lib/preferenciasVideo";

const BATERIAS: [string, EstadoDeBateria | null, boolean][] = [
  ["sem bateria (não sabe)", null, false],
  ["15% fora da tomada", { nivel: 0.15, carregando: false }, true],
  ["5% fora da tomada", { nivel: 0.05, carregando: false }, true],
  ["5% carregando", { nivel: 0.05, carregando: true }, false],
  ["16% fora da tomada", { nivel: 0.16, carregando: false }, false],
  ["90% fora da tomada", { nivel: 0.9, carregando: false }, false],
];
const ECONOMIAS: (boolean | null)[] = [null, false, true];
const TERMICOS: (number | null)[] = [null, 0, 1, 2, 3, 6];
const QUALIDADES: [Qualidade, Qualidade][] = [
  // [escolhida, com o teto]
  [{ altura: 720, fps: 30 }, { altura: 720, fps: 30 }],
  [{ altura: 720, fps: 60 }, { altura: 720, fps: 30 }],
  [{ altura: 1080, fps: 30 }, { altura: 1080, fps: 30 }],
  [{ altura: 2160, fps: 30 }, { altura: 1080, fps: 30 }],
];

describe("planoDeAdaptacao: a tabela completa (bateria × economia × térmico × chave × qualidade)", () => {
  for (const [nome, bateria, baixa] of BATERIAS)
    for (const economia of ECONOMIAS)
      for (const termico of TERMICOS)
        for (const adaptar of [true, false])
          for (const [qualidade, teto] of QUALIDADES) {
            const esperados: MotivoDaAdaptacao[] = [];
            if (economia === true) esperados.push("economia");
            if (baixa) esperados.push("bateria");
            if (termico !== null && termico >= 2) esperados.push("termico");
            const motivos = adaptar ? esperados : [];
            const adaptada = motivos.length > 0;
            it(`${nome}, economia ${economia}, térmico ${termico}, chave ${adaptar ? "ligada" : "desligada"}, ${qualidade.altura}p${qualidade.fps}`, () => {
              const p = planoDeAdaptacao({ bateria, economia, termico, adaptar, qualidade });
              expect(p).toEqual({ motivos, leve: adaptada, previaSemImagem: adaptada, qualidade: adaptada ? teto : qualidade });
              // Nunca sobe a qualidade escolhida.
              expect(p.qualidade.altura).toBeLessThanOrEqual(qualidade.altura);
              expect(p.qualidade.fps).toBeLessThanOrEqual(qualidade.fps);
            });
          }
});

describe("planoDeAdaptacao: casos à parte", () => {
  it("o limiar térmico é 2 (moderado)", () => expect(TERMICO_DE_ADAPTACAO).toBe(2));
  it("sem motivo, uma preferência antiga de 1080p60 é lida como 1080p30 (como `normalizarQualidade`), sem adaptar", () => {
    const p = planoDeAdaptacao({ bateria: null, economia: null, termico: null, adaptar: true, qualidade: { altura: 1080, fps: 60 } });
    expect(p).toEqual({ motivos: [], leve: false, previaSemImagem: false, qualidade: { altura: 1080, fps: 30 } });
  });
  it("os motivos saem na ordem economia, bateria, térmico (a faixa cita o primeiro)", () => {
    expect(motivosDeAdaptacao({ bateria: { nivel: 0.1, carregando: false }, economia: true, termico: 4 })).toEqual(["economia", "bateria", "termico"]);
    expect(motivosDeAdaptacao({ bateria: { nivel: 0.1, carregando: false }, economia: null, termico: 4 })).toEqual(["bateria", "termico"]);
  });
});

describe("comTeto", () => {
  it.each(QUALIDADES)("%o vira %o", (q, teto) => expect(comTeto(q)).toEqual(teto));
});

describe("reavaliarPlano (no enquadrar)", () => {
  const base = { bateria: null, economia: false, adaptar: true, qualidade: { altura: 2160, fps: 30 } as Qualidade };
  it("o térmico subiu a 2: passa a adaptar e baixa o teto", () => {
    const antes = planoDeAdaptacao({ ...base, termico: 1 });
    const depois = reavaliarPlano(antes, { ...base, termico: 2 });
    expect(depois).toEqual({ motivos: ["termico"], leve: true, previaSemImagem: true, qualidade: { altura: 1080, fps: 30 } });
  });
  it("já adaptada: fica como está, mesmo se o térmico baixar (nunca desfaz nem troca a câmera de novo)", () => {
    const antes = planoDeAdaptacao({ ...base, termico: 3 });
    expect(reavaliarPlano(antes, { ...base, termico: 0 })).toBe(antes);
  });
  it("sem motivo antes nem agora: continua sem adaptar", () => {
    const antes = planoDeAdaptacao({ ...base, termico: 0 });
    expect(reavaliarPlano(antes, { ...base, termico: 1 })).toEqual(antes);
  });
  it("com a chave desligada, o calor não adapta", () => {
    const antes = planoDeAdaptacao({ ...base, adaptar: false, termico: 0 });
    expect(reavaliarPlano(antes, { ...base, adaptar: false, termico: 5 }).motivos).toEqual([]);
  });
});

describe("efeitosDaSessao: a tabela completa (Laboratório × modo leve de Ajustes × plano)", () => {
  const adaptado: PlanoDeAdaptacao = { motivos: ["bateria"], leve: true, previaSemImagem: true, qualidade: { altura: 720, fps: 30 } };
  const normal: PlanoDeAdaptacao = { motivos: [], leve: false, previaSemImagem: false, qualidade: { altura: 720, fps: 30 } };
  for (const previaSemImagem of [false, true])
    for (const modoLeveComPrevia of [false, true])
      for (const leveDeAjustes of [false, true])
        for (const plano of [normal, adaptado]) {
          const adaptada = plano === adaptado;
          const leve = leveDeAjustes || adaptada;
          const semImagemNaCorrida = previaSemImagem || (leve && modoLeveComPrevia) || adaptada;
          it(`lab prévia ${previaSemImagem}, leve com prévia ${modoLeveComPrevia}, leve de Ajustes ${leveDeAjustes}, ${adaptada ? "adaptada" : "normal"}`, () => {
            expect(efeitosDaSessao({ previaSemImagem, modoLeveComPrevia }, leveDeAjustes, plano)).toEqual({ leve, semImagemNaCorrida });
          });
        }
});

describe("avisoDaTela", () => {
  const plano = (motivos: MotivoDaAdaptacao[]): PlanoDeAdaptacao => ({ motivos, leve: motivos.length > 0, previaSemImagem: motivos.length > 0, qualidade: { altura: 720, fps: 30 } });
  it("adaptada: diz que foi adaptada, com o primeiro motivo", () => {
    expect(avisoDaTela(plano(["termico"]), { bateria: null, economia: null })).toEqual({ adaptada: true, motivo: "termico" });
    expect(avisoDaTela(plano(["economia", "bateria"]), { bateria: { nivel: 0.1, carregando: false }, economia: true })).toEqual({ adaptada: true, motivo: "economia" });
  });
  it("sem adaptação (chave desligada) e energia fraca: o aviso antigo", () => {
    expect(avisoDaTela(plano([]), { bateria: { nivel: 0.1, carregando: false }, economia: false })).toEqual({ adaptada: false });
    expect(avisoDaTela(plano([]), { bateria: null, economia: true })).toEqual({ adaptada: false });
  });
  it("sem nada: nenhum aviso (o calor sozinho, com a chave desligada, não avisa, como antes)", () => {
    expect(avisoDaTela(plano([]), { bateria: { nivel: 0.5, carregando: false }, economia: false })).toBeNull();
    expect(avisoDaTela(plano([]), { bateria: null, economia: null })).toBeNull();
  });
});

describe("contextoDaAdaptacao (o relatório de desempenho)", () => {
  const escolhida: Qualidade = { altura: 2160, fps: 30 };
  it("adaptada: qualidade pedida com o teto, valores efetivos e a adaptação com a qualidade escolhida", () => {
    const plano = planoDeAdaptacao({ bateria: { nivel: 0.1, carregando: false }, economia: true, termico: null, adaptar: true, qualidade: escolhida });
    expect(contextoDaAdaptacao(plano, { leve: true, semImagemNaCorrida: true }, escolhida)).toEqual({
      qualidadePedida: { altura: 1080, fps: 30 },
      modoLeve: true,
      previaSemImagem: true,
      adaptacao: { motivos: ["economia", "bateria"], qualidadeEscolhida: escolhida },
    });
  });
  it("sem adaptação: sem o campo `adaptacao`", () => {
    const plano = planoDeAdaptacao({ bateria: null, economia: null, termico: null, adaptar: true, qualidade: escolhida });
    const c = contextoDaAdaptacao(plano, { leve: false, semImagemNaCorrida: false }, escolhida);
    expect(c).toEqual({ qualidadePedida: escolhida, modoLeve: false, previaSemImagem: false });
    expect(c).not.toHaveProperty("adaptacao");
  });
});

describe("a adaptação no relatório de desempenho", () => {
  const medidor = () => new MedidorDeDesempenho({ pedirQuadro: () => 1, cancelarQuadro: () => {}, agora: () => 0, agoraIso: () => "2026-12-09T10:00:00.000Z" });
  const contexto = (): ContextoDoRelatorio => ({ app: "teste", ambiente: ambienteDoAparelho({}), qualidadePedida: { altura: 720, fps: 30 }, cameraPedida: "traseira", overlay: overlayPadrao(), laboratorio: laboratorioPadrao() });
  it("adaptada: o relatório (versão 1) leva a qualidade com o teto, os valores efetivos e a adaptação; sem ela, o campo não existe", () => {
    const escolhida: Qualidade = { altura: 2160, fps: 30 };
    const plano = planoDeAdaptacao({ bateria: { nivel: 0.1, carregando: false }, economia: null, termico: null, adaptar: true, qualidade: escolhida });
    const m = medidor();
    m.iniciar({ ...contexto(), ...contextoDaAdaptacao(plano, efeitosDaSessao(laboratorioPadrao(), false, plano), escolhida) });
    const r = m.parar()!;
    expect(r).toMatchObject({ versao: 1, qualidadePedida: { altura: 1080, fps: 30 }, modoLeve: true, previaSemImagem: true, adaptacao: { motivos: ["bateria"], qualidadeEscolhida: escolhida } });
    expect(motivosDoRelatorio(r)).toEqual(["bateria"]);
    const n = medidor();
    n.iniciar(contexto());
    expect(n.parar()!.adaptacao).toBeUndefined();
  });
  it("motivosDoRelatorio: só os motivos conhecidos, na ordem da faixa; relatório antigo ou corrompido, vazio", () => {
    const base = relatoriosDoTexto(JSON.stringify([{ versao: 1, quando: "2026-12-09T10:00:00.000Z", qualidadePedida: { altura: 720, fps: 30 }, fases: { standby: { n: 1 }, correndo: { n: 1 } } }]))[0];
    expect(motivosDoRelatorio(base)).toEqual([]);
    expect(motivosDoRelatorio({ ...base, adaptacao: { motivos: ["termico", "lixo", "economia"] } } as unknown as RelatorioDeDesempenho)).toEqual(["economia", "termico"]);
    expect(motivosDoRelatorio({ ...base, adaptacao: { motivos: "bateria" } } as unknown as RelatorioDeDesempenho)).toEqual([]);
  });
});
