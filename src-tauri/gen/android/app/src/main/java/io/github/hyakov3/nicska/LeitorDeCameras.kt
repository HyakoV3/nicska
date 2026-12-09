package io.github.hyakov3.nicska

import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.hardware.camera2.params.StreamConfigurationMap
import android.graphics.ImageFormat
import android.graphics.SurfaceTexture
import org.json.JSONArray
import org.json.JSONObject

/**
 * Lê as `CameraCharacteristics` de cada câmera e monta o JSON da ponte `PonteCamera`. Uma câmera que falha sozinha (aparelho sem alguma característica, corrida com
 * a câmera abrindo) fica de fora; nunca lança.
 *
 * O JSON de cada câmera: `id`, `lente` ("traseira", "frontal", "externa" ou "?"), `nivel` (legacy, limited, full, nivel3, externa ou "?"), `faixasAe`
 * (`CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES` como `[[min,max],...]`), `superficie` e `yuv` (`[{"l","a","fpsMax?"},...]`, o fps máximo pela duração mínima do
 * quadro) e `altaVelocidade` (`[{"l","a","faixas":[[min,max],...]},...]`).
 */
class LeitorDeCameras(private val gerente: CameraManager) {
    fun cameras(): JSONArray {
        val lista = JSONArray()
        for (id in gerente.cameraIdList) cameraOuNulo(id)?.let { lista.put(it) }
        return lista
    }

    private fun cameraOuNulo(id: String): JSONObject? = try {
        camera(id, gerente.getCameraCharacteristics(id))
    } catch (e: Exception) {
        null
    }

    private fun camera(id: String, c: CameraCharacteristics): JSONObject {
        val o = JSONObject().put("id", id).put("lente", CamposDaCamera.lente(c.get(CameraCharacteristics.LENS_FACING)))
        o.put("nivel", CamposDaCamera.nivel(c.get(CameraCharacteristics.INFO_SUPPORTED_HARDWARE_LEVEL)))
        o.put("faixasAe", CamposDaCamera.faixas(c.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES)))
        val mapa = c.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP) ?: return o
        o.put("superficie", CamposDaCamera.tamanhos(mapa.getOutputSizes(SurfaceTexture::class.java)) { mapa.getOutputMinFrameDuration(SurfaceTexture::class.java, it) })
        o.put("yuv", CamposDaCamera.tamanhos(mapa.getOutputSizes(ImageFormat.YUV_420_888)) { mapa.getOutputMinFrameDuration(ImageFormat.YUV_420_888, it) })
        return o.put("altaVelocidade", altaVelocidade(mapa))
    }

    /** A sessão de alta velocidade (restrita, que a WebView não usa): só para mostrar que o sensor faria mais. Vazio se o aparelho não tem. */
    private fun altaVelocidade(mapa: StreamConfigurationMap): JSONArray {
        val saida = JSONArray()
        mapa.highSpeedVideoSizes?.forEach { s ->
            saida.put(JSONObject().put("l", s.width).put("a", s.height).put("faixas", CamposDaCamera.faixas(mapa.getHighSpeedVideoFpsRangesFor(s))))
        }
        return saida
    }
}
