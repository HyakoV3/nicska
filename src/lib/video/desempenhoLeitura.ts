// A leitura de um relatório de desempenho guardado, para a lista de Ajustes e para a tabela de docs/medicoes-desempenho.md. O relatório vem do armazenamento (pode
// estar corrompido ou ser de outra versão): só números finitos e formas conferidas chegam à tela.
import type { MotivoDaAdaptacao } from "./adaptacao";
import type { FaseDeMedicao, RelatorioDeDesempenho } from "./desempenhoTipos";

/** O resumo de uma fase para a lista de Ajustes: p95 do intervalo entre quadros e quantos passaram de 50 ms. */
export function resumoDaFase(r: RelatorioDeDesempenho, fase: FaseDeMedicao): { n: number; p95Ms: number; acima50: number } {
  const f = r.fases[fase];
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  return { n: num(f.n), p95Ms: num(f.p95Ms), acima50: num(f.acima?.["50"]) };
}

/** O fps REAL entregue pela câmera numa fase, para a lista de Ajustes: o contado por quadro entregue; sem ele (relatório antigo, sem `requestVideoFrameCallback`), o total de quadros do <video> pela duração da medição; senão nulo. */
export function fpsRealDaFase(r: RelatorioDeDesempenho, fase: FaseDeMedicao): number | null {
  const ok = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;
  // Sem imagem na prévia, o <video> não conta quadros na fase "correndo": nem o contado por quadro nem o total valem (mediria o arquivo com `ffprobe`).
  if (r.previaSemImagem && fase === "correndo") return null;
  const f = r.cameraEntregue?.[fase]?.fps;
  if (ok(f)) return f;
  const g = r.quadrosDoVideo?.fpsReal;
  return ok(g) ? g : null;
}

/** O fps configurado da câmera (`getSettings`, NÃO o entregue), ou nulo. */
export function fpsConfigurado(r: RelatorioDeDesempenho): number | null {
  const v = r.cameraReal?.fps;
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

const MOTIVOS: readonly MotivoDaAdaptacao[] = ["economia", "bateria", "termico"];

/** Os motivos da adaptação automática à energia (A2) guardados no relatório, só os conhecidos; vazio sem adaptação (ou relatório antigo ou corrompido). */
export function motivosDoRelatorio(r: RelatorioDeDesempenho): MotivoDaAdaptacao[] {
  const m: unknown = r.adaptacao?.motivos;
  return Array.isArray(m) ? MOTIVOS.filter((x) => m.includes(x)) : [];
}
