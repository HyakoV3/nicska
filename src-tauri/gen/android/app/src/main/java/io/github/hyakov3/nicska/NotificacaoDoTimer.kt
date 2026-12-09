package io.github.hyakov3.nicska

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build

/**
 * A notificação "Nicska · Parar" do serviço do timer (`ServicoAudio`): o canal, a notificação e a subida para o primeiro plano com os tipos
 * `microphone` (a escuta) e `mediaPlayback` (o apito).
 */
object NotificacaoDoTimer {
    /** Cria o canal, monta a notificação e chama `startForeground`. Lança a exceção do Android se ele recusar (quem chama trata). */
    fun entrarEmPrimeiroPlano(servico: Service) {
        criarCanal(servico)
        val notificacao = montar(servico)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            servico.startForeground(
                ServicoAudio.ID_NOTIFICACAO,
                notificacao,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE or ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK,
            )
        } else {
            servico.startForeground(ServicoAudio.ID_NOTIFICACAO, notificacao)
        }
    }

    private fun criarCanal(contexto: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val gerente = contexto.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (gerente.getNotificationChannel(ServicoAudio.CANAL) != null) return
        // IMPORTANCE_LOW: aparece na barra sem som nem vibração.
        val canal = NotificationChannel(ServicoAudio.CANAL, contexto.getString(R.string.canal_timer), NotificationManager.IMPORTANCE_LOW)
        canal.setShowBadge(false)
        gerente.createNotificationChannel(canal)
    }

    private fun montar(contexto: Context): Notification {
        val construtor = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(contexto, ServicoAudio.CANAL) else @Suppress("DEPRECATION") Notification.Builder(contexto)
        return construtor
            .setSmallIcon(R.drawable.ic_notificacao)
            .setContentTitle(contexto.getString(R.string.app_name))
            .setContentText(contexto.getString(R.string.notificacao_armado))
            .setContentIntent(abrirOApp(contexto))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setCategory(Notification.CATEGORY_SERVICE)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .addAction(Notification.Action.Builder(null, contexto.getString(R.string.notificacao_parar), parar(contexto)).build())
            .build()
    }

    /** Tocar na notificação traz o app de volta (a mesma Activity, sem empilhar outra). */
    private fun abrirOApp(contexto: Context): PendingIntent = PendingIntent.getActivity(
        contexto,
        0,
        Intent(contexto, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    /** O botão "Parar": manda `ACAO_PARAR` ao próprio serviço. */
    private fun parar(contexto: Context): PendingIntent = PendingIntent.getService(
        contexto,
        1,
        Intent(contexto, ServicoAudio::class.java).setAction(ServicoAudio.ACAO_PARAR),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
}
