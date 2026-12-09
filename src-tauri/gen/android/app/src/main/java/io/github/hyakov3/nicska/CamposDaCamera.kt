package io.github.hyakov3.nicska

import android.hardware.camera2.CameraCharacteristics
import android.util.Range
import android.util.Size
import org.json.JSONArray
import org.json.JSONObject

/** Os campos simples das `CameraCharacteristics` no formato do JSON da ponte (ver `LeitorDeCameras`). Sem estado: só converte. */
object CamposDaCamera {
    fun lente(v: Int?): String = when (v) {
        CameraCharacteristics.LENS_FACING_BACK -> "traseira"
        CameraCharacteristics.LENS_FACING_FRONT -> "frontal"
        CameraCharacteristics.LENS_FACING_EXTERNAL -> "externa"
        else -> "?"
    }

    fun nivel(v: Int?): String = when (v) {
        CameraCharacteristics.INFO_SUPPORTED_HARDWARE_LEVEL_LEGACY -> "legacy"
        CameraCharacteristics.INFO_SUPPORTED_HARDWARE_LEVEL_LIMITED -> "limited"
        CameraCharacteristics.INFO_SUPPORTED_HARDWARE_LEVEL_FULL -> "full"
        CameraCharacteristics.INFO_SUPPORTED_HARDWARE_LEVEL_3 -> "nivel3"
        CameraCharacteristics.INFO_SUPPORTED_HARDWARE_LEVEL_EXTERNAL -> "externa"
        else -> "?"
    }

    /** Faixas de fps como `[[min, max], ...]`. */
    fun faixas(lista: Array<Range<Int>>?): JSONArray {
        val saida = JSONArray()
        lista?.forEach { saida.put(JSONArray().put(it.lower).put(it.upper)) }
        return saida
    }

    /** Tamanhos como `[{"l":1280,"a":720,"fpsMax":60}, ...]`; o fps máximo sai da duração mínima do quadro (ns) e fica de fora se o aparelho não a diz. */
    fun tamanhos(lista: Array<Size>?, duracaoMinima: (Size) -> Long): JSONArray {
        val saida = JSONArray()
        lista?.forEach { saida.put(tamanho(it, duracaoMinima(it))) }
        return saida
    }

    private fun tamanho(s: Size, duracaoNs: Long): JSONObject {
        val o = JSONObject().put("l", s.width).put("a", s.height)
        return if (duracaoNs > 0) o.put("fpsMax", Math.round(1e11 / duracaoNs) / 100.0) else o
    }
}
