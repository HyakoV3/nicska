package app.nicska

import android.app.NotificationManager
import android.content.Context
import android.os.Build

/**
 * Silêncio enquanto o timer está armado (ideia I-06): liga o Não Perturbe em "somente alarmes", que cala ligações e notificações e deixa a mídia
 * (o apito e a voz) tocar, e devolve o aparelho como estava quando o serviço termina. Só age se a pessoa ligou a opção e concedeu o acesso.
 * O que foi mudado fica marcado em disco: se o processo morrer armado, a abertura seguinte do app desfaz.
 *
 * Android 15 em diante (targetSdk 35+): o app não mexe mais no Não Perturbe global; `setInterruptionFilter` liga e desliga uma regra própria, e
 * pedir `ALL` só desliga essa regra. Antes disso o filtro é global, então só é mudado se estava em `ALL` e só é devolvido se continua como foi deixado.
 */
object Silencio {
    private const val ARQUIVO = "silencio"
    private const val LIGADO = "ligado"
    private const val APLICADO_EM = "aplicado_em"

    /** Antes do Android 15 o filtro é global: uma marca mais velha que isto já não diz que o silêncio ligado é o deste app. */
    private const val VALIDADE_MS = 2 * 60 * 60 * 1000L

    private fun guardado(contexto: Context) = contexto.getSharedPreferences(ARQUIVO, Context.MODE_PRIVATE)

    fun ligado(contexto: Context): Boolean = guardado(contexto).getBoolean(LIGADO, false)

    fun definir(contexto: Context, ligar: Boolean) = guardado(contexto).edit().putBoolean(LIGADO, ligar).apply()

    fun permitido(contexto: Context): Boolean = avisos(contexto).isNotificationPolicyAccessGranted

    /** O timer armou: silencia, se a opção está ligada, há acesso e o aparelho não estava já em Não Perturbe. */
    fun aplicar(contexto: Context) {
        if (!ligado(contexto) || !permitido(contexto)) return
        val avisos = avisos(contexto)
        if (avisos.currentInterruptionFilter != NotificationManager.INTERRUPTION_FILTER_ALL) return
        // A marca vem antes da chamada (se o processo morrer logo depois, a abertura seguinte desfaz) e sai se o Android recusar.
        if (!marcar(contexto, true)) return
        if (!filtrar(avisos, NotificationManager.INTERRUPTION_FILTER_ALARMS)) marcar(contexto, false)
    }

    /** `commit`, não `apply`: a marca tem de estar em disco antes de o filtro mudar, ou um processo morto no meio a perde. */
    private fun marcar(contexto: Context, aplicado: Boolean) = guardado(contexto).edit().putLong(APLICADO_EM, if (aplicado) System.currentTimeMillis() else 0L).commit()

    /** O timer parou (ou o app voltou depois de morrer armado): desfaz só o que este app fez. Sem o acesso, a marca fica para tentar depois. */
    fun restaurar(contexto: Context, recuperacao: Boolean = false) {
        val aplicadoEm = guardado(contexto).getLong(APLICADO_EM, 0L)
        if (aplicadoEm == 0L || !permitido(contexto)) return
        val avisos = avisos(contexto)
        val proprio = Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM
        // A validade só vale na recuperação ao abrir o app: no fim normal da sessão, por longa que seja, sempre desfaz. Relógio recuado conta como vencida.
        val recente = !recuperacao || System.currentTimeMillis() - aplicadoEm in 0L until VALIDADE_MS
        val desfazer = proprio || (recente && avisos.currentInterruptionFilter == NotificationManager.INTERRUPTION_FILTER_ALARMS)
        if (!desfazer || filtrar(avisos, NotificationManager.INTERRUPTION_FILTER_ALL)) marcar(contexto, false)
    }
}

private fun avisos(contexto: Context) = contexto.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

/** O acesso pode ser revogado entre a conferência e a chamada: a opção acessória nunca pode derrubar o serviço da escuta. */
private fun filtrar(avisos: NotificationManager, filtro: Int): Boolean = try {
    avisos.setInterruptionFilter(filtro)
    true
} catch (e: SecurityException) {
    android.util.Log.w("nk", "o Android recusou mudar o Não Perturbe", e)
    false
}
