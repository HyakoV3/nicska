// O resumo do Diagnóstico da câmera: junta as linhas do hardware e dos testes (cameraResumoLinhas.ts) com a conclusão provável (cameraResumoConclusao.ts). É o
// texto que a pessoa cola de volta, então fala em números e não esconde o que não foi medido.
import type { CameraFisica } from "./cameraFisica";
import type { Camera } from "./formato";
import type { ResultadoDoTeste } from "./cameraTeste";
import { conclusaoDe } from "./cameraResumoConclusao";
import { linhasDoHardware, linhasDosTestes, luzMedia, melhor, type Cenario } from "./cameraResumoLinhas";

export type ResumoDoDiagnostico = { linhas: string[]; conclusao: string };
type EntradaDoResumo = { hardware: CameraFisica[] | null; camera: Camera; resultados: readonly ResultadoDoTeste[] };

function cenarioDe(r: EntradaDoResumo): Cenario {
  const hardware = r.hardware?.find((c) => c.lente === r.camera) ?? null;
  const semGravador = r.resultados.filter((x) => !x.pedido.gravador);
  const do720a60 = semGravador.filter((x) => x.pedido.altura === 720 && x.pedido.fps === 60);
  return {
    hardware,
    melhorVideo: melhor(do720a60, "video"),
    melhorTrilha: melhor(do720a60, "trilha"),
    melhorArquivo: melhor(r.resultados.filter((x) => x.pedido.gravador), "arquivo"),
    luz: luzMedia(r.resultados),
    erros: r.resultados.filter((x) => !x.ok).length,
    total: r.resultados.length,
  };
}

/** O resumo do diagnóstico: as linhas do hardware e dos testes, mais a conclusão provável. */
export function resumoDoDiagnostico(r: EntradaDoResumo): ResumoDoDiagnostico {
  const cenario = cenarioDe(r);
  return { linhas: [...linhasDoHardware(cenario.hardware, r.camera), ...linhasDosTestes(cenario)], conclusao: conclusaoDe(cenario) };
}
