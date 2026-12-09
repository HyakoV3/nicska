package io.github.hyakov3.nicska

import android.content.Intent
import androidx.core.content.FileProvider
import java.io.File
import java.util.concurrent.FutureTask
import java.util.concurrent.TimeUnit

/**
 * Abre a folha de compartilhamento do sistema com o arquivo `f` (do cache de envio, via FileProvider). Espera a folha abrir para devolver o resultado de
 * verdade (a exceção de `startActivity` acontece na thread principal). Devolve false se não abriu.
 */
internal fun abrirFolha(atividade: MainActivity, f: File, mime: String, titulo: String): Boolean {
    val uri = FileProvider.getUriForFile(atividade, "${atividade.packageName}.fileprovider", f)
    val envio = Intent(Intent.ACTION_SEND).apply {
        type = mime
        putExtra(Intent.EXTRA_STREAM, uri)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }
    return abrirNaThreadPrincipal(atividade, Intent.createChooser(envio, titulo.take(80)))
}

/** Abre a folha na thread principal e espera até 5 s pelo resultado. Devolve false se `startActivity` falhou. */
private fun abrirNaThreadPrincipal(atividade: MainActivity, folha: Intent): Boolean {
    val abrir = FutureTask<Boolean> {
        try {
            atividade.startActivity(folha)
            true
        } catch (e: Exception) {
            android.util.Log.w("nk", "compartilhar: não abriu a folha", e)
            false
        }
    }
    atividade.runOnUiThread(abrir)
    return abrir.get(5, TimeUnit.SECONDS)
}

