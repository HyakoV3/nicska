package io.github.hyakov3.nicska

import android.content.Intent
import android.util.Base64
import android.webkit.JavascriptInterface
import java.io.File
import java.io.FileOutputStream

/**
 * Ponte para compartilhar um arquivo (áudio da tentativa ou JSON), exposta à WebView como `window.NkCompartilhar`. O JavaScript entrega o áudio em pedaços
 * (base64: `comecar`, `parte`..., `enviar`); aqui ele vira um arquivo no cache do app e abre a folha de compartilhamento do sistema, que mostra
 * os apps mais usados da pessoa (WhatsApp etc.). Só escreve dentro de `cache/compartilhar` (o nome é saneado; o FileProvider só expõe essa pasta, ver `file_paths.xml`) e não lê nada do aparelho além do arquivo que outro app mandou abrir.
 * Os métodos chegam em uma thread da WebView; só abrir a folha passa para a thread principal (e a ponte espera o resultado).
 * Cada envio usa uma subpasta própria (`cache/compartilhar/<instante>/`), e só pastas com mais de uma hora são apagadas: o app de destino
 * (WhatsApp etc.) pode ainda estar lendo o arquivo de um envio anterior. O JavaScript envia um de cada vez.
 */
class PonteCompartilhar(private val atividade: MainActivity) {
    private var saida: FileOutputStream? = null
    private var arquivo: File? = null
    private var mime = "audio/*"

    private fun pasta() = File(atividade.cacheDir, "compartilhar")

    /** O arquivo que outro app mandou abrir no Nicska (VIEW/SEND), lido fora da thread principal (ver `ArquivoRecebido`). */
    private val recebido = ArquivoRecebido(atividade)

    /** Chamado pela MainActivity, na thread principal: só agenda a leitura do arquivo da `intent`. */
    fun receber(intent: Intent?) = recebido.receber(intent)

    /** O JavaScript busca o arquivo recebido (e o esvazia), esperando a leitura acabar. Devolve "" se não há nenhum ou se a leitura falhou (veja `erroRecebido`). */
    @JavascriptInterface
    fun arquivoRecebido(): String = recebido.esperar()

    /** O motivo de a leitura do arquivo recebido ter falhado (e esvazia), para o JavaScript avisar a pessoa. "" se não houve falha. */
    @JavascriptInterface
    fun erroRecebido(): String = recebido.erro()

    /** Começa um novo arquivo, numa subpasta nova. Envios com mais de uma hora são apagados (a pasta não cresce). Devolve false se não deu para criar. */
    @JavascriptInterface
    @Synchronized
    fun comecar(nome: String, tipo: String): Boolean {
        cancelar()
        return try {
            val f = File(novaSubpasta(pasta()), nomeSaneado(nome))
            saida = FileOutputStream(f)
            arquivo = f
            mime = if (tipo.matches(Regex("[a-z]+/[a-z0-9.+-]+"))) tipo else "audio/*"
            true
        } catch (e: Exception) {
            android.util.Log.w("nk", "compartilhar: não criou o arquivo", e)
            cancelar()
            false
        }
    }

    @JavascriptInterface
    @Synchronized
    fun parte(base64: String): Boolean {
        val s = saida ?: return false
        return try {
            s.write(Base64.decode(base64, Base64.DEFAULT))
            true
        } catch (e: Exception) {
            android.util.Log.w("nk", "compartilhar: falhou ao gravar um pedaço", e)
            cancelar()
            false
        }
    }

    /** Fecha o arquivo e abre a folha de compartilhamento. Devolve false se algo falhou antes de abrir. */
    @JavascriptInterface
    @Synchronized
    fun enviar(titulo: String): Boolean {
        val f = arquivo
        if (!fecharSaida() || f == null || !f.exists() || f.length() == 0L) {
            cancelar()
            return false
        }
        val abriu = try {
            abrirFolha(atividade, f, mime, titulo)
        } catch (e: Exception) {
            android.util.Log.w("nk", "compartilhar: não preparou o envio", e)
            return false
        }
        if (!abriu) cancelar() else arquivo = null // aberta: o arquivo fica para o app de destino ler
        return abriu
    }

    /** Fecha o arquivo em escrita. Devolve false (e descarta tudo) se não deu para fechar. */
    private fun fecharSaida(): Boolean {
        try {
            saida?.close()
        } catch (e: Exception) {
            cancelar()
            return false
        }
        saida = null
        return true
    }

    /** Descarta o envio em andamento: fecha o arquivo e apaga o que já foi escrito. Chamada pelo JavaScript quando algo falha depois de `comecar`. */
    @JavascriptInterface
    @Synchronized
    fun cancelar() {
        try {
            saida?.close()
        } catch (_: Exception) {
        }
        saida = null
        arquivo?.let { it.parentFile?.deleteRecursively() }
        arquivo = null
    }

    /** A Activity foi destruída no meio de um envio: não deixa o arquivo aberto. */
    fun soltar() {
        cancelar()
        recebido.soltar()
    }
}

private const val UMA_HORA = 60L * 60 * 1000

/** Cria `raiz` e, dentro dela, a subpasta deste envio (`<instante>`); antes apaga as de envios com mais de uma hora. */
private fun novaSubpasta(raiz: File): File {
    val agora = System.currentTimeMillis()
    raiz.mkdirs()
    raiz.listFiles()?.forEach { if (agora - it.lastModified() > UMA_HORA) it.deleteRecursively() }
    val dir = File(raiz, agora.toString())
    dir.mkdirs()
    return dir
}

/** Só letras, dígitos, ponto, sublinhado e hífen; no máximo 80 caracteres; "nicska" se sobrar vazio. */
private fun nomeSaneado(nome: String): String = nome.replace(Regex("[^A-Za-z0-9._-]"), "_").take(80).ifEmpty { "nicska" }
