// O vídeo de cada tentativa (V1): loja `videos` { tipo, pedacos, bytes, parcial, fixado, atualizadoEm }, chaveada pelo id da tentativa, e loja `videos_pedacos`,
// chaveada por [id, n], com um Blob por pedaço (C7: nada de um bloco só de dezenas de MB). O Blob inteiro só é montado ao tocar. Fora do backup e do JSON.
// Esta camada grava, lê e apaga um vídeo; a de cima (videos.ts, `ArmazenamentoDeVideos`) cuida do espaço: resumo, política e órfãos.
import { pedido, transacao } from "../banco";
import { ArmazenamentoDeAvatares } from "./avatares";
import { apagarVideoNa, faixaDoVideo } from "./videosBase";

/**
 * `inicioDoVideoMs`: quanto depois do início da gravação do ÁUDIO a do vídeo começou (a câmera abre depois do microfone); metas antigas, sem o campo, valem 0.
 * `zeroNoAudioMs`: o zero (apito) na linha do tempo do áudio, como ficou na Revisão ao salvar; é o que leva um disparo da tentativa salva ao instante no vídeo.
 */
export type MetaDoVideo = { tipo: string; pedacos: number; bytes: number; parcial: boolean; fixado: boolean; finalizado?: boolean; atualizadoEm: number; inicioDoVideoMs?: number; zeroNoAudioMs?: number };

/** A meta de `id`, lida na transação `t` (que tem de incluir a loja `videos`). */
function lerMetaNa(t: IDBTransaction, id: string): Promise<MetaDoVideo | undefined> {
  return pedido(t.objectStore("videos").get(id) as IDBRequest<MetaDoVideo | undefined>);
}

/** Lê a meta de `id` na transação `t` e, se existir, grava a versão que `mudar` devolve (uma leitura e uma escrita na mesma transação: nada se perde no meio). */
async function mudarMetaNa(t: IDBTransaction, { id, mudar }: { id: string; mudar: (m: MetaDoVideo) => MetaDoVideo }): Promise<void> {
  const meta = await lerMetaNa(t, id);
  if (meta) t.objectStore("videos").put(mudar(meta), id);
}

/** A mesma mudança, pronta para entregar à `transacao` (também usada por videos.ts, no fixar). */
export const mudandoMeta = (id: string, mudar: (m: MetaDoVideo) => MetaDoVideo) => (t: IDBTransaction) => mudarMetaNa(t, { id, mudar });

/** O vídeo novo: o tipo e o deslocamento do vídeo em relação ao áudio (sem ele, 0). */
export type InicioDoVideo = { tipo: string; inicioDoVideoMs?: number };

/** Apaga o que havia em `id` e grava a meta de um vídeo novo, ainda sem pedaços. */
function recomecarNa(t: IDBTransaction, { id, tipo, inicioDoVideoMs = 0 }: InicioDoVideo & { id: string }): void {
  apagarVideoNa(t, id);
  t.objectStore("videos").put({ tipo, pedacos: 0, bytes: 0, parcial: false, fixado: false, finalizado: false, atualizadoEm: Date.now(), inicioDoVideoMs } satisfies MetaDoVideo, id);
}

/** O pedaço `n` do vídeo `id`. */
export type PedacoGuardado = { id: string; n: number; dados: Blob };

/** Guarda o pedaço `n` e atualiza a conta da meta; recusa se o vídeo não foi iniciado. */
async function gravarPedacoNa(t: IDBTransaction, { id, n, dados }: PedacoGuardado): Promise<void> {
  const meta = await lerMetaNa(t, id);
  if (!meta) throw new Error("vídeo não iniciado");
  t.objectStore("videos_pedacos").put(dados, [id, n]);
  t.objectStore("videos").put({ ...meta, pedacos: Math.max(meta.pedacos, n + 1), bytes: meta.bytes + dados.size, atualizadoEm: Date.now() }, id);
}

export class ArmazenamentoDaGravacaoDeVideos extends ArmazenamentoDeAvatares {
  /** Abre o registro do vídeo (sem pedaços ainda), com o deslocamento do vídeo em relação ao áudio. Recomeçar com o mesmo id apaga o que havia. */
  async iniciarVideo(id: string, v: InicioDoVideo): Promise<void> {
    const b = await this.abrir();
    await transacao({ banco: b, lojas: ["videos", "videos_pedacos"], modo: "readwrite" }, (t) => recomecarNa(t, { ...v, id }));
  }

  /** Guarda o pedaço `n` e atualiza a conta, numa transação só (uma queda no meio deixa o que já foi gravado). */
  async gravarPedaco(p: PedacoGuardado): Promise<void> {
    const { id, n, dados } = p;
    const b = await this.abrir();
    await transacao({ banco: b, lojas: ["videos", "videos_pedacos"], modo: "readwrite" }, (t) => gravarPedacoNa(t, { id, n, dados }));
  }

  /** Marca o fim: `parcial` se o vídeo parou antes da tentativa (app oculto, câmera caiu, C8). */
  async finalizarVideo(id: string, parcial: boolean): Promise<void> {
    const b = await this.abrir();
    await transacao({ banco: b, lojas: ["videos"], modo: "readwrite" }, mudandoMeta(id, (m) => ({ ...m, parcial, finalizado: true, atualizadoEm: Date.now() })));
  }

  /** Guarda o zero (apito) no áudio como ficou na Revisão: a tentativa salva leva cada disparo ao instante dele no vídeo. Sem vídeo, nada acontece. */
  async definirZeroDoVideo(id: string, zeroNoAudioMs: number): Promise<void> {
    const b = await this.abrir();
    await transacao({ banco: b, lojas: ["videos"], modo: "readwrite" }, mudandoMeta(id, (m) => ({ ...m, zeroNoAudioMs })));
  }

  async metaDoVideo(id: string): Promise<MetaDoVideo | null> {
    const b = await this.abrir();
    return (await transacao({ banco: b, lojas: ["videos"], modo: "readonly" }, (t) => lerMetaNa(t, id))) ?? null;
  }

  /** O vídeo inteiro (pedaços juntos), ou nulo se não existe ou está vazio. */
  async video(id: string): Promise<Blob | null> {
    const b = await this.abrir();
    const [meta, pedacos] = await transacao({ banco: b, lojas: ["videos", "videos_pedacos"], modo: "readonly" }, (t) =>
      Promise.all([lerMetaNa(t, id), pedido(t.objectStore("videos_pedacos").getAll(faixaDoVideo(id)) as IDBRequest<Blob[]>)]),
    );
    return meta && pedacos.length ? new Blob(pedacos, { type: meta.tipo }) : null;
  }

  async apagarVideo(id: string): Promise<void> {
    const b = await this.abrir();
    await transacao({ banco: b, lojas: ["videos", "videos_pedacos"], modo: "readwrite" }, (t) => apagarVideoNa(t, id));
  }
}
