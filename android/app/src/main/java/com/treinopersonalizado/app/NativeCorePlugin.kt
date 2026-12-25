package com.treinopersonalizado.app

import android.os.Build
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.treinopersonalizado.core.bridge.BridgeContract
import com.treinopersonalizado.core.bridge.CoreDescription
import com.treinopersonalizado.core.data.AppBase
import com.treinopersonalizado.core.data.EngineCompare
import com.treinopersonalizado.core.data.errorCodeOf
import android.content.Context
import java.io.File
import java.util.concurrent.Executors
import kotlin.concurrent.thread
import org.json.JSONObject

/** O APK de teste, instalado ao lado do oficial. */
internal fun isTestApp(context: Context) = context.packageName.endsWith(".novo")

/**
 * A base do app, uma por processo e numa linha só. Não fecha com a tela: uma gravação pedida logo antes de o
 * Android recriar a tela ainda precisa terminar.
 */
internal object BaseLine {
    private val line = Executors.newSingleThreadExecutor()
    private var base: AppBase? = null

    fun run(context: Context, call: PluginCall, work: (AppBase) -> JSObject) = ask(context, work) { result ->
        // só o tipo da falha: a mensagem poderia levar um trecho dos dados
        result.fold({ call.resolve(it) }, { call.reject(it.javaClass.simpleName, errorCodeOf(it).name) })
    }

    /** KT16: a mesma linha para as telas em Kotlin. `done` roda nela, não na principal. */
    fun <T> ask(context: Context, work: (AppBase) -> T, done: (Result<T>) -> Unit) {
        val app = context.applicationContext
        line.execute {
            val result = try {
                // só o APK de teste (.novo) troca de base por enquanto; uma troca já feita vale em qualquer um
                Result.success(work(base ?: AppBase(app, File(app.filesDir, "base"), isTestApp(app)).also { base = it }))
            } catch (e: Exception) { Result.failure(e) }
            done(result)
        }
    }

    /** Só para os testes: cada um tem o seu disco. */
    fun forget() = line.submit { base?.close(); base = null }.get()
}

/**
 * A porta entre a página e o núcleo em Kotlin (KT10): versão do contrato, base ativa, recursos e, desde o
 * KT13, a própria base. A página pergunta antes de abrir os dados (native-core.ts).
 */
@CapacitorPlugin(name = "NativeCore")
class NativeCorePlugin : Plugin() {
    @PluginMethod
    fun describe(call: PluginCall) = BaseLine.run(context, call) { base ->
        val s = base.status()
        toJson(BridgeContract.describe(Build.VERSION.SDK_INT, s.base, s.migration, s.revision)).also { o -> s.reason?.let { o.put("reason", it) } }
    }

    /** Leitura, gravação, fotos e a troca de base (AppBase). */
    @PluginMethod
    fun data(call: PluginCall) = BaseLine.run(context, call) { base ->
        JSObject().put("value", base.call(call.getString("method").orEmpty(), JSONObject(call.getString("input") ?: "{}")).toString())
    }

    /** KT15: as respostas do motor em Kotlin, só para comparar com as da página. Não toca na base, e fora da fila dos outros plugins. */
    @PluginMethod
    fun engine(call: PluginCall) {
        thread(name = "motor-comparado", priority = Thread.MIN_PRIORITY) {
            try {
                call.resolve(JSObject().put("value", EngineCompare.answer(JSONObject(call.getString("input") ?: "{}")).toString()))
            } catch (e: Exception) {
                // só o tipo da falha: a mensagem poderia levar um trecho dos dados
                call.reject(e.javaClass.simpleName)
            }
        }
    }

    /** O aparelho e o diário nativo, para o relatório do app. Só leitura. */
    @PluginMethod
    fun diagnostics(call: PluginCall) = call.resolve(JSObject().put("device", DeviceFacts.toJson(context)).put("journal", NativeJournal.toJson(context)))

    companion object {
        fun toJson(d: CoreDescription): JSObject = JSObject()
            .put("minContract", d.minContract)
            .put("contract", d.contract)
            .put("base", d.base.wire)
            .put("migration", d.migration.wire)
            .put("revision", d.revision)
            .put("features", JSArray(d.features.map { it.wire }))
    }
}
