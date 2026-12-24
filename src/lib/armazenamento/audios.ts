// O áudio de uma tentativa: ler e restaurar (o backup completo traz o áudio depois do JSON). Guardar junto com a tentativa fica em `escritaDeTentativas.ts`.
import { pedido, transacao } from "../banco";
import type { TentativaGuardada } from "../documento";
import { ArmazenamentoDePercursos } from "./percursos";

export class ArmazenamentoDeAudios extends ArmazenamentoDePercursos {
  /**
   * Guarda o áudio de uma tentativa que JÁ existe (o backup completo traz o áudio depois do JSON) e anota nela `audio`, numa transação só. Como no `salvarTentativa`, o áudio
   * entra como bytes. Devolve false (e não grava nada) se a tentativa não existe mais.
   */
  async restaurarAudio(id: string, audio: { blob: Blob; tipo: string; segundos: number }): Promise<boolean> {
    const dados = await audio.blob.arrayBuffer();
    const b = await this.abrir();
    return transacao({ banco: b, lojas: ["tentativas", "audios"], modo: "readwrite" }, async (tr) => {
      const atual = (await pedido(tr.objectStore("tentativas").get(id))) as TentativaGuardada | undefined;
      if (!atual) return false;
      tr.objectStore("tentativas").put({ ...atual, audio: { tipo: audio.tipo, segundos: audio.segundos, bytes: dados.byteLength } });
      tr.objectStore("audios").put({ dados, tipo: audio.tipo }, id);
      return true;
    });
  }

  /** O áudio de uma tentativa, ou nulo se não existe (importada de um backup, ou apagada). */
  async audio(id: string): Promise<Blob | null> {
    const b = await this.abrir();
    const v = await transacao({ banco: b, lojas: ["audios"], modo: "readonly" }, (t) => pedido(t.objectStore("audios").get(id)) as Promise<{ dados: ArrayBuffer; tipo: string } | undefined>);
    return v ? new Blob([v.dados], { type: v.tipo }) : null;
  }
}
