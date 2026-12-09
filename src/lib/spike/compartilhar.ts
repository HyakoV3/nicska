// SPIKE S2, passo 5 (EXPERIMENTAL, descartável): compartilhar um vídeo de teste (ou o relatório) SEM passar por `prepararOgg`.
// O caminho do app (`compartilharArquivo`) remuxa tudo para Ogg e perderia o vídeo (revisão, achado 1). Aqui a ponte nativa recebe o arquivo como é, com o MIME e a extensão certos.
import { enviarPelaPonte, ponte } from "../compartilhar/ponte";
import { extensaoDoMime, tipoSemCodec } from "./mime";

export type ResultadoDoEnvio = { caminho: "ponte" | "navegador" | "indisponivel"; resultado: "ok" | "cancelado" | "erro" | "indisponivel"; mime: string; nome: string; bytes: number; detalhe?: string };

/** O nome com a extensão que combina com o tipo (se o nome já termina nela, mantém). */
export function nomeComExtensao(nome: string, tipo: string): string {
  const ext = extensaoDoMime(tipo);
  return nome.toLowerCase().endsWith(`.${ext}`) ? nome : `${nome.replace(/\.[a-z0-9]+$/i, "")}.${ext}`;
}

/** O que vai para a folha de compartilhamento: o arquivo, o nome (já com a extensão) e o título. */
type Envio = { blob: Blob; nome: string; titulo: string };
type Entrega = Pick<ResultadoDoEnvio, "caminho" | "resultado">;

async function pelaPonte(p: NonNullable<ReturnType<typeof ponte>>, envio: Envio): Promise<"ok" | "erro"> {
  return (await enviarPelaPonte(p, envio)) ? "ok" : "erro";
}

/** `navigator.share`: "cancelado" se a pessoa fechou a folha, "erro" se falhou. */
async function compartilharNoNavegador(dados: ShareData): Promise<"ok" | "cancelado" | "erro"> {
  try {
    await navigator.share(dados);
    return "ok";
  } catch (e) {
    return (e as Error).name === "AbortError" ? "cancelado" : "erro";
  }
}

async function pelaWebShare({ blob, nome, titulo }: Envio): Promise<"ok" | "cancelado" | "erro" | "indisponivel"> {
  const arquivo = new File([blob], nome, { type: tipoSemCodec(blob.type) });
  if (!navigator.canShare?.({ files: [arquivo] })) return "indisponivel";
  return compartilharNoNavegador({ files: [arquivo], title: titulo });
}

/** Pela ponte do Android, se existe; senão pela Web Share. */
async function entregar(p: ReturnType<typeof ponte>, envio: Envio): Promise<Entrega> {
  if (p) return { caminho: "ponte", resultado: await pelaPonte(p, envio) };
  const r = await pelaWebShare(envio);
  return { caminho: r === "indisponivel" ? "indisponivel" : "navegador", resultado: r };
}

const detalheDoErro = (e: unknown) => `${(e as Error).name}: ${(e as Error).message}`;

/** Entrega o vídeo à folha de compartilhamento: pela ponte do Android (MIME e extensão do próprio vídeo, sem conversão) ou, fora dele, por `navigator.share({files})`. */
export async function compartilharVideoDeTeste(blob: Blob, { nome, titulo = "Nicska spike" }: { nome: string; titulo?: string }): Promise<ResultadoDoEnvio> {
  const mime = tipoSemCodec(blob.type) || "application/octet-stream";
  const final = nomeComExtensao(nome, mime);
  const base = { mime, nome: final, bytes: blob.size };
  const p = ponte();
  return entregar(p, { blob, nome: final, titulo }).then(
    (entrega): ResultadoDoEnvio => ({ ...base, ...entrega }),
    (e): ResultadoDoEnvio => ({ ...base, caminho: p ? "ponte" : "navegador", resultado: "erro", detalhe: detalheDoErro(e) }),
  );
}
