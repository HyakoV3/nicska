package app.nicska

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.webkit.JavascriptInterface

/**
 * Ponte dos links do projeto, exposta à WebView como `window.NkSite`. O app não tem a permissão de internet: quem abre a página é o navegador (ou o app de
 * e-mail) do aparelho. Só aceita o site do Nicska e o e-mail de contato, para a ponte não servir para abrir outra coisa.
 */
class PonteSite(private val atividade: MainActivity) {
    @JavascriptInterface
    fun abrir(endereco: String): Boolean {
        if (!endereco.startsWith("https://nicska.app/") && endereco != "mailto:contato@nicska.app") return false
        return try {
            atividade.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(endereco)))
            true
        } catch (e: ActivityNotFoundException) {
            false
        }
    }
}
