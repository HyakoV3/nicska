package io.github.hyakov3.nicska

import android.util.Base64
import java.io.File
import java.io.FileOutputStream

/** Um arquivo pronto para a folha de compartilhamento: o arquivo, o tipo MIME e o título da folha. */
internal data class EnvioPronto(val arquivo: File, val mime: String, val titulo: String)

/**
 * O arquivo de um envio em escrita, no cache do app (`cache/compartilhar/<instante>/<nome>`). Guarda o estado que a `PonteCompartilhar` recebe em
 * pedaços do JavaScript (`comecar`, `parte`..., `fechar`); quem sincroniza as chamadas é a ponte.
 */
internal class ArquivoDeEnvio(private val raiz: File) {
    private var saida: FileOutputStream? = null
    private var arquivo: File? = null
    private var mime = "audio/*"

    /** Começa um novo arquivo, numa subpasta nova (descarta o anterior). Envios com mais de uma hora são apagados. Lança se não deu para criar. */
    fun comecar(nome: String, tipo: String) {
        descartar()
        val f = File(novaSubpasta(raiz), nomeSaneado(nome))
        saida = FileOutputStream(f)
        arquivo = f
        mime = if (tipo.matches(Regex("[a-z]+/[a-z0-9.+-]+"))) tipo else "audio/*"
    }

    /** Acrescenta um pedaço em base64. Devolve false se não há arquivo aberto; lança se a escrita falhou. */
    fun escrever(base64: String): Boolean {
        val s = saida ?: return false
        s.write(Base64.decode(base64, Base64.DEFAULT))
        return true
    }

    /** Fecha o arquivo e devolve o envio pronto, ou null (e descarta tudo) se não deu para fechar ou se o arquivo está vazio. */
    fun fechar(titulo: String): EnvioPronto? {
        val f = arquivo
        if (!fecharSaida() || f == null || !f.exists() || f.length() == 0L) {
            descartar()
            return null
        }
        return EnvioPronto(f, mime, titulo)
    }

    /** A folha abriu: o arquivo fica para o app de destino ler (não é mais apagado por `descartar`). */
    fun entregue() {
        arquivo = null
    }

    /** Fecha o arquivo em escrita e apaga o que já foi escrito. */
    fun descartar() {
        try {
            saida?.close()
        } catch (_: Exception) {
        }
        saida = null
        arquivo?.let { it.parentFile?.deleteRecursively() }
        arquivo = null
    }

    /** Fecha o arquivo em escrita. Devolve false (e descarta tudo) se não deu para fechar. */
    private fun fecharSaida(): Boolean {
        try {
            saida?.close()
        } catch (e: Exception) {
            descartar()
            return false
        }
        saida = null
        return true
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
