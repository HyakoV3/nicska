package io.github.hyakov3.nicska

import android.content.Context
import android.hardware.camera2.CameraManager
import android.util.Log
import android.webkit.JavascriptInterface
import org.json.JSONObject

/**
 * Ponte da câmera, exposta à WebView como `window.NkCamera`. Só LÊ, para o Diagnóstico da câmera: o que o HARDWARE diz que faz (`CameraCharacteristics`), para
 * separar "o sensor não faz 60 fps nesta resolução" de "a WebView não pede 60 fps". `leitura()` devolve um JSON `{"cameras":[...]}` com, por câmera: o id, a lente,
 * o nível do hardware, as faixas de fps do ajuste automático de exposição, os tamanhos de saída com o fps máximo de cada um e os tamanhos de alta velocidade (o
 * formato de cada campo está em `LeitorDeCameras`).
 *
 * Ler as características pelo `CameraManager` NÃO abre a câmera nem exige a permissão dela. Não recebe nada do JavaScript; qualquer falha vira `{}` (nunca lança
 * para a WebView, salvo erro fatal da JVM como `OutOfMemoryError`, que é relançado).
 */
class PonteCamera(private val contexto: Context) {
    @JavascriptInterface
    fun leitura(): String = try {
        val gerente = contexto.getSystemService(Context.CAMERA_SERVICE) as? CameraManager
        if (gerente == null) "{}" else JSONObject().put("cameras", LeitorDeCameras(gerente).cameras()).toString()
    } catch (e: Throwable) {
        // Pega também `Error` (ex.: NoSuchMethodError em API antiga) para nunca estourar na WebView, mas relança os erros fatais da JVM (OutOfMemoryError etc.).
        if (e is VirtualMachineError) throw e
        Log.w("nk", "câmera: leitura falhou", e)
        "{}"
    }
}
