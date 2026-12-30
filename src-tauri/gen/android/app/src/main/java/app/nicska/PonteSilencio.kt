package app.nicska

import android.content.ActivityNotFoundException
import android.content.Intent
import android.provider.Settings
import android.webkit.JavascriptInterface

/** Ponte da opção "silenciar o celular enquanto o timer está armado", exposta à WebView como `window.NkSilencio` (ver `Silencio`). */
class PonteSilencio(private val atividade: MainActivity) {
    init {
        // Sobrou silêncio de uma execução que morreu armada: desfaz já na abertura.
        if (!ServicoAudio.ativo) Silencio.restaurar(atividade)
    }

    @JavascriptInterface
    fun ligado(): Boolean = Silencio.ligado(atividade)

    @JavascriptInterface
    fun definir(ligar: Boolean) = Silencio.definir(atividade, ligar)

    @JavascriptInterface
    fun permitido(): Boolean = Silencio.permitido(atividade)

    /** Abre a tela do Android onde a pessoa concede o acesso ao Não Perturbe. */
    @JavascriptInterface
    fun pedirAcesso(): Boolean = try {
        atividade.startActivity(Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS))
        true
    } catch (e: ActivityNotFoundException) {
        false
    } catch (e: SecurityException) {
        android.util.Log.w("nk", "o aparelho recusou abrir o acesso ao Não Perturbe", e)
        false
    }
}
