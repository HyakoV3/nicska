// Os vídeos das tentativas. A camada de baixo (videosGravacao.ts) grava, lê e apaga cada vídeo, em pedaços; esta cuida do espaço: quanto ocupam,
// a limpeza pela política (prazo e espaço, video/politica.ts) e a varredura dos vídeos soltos (video/orfaos.ts).
import { pedido, transacao } from "../banco";
import { ArmazenamentoDaGravacaoDeVideos, mudandoMeta, type MetaDoVideo } from "./videosGravacao";
import { apagarVideoNa } from "./videosBase";
import { acharOrfaos, emLotes, resumoDosOrfaos, type VideoParaVarredura } from "../video/orfaos";
import { aApagar, type LimitesDeVideo, type VideoGuardado } from "../video/politica";

/** Quantos vídeos soltos se apagam por transação: entre um lote e outro o fio é cedido, para não travar a abertura do app. */
const LOTE = 10;

export type { MetaDoVideo } from "./videosGravacao";

/** As metas de todos os vídeos, cada uma com o seu id, lidas na transação `t`. */
async function metasNa(t: IDBTransaction): Promise<(MetaDoVideo & { id: string })[]> {
  const loja = t.objectStore("videos");
  const [chaves, metas] = await Promise.all([pedido(loja.getAllKeys() as IDBRequest<string[]>), pedido(loja.getAll() as IDBRequest<MetaDoVideo[]>)]);
  return chaves.map((id, i) => ({ ...metas[i], id }));
}

/** O que a varredura de órfãos precisa: os vídeos, os ids que têm pedaços e os ids das tentativas salvas, lidos na transação `t`. */
async function varreduraNa(t: IDBTransaction) {
  const [metas, idsDePedacos, idsDeTentativas] = await Promise.all([
    metasNa(t),
    pedido(t.objectStore("videos_pedacos").getAllKeys() as IDBRequest<IDBValidKey[][]>),
    pedido(t.objectStore("tentativas").getAllKeys() as IDBRequest<string[]>),
  ]);
  const videos: VideoParaVarredura[] = metas.map((m) => ({ id: m.id, bytes: m.bytes, pedacos: m.pedacos, atualizadoEm: m.atualizadoEm, fixado: m.fixado, finalizado: m.finalizado }));
  return { videos, idsDePedacos: idsDePedacos.map((k) => k[0] as string), idsDeTentativas };
}

/** Apaga os vídeos `ids` em lotes de `LOTE`, cedendo o fio entre eles. */
const apagarLote = (b: IDBDatabase, lote: string[]): Promise<void> =>
  transacao({ banco: b, lojas: ["videos", "videos_pedacos"], modo: "readwrite" }, (t) => lote.forEach((id) => apagarVideoNa(t, id)));

async function apagarEmLotes(b: IDBDatabase, ids: string[]): Promise<void> {
  for (const lote of emLotes(ids, LOTE)) {
    await apagarLote(b, lote);
    await new Promise<void>((ok) => setTimeout(ok, 0));
  }
}

export class ArmazenamentoDeVideos extends ArmazenamentoDaGravacaoDeVideos {
  /** Quanto os vídeos ocupam e quantos são (tela de armazenamento de Ajustes). */
  async resumoDosVideos(): Promise<{ videos: number; bytes: number }> {
    const todos = await this.listarVideos();
    return { videos: todos.length, bytes: todos.reduce((s, v) => s + v.bytes, 0) };
  }

  /** As metas de todos os vídeos guardados, cada uma com o seu id (o backup completo leva os vídeos das tentativas salvas). */
  async metasDosVideos(): Promise<(MetaDoVideo & { id: string })[]> {
    const b = await this.abrir();
    return transacao({ banco: b, lojas: ["videos"], modo: "readonly" }, metasNa);
  }

  private async listarVideos(): Promise<VideoGuardado[]> {
    const b = await this.abrir();
    const metas = await transacao({ banco: b, lojas: ["videos"], modo: "readonly" }, metasNa);
    return metas.map((m) => ({ id: m.id, bytes: m.bytes, atualizadoEm: m.atualizadoEm, fixado: m.fixado }));
  }

  /** "Fixar": o vídeo não entra na limpeza automática (conceito novo, só local). */
  async fixarVideo(id: string, fixado: boolean): Promise<void> {
    const b = await this.abrir();
    await transacao({ banco: b, lojas: ["videos"], modo: "readwrite" }, mudandoMeta(id, (m) => ({ ...m, fixado })));
  }

  /** Aplica a política (prazo e espaço; fixados e `preservar`, o vídeo recém-salvo, ficam). Devolve os ids apagados. */
  async limparVideos(limites: LimitesDeVideo, preservar: readonly string[] = []): Promise<string[]> {
    const ids = aApagar(await this.listarVideos(), { ...limites, agora: Date.now(), preservar });
    for (const id of ids) await this.apagarVideo(id);
    return ids;
  }

  /**
   * Varre e apaga os vídeos soltos (ver video/orfaos.ts). Apaga em lotes de `LOTE`, cedendo o fio entre eles, para não travar a abertura do app.
   * `inicioDaSessao` e `protegidos` guardam o que ainda é da sessão atual (`agora`: os testes passam o deles). Devolve quantos itens e bytes saíram.
   */
  async limparOrfaos(inicioDaSessao: number, { protegidos = [], agora = Date.now() }: { protegidos?: Iterable<string>; agora?: number } = {}): Promise<{ n: number; bytes: number }> {
    const b = await this.abrir();
    const lido = await transacao({ banco: b, lojas: ["videos", "videos_pedacos", "tentativas"], modo: "readonly" }, varreduraNa);
    const orfaos = acharOrfaos({ ...lido, protegidos, inicioDaSessao, agora });
    await apagarEmLotes(b, [...orfaos.videos.map((v) => v.id), ...orfaos.pedacosSoltos]);
    return resumoDosOrfaos(orfaos);
  }
}
