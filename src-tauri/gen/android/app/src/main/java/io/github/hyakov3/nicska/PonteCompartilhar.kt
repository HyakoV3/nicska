package io.github.hyakov3.nicska

import android.webkit.JavascriptInterface
import java.io.File

/**
 * Ponte para compartilhar um arquivo (áudio da tentativa ou JSON), exposta à WebView como `window.NkCompartilhar`. O JavaScript entrega o áudio em pedaços
 * (base64: `comecar`, `parte`..., `enviar`); aqui ele vira um arquivo no cache do app e abre a folha de compartilhamento do sistema, que mostra
 * os apps mais usados da pessoa (WhatsApp etc.). Só escreve dentro de `cache/compartilhar` (o nome é saneado; o FileProvider só expõe essa pasta, ver `file_paths.xml`) e não lê nada do aparelho além do arquivo que outro app mandou abrir.
 * Os métodos chegam em uma thread da WebView; só abrir a folha passa para a thread principal (e a ponte espera o resultado).
 * Cada envio usa uma subpasta própria (`cache/compartilhar/<instante>/`), e só pastas com mais de uma hora são apagadas: o app de destino
 * (WhatsApp etc.) pode ainda estar lendo o arquivo de um envio anterior. O JavaScript envia um de cada vez.
 */
class PonteCompartilhar(private val atividade: MainActivity) {
    /** O arquivo do envio em escrita (em `cache/compartilhar`). */
    private val envio = ArquivoDeEnvio(File(atividade.cacheDir, "compartilhar"))

    /** O arquivo que outro app mandou abrir no Nicska (VIEW/SEND), lido fora da thread principal (ver `ArquivoRecebido`). A MainActivity chama `recebido.receber(intent)`, na thread principal: só agenda a leitura. */
    val recebido = ArquivoRecebido(atividade)

    /** O JavaScript busca o arquivo recebido (e o esvazia), esperando a leitura acabar. Devolve "" se não há nenhum ou se a leitura falhou (veja `erroRecebido`). */
    @JavascriptInterface
    fun arquivoRecebido(): String = recebido.esperar()

    /** O motivo de a leitura do arquivo recebido ter falhado (e esvazia), para o JavaScript avisar a pessoa. "" se não houve falha. */
    @JavascriptInterface
    fun erroRecebido(): String = recebido.erro()

    /** Começa um novo arquivo, numa subpasta nova. Envios com mais de uma hora são apagados (a pasta não cresce). Devolve false se não deu para criar. */
    @JavascriptInterface
    @Synchronized
    fun comecar(nome: String, tipo: String): Boolean =
        try {
            envio.comecar(nome, tipo)
            true
        } catch (e: Exception) {
            android.util.Log.w("nk", "compartilhar: não criou o arquivo", e)
            envio.descartar()
            false
        }

    @JavascriptInterface
    @Synchronized
    fun parte(base64: String): Boolean =
        try {
            envio.escrever(base64)
        } catch (e: Exception) {
            android.util.Log.w("nk", "compartilhar: falhou ao gravar um pedaço", e)
            envio.descartar()
            false
        }

    /** Fecha o arquivo e abre a folha de compartilhamento. Devolve false se algo falhou antes de abrir. */
    @JavascriptInterface
    @Synchronized
    fun enviar(titulo: String): Boolean {
        val pronto = envio.fechar(titulo) ?: return false
        val abriu = try {
            abrirFolha(atividade, pronto)
        } catch (e: Exception) {
            android.util.Log.w("nk", "compartilhar: não preparou o envio", e)
            return false
        }
        if (!abriu) envio.descartar() else envio.entregue() // aberta: o arquivo fica para o app de destino ler
        return abriu
    }

    /** Descarta o envio em andamento: fecha o arquivo e apaga o que já foi escrito. Chamada pelo JavaScript quando algo falha depois de `comecar`. */
    @JavascriptInterface
    @Synchronized
    fun cancelar() = envio.descartar()

    /** A Activity foi destruída no meio de um envio: não deixa o arquivo aberto. */
    fun soltar() {
        cancelar()
        recebido.soltar()
    }
}
