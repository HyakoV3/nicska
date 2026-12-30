package app.nicska

import android.app.Service
import android.content.Intent
import android.os.IBinder

/**
 * Serviço em primeiro plano que mantém o app vivo enquanto o timer está **armado** (do toque em "Standby" até o fim da escuta): a WebView segue
 * com o microfone aberto e o apito agendado mesmo com a tela bloqueada. Tipos: `microphone` (a escuta) e `mediaPlayback` (o apito). Quem o liga
 * e desliga é o JavaScript, pela ponte `NkServico` (ver `PonteServico.kt`). O wake lock (`TravaDeCpu`) não tem limite enquanto armado e é solto ao parar.
 * A notificação "Nicska · Parar" (montada em `NotificacaoDoTimer`) avisa o JavaScript (`aoParar`).
 */
class ServicoAudio : Service() {
    companion object {
        const val CANAL = "timer"
        const val ID_NOTIFICACAO = 1
        const val ACAO_PARAR = "app.nicska.PARAR"

        /** Avisa o JavaScript que a pessoa tocou em "Parar" na notificação (definido pela ponte; nulo com o app fechado). */
        @Volatile
        var aoParar: (() -> Unit)? = null

        /** O Android recusou subir o serviço: avisa o JavaScript, que deixa de contar com a proteção e avisa na tela (definido pela ponte). */
        @Volatile
        var aoFalhar: (() -> Unit)? = null

        /**
         * `startForegroundService` obriga o serviço a chamar `startForeground` em poucos segundos; se a parada chegasse antes, o serviço seria
         * destruído sem tê-lo chamado e o Android derrubaria o app. Enquanto ele não chegou lá (`aguardandoPrimeiroPlano`), a ponte só marca
         * `paradaPendente` e o serviço se encerra sozinho DEPOIS de chamar `startForeground`. Tudo na thread principal: não precisa de trava.
         */
        var aguardandoPrimeiroPlano = false
        var paradaPendente = false

        /** O timer está armado. */
        var armado = false

        /** O serviço existe (criado e ainda não destruído). */
        var ativo = false
    }

    /** O wake lock do timer armado (ver `TravaDeCpu`). */
    private val cpu = TravaDeCpu(this)

    override fun onBind(intent: Intent?): IBinder? = null

    /**
     * Dois caminhos, pela ação do Intent: `ACAO_PARAR` (o botão "Parar" da notificação) encerra; qualquer outra (a subida pedida pela ponte)
     * entra em primeiro plano. Sempre START_NOT_STICKY: se o sistema matar o processo, a tentativa já se perdeu e não faz sentido ressuscitar o serviço.
     */
    // tezcat:ignore Clean/Params assinatura imposta pelo Android (Service.onStartCommand: intent, flags, startId)
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACAO_PARAR) return pararPelaNotificacao()
        ativo = true
        try {
            NotificacaoDoTimer.entrarEmPrimeiroPlano(this)
        } catch (e: Exception) {
            return aoRecusarPrimeiroPlano(e)
        }
        return aoEntrarEmPrimeiroPlano()
    }

    override fun onDestroy() {
        ativo = false
        armado = false
        cpu.soltar()
        Silencio.restaurar(this)
        super.onDestroy()
    }

    /** A pessoa tocou em "Parar" na notificação: avisa o JavaScript, desarma e encerra. */
    private fun pararPelaNotificacao(): Int {
        aoParar?.invoke()
        armado = false
        encerrar()
        return START_NOT_STICKY
    }

    /**
     * O Android recusou (ForegroundServiceStartNotAllowedException no 12+, SecurityException sem a permissão do tipo, restrição do fabricante):
     * o app segue sem a proteção e o JavaScript avisa na tela.
     */
    private fun aoRecusarPrimeiroPlano(e: Exception): Int {
        android.util.Log.w("nk", "startForeground recusado; o timer segue sem o serviço", e)
        aguardandoPrimeiroPlano = false
        paradaPendente = false
        val estava = armado
        armado = false
        if (estava) aoFalhar?.invoke()
        stopSelf()
        return START_NOT_STICKY
    }

    /** Já em primeiro plano: se a parada chegou durante a subida, encerra agora; senão segura a CPU enquanto armado. */
    private fun aoEntrarEmPrimeiroPlano(): Int {
        aguardandoPrimeiroPlano = false
        if (paradaPendente) {
            paradaPendente = false
            encerrar()
        } else {
            cpu.segurar()
            Silencio.aplicar(this)
        }
        return START_NOT_STICKY
    }

    private fun encerrar() {
        cpu.soltar()
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }
}
