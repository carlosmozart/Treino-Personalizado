package com.treinopersonalizado.app

import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.treinopersonalizado.core.data.DataCopy
import com.treinopersonalizado.core.data.errorCodeOf
import java.io.File
import java.util.concurrent.Executors
import org.json.JSONObject

/**
 * KT12: leva os lotes do ensaio da página até o banco novo. A cópia fica fora do backup do Android e não é a
 * base do app. Uma linha só dela: um lote grande não segura os outros plugins, como o do descanso.
 */
@CapacitorPlugin(name = "DataCopy")
class DataCopyPlugin : Plugin() {
    private val line = Executors.newSingleThreadExecutor()
    private val copy by lazy { DataCopy(context.applicationContext, File(context.noBackupFilesDir, "ensaio-room")) }

    @PluginMethod
    fun call(call: PluginCall) {
        line.execute {
            try {
                val value = copy.call(call.getString("method").orEmpty(), JSONObject(call.getString("input") ?: "{}"))
                call.resolve(JSObject().put("value", value.toString()))
            } catch (e: Exception) {
                // só o tipo da falha: a mensagem poderia levar um trecho dos dados
                call.reject(e.javaClass.simpleName, errorCodeOf(e).name)
            }
        }
    }

    override fun handleOnDestroy() {
        line.execute { copy.close() }
        line.shutdown()
    }
}
