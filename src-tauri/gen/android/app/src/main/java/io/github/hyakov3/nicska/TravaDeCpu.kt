package io.github.hyakov3.nicska

import android.content.Context
import android.os.PowerManager

/** O wake lock parcial do timer armado (a CPU segue com a tela bloqueada). Sem limite de tempo: é solto ao parar o serviço. */
class TravaDeCpu(private val contexto: Context) {
    private var wakeLock: PowerManager.WakeLock? = null

    fun segurar() {
        soltar()
        val pm = contexto.getSystemService(Context.POWER_SERVICE) as PowerManager
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "nk:armado").apply {
            setReferenceCounted(false)
            acquire()
        }
    }

    fun soltar() {
        wakeLock?.takeIf { it.isHeld }?.release()
        wakeLock = null
    }
}
