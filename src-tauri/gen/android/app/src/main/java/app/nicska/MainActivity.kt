package app.nicska

import android.os.Bundle
import android.view.View
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  private var ponte: PonteServico? = null
  private var compartilhar: PonteCompartilhar? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    // Aberto por um arquivo (Abrir com / Compartilhar): o conteúdo espera aqui até a tela buscar.
    pendente = intent
  }

  private var pendente: android.content.Intent? = null

  // O app já aberto (launchMode singleTask) recebe o novo arquivo aqui; a tela volta ao primeiro plano e busca.
  override fun onNewIntent(intent: android.content.Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    compartilhar?.recebido?.receber(intent)
  }

  // A ponte do serviço do timer: `window.NkServico`, usada pelo JavaScript para ligar e desligar o serviço em primeiro plano.
  override fun onWebViewCreate(webView: WebView) {
    // Sem o brilho/elástico de fim de rolagem nem o gesto de puxar para atualizar: no app não há o que recarregar, e o efeito só atrapalha (o CSS `overscroll-behavior` cobre o resto).
    webView.overScrollMode = View.OVER_SCROLL_NEVER
    val nova = PonteServico(this, webView)
    ponte = nova
    webView.addJavascriptInterface(nova, "NkServico")
    // A ponte de compartilhar um arquivo (áudio ou JSON): `window.NkCompartilhar`, abre a folha de compartilhamento do sistema.
    val outra = PonteCompartilhar(this)
    compartilhar = outra
    webView.addJavascriptInterface(outra, "NkCompartilhar")
    registrarPontesDeLeitura(webView)
    outra.recebido.receber(pendente)
    pendente = null
  }

  // As pontes sem estado, que só ajustam a tela ou leem o aparelho (os nomes `window.Nk...` são os que o JavaScript usa).
  private fun registrarPontesDeLeitura(webView: WebView) {
    // A ponte do tema: `window.NkTema`, põe os ícones das barras do sistema em sintonia com o tema do app (claro ou escuro).
    webView.addJavascriptInterface(PonteTema(this), "NkTema")
    // A ponte da orientação: `window.NkOrientacao`, trava o giro da tela enquanto o vídeo da tentativa grava (C8) e o solta no fim.
    webView.addJavascriptInterface(PonteOrientacao(this), "NkOrientacao")
    // A ponte da tela: `window.NkTela`, esconde as barras do sistema (modo imersivo) enquanto a câmera ocupa a tela inteira no modo vídeo (V2b).
    webView.addJavascriptInterface(PonteTela(this), "NkTela")
    // A ponte da energia: `window.NkEnergia`, só lê a economia de energia e o estado térmico (diagnóstico de desempenho e aviso na gravação).
    webView.addJavascriptInterface(PonteEnergia(this), "NkEnergia")
    // A ponte da memória: `window.NkMemoria`, só lê a RAM total e a livre do aparelho (relatório do diagnóstico de desempenho do vídeo).
    webView.addJavascriptInterface(PonteMemoria(this), "NkMemoria")
    // A ponte da câmera: `window.NkCamera`, só lê as características do hardware (Diagnóstico da câmera); não abre a câmera nem pede permissão.
    webView.addJavascriptInterface(PonteCamera(this), "NkCamera")
    // A ponte dos links: `window.NkSite`, abre o site do Nicska e o e-mail de contato no app do aparelho (o Nicska não tem internet).
    webView.addJavascriptInterface(PonteSite(this), "NkSite")
    // A ponte do silêncio: `window.NkSilencio`, a opção de silenciar o celular enquanto o timer está armado (Não Perturbe).
    webView.addJavascriptInterface(PonteSilencio(this), "NkSilencio")
  }

  override fun onDestroy() {
    ponte?.soltar()
    ponte = null
    compartilhar?.soltar()
    compartilhar = null
    // Fechar o app de vez (não uma recriação por rotação) leva a WebView, e com ela o som: o serviço e a notificação não ficam sobrando.
    if (isFinishing) stopService(android.content.Intent(this, ServicoAudio::class.java))
    super.onDestroy()
  }
}
