package io.github.hyakov3.nicska

import android.app.ActivityManager
import android.content.Context
import android.webkit.JavascriptInterface

/**
 * Ponte da memória, exposta à WebView como `window.NkMemoria`. Só LÊ, para o relatório do diagnóstico de desempenho do vídeo: `leitura()` devolve um JSON com a RAM
 * total e a livre do APARELHO (`ActivityManager.MemoryInfo`, em bytes), o limiar de "pouca memória", se o Android a declara e se o aparelho é de pouca RAM. Não mede a
 * memória do processo da WebView (outro processo, que o Android não deixa o app ler): a queda da RAM livre é o substituto. Não pede permissão nenhuma, não recebe nada
 * do JavaScript e qualquer falha vira `{}` (campo que não se leu fica de fora; nunca lança para a WebView).
 */
class PonteMemoria(private val contexto: Context) {
    @JavascriptInterface
    fun leitura(): String = try {
        val gerente = contexto.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
        if (gerente == null) {
            "{}"
        } else {
            val m = ActivityManager.MemoryInfo()
            gerente.getMemoryInfo(m)
            "{\"totalBytes\":${m.totalMem},\"livreBytes\":${m.availMem},\"limiarBytes\":${m.threshold},\"pouca\":${m.lowMemory},\"baixaRam\":${gerente.isLowRamDevice}}"
        }
    } catch (e: Exception) {
        "{}"
    }
}
