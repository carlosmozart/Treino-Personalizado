package com.treinopersonalizado.app

import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.activity.result.ActivityResult
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import org.json.JSONObject

/**
 * Relógio pelo Health Connect (Android). O relógio (Redmi Watch, Mi Band...) grava no Health
 * Connect pelo app dele (Mi Fitness); daqui o app lê batimentos, sono, passos e atividades, e grava
 * o treino terminado (M50). Tudo fica no aparelho: nada vai para a internet.
 *
 * O Health Connect existe do Android 9 em diante; abaixo disso, tudo responde "unsupported" sem
 * tocar nas classes da biblioteca (ver [HealthAccess]).
 */
@CapacitorPlugin(name = "HealthConnect")
class HealthConnectPlugin : Plugin() {
    companion object {
        /** Mi Fitness (nome novo e antigo), Zepp Life, Samsung Health, Google Fit. */
        private val WATCH_APPS = listOf(
            "com.mi.health", "com.xiaomi.wearable", "com.xiaomi.hm.health",
            "com.sec.android.app.shealth", "com.google.android.apps.fitness"
        )
    }

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private val supported get() = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P

    private fun access(): HealthAccess? =
        if (supported) HealthAccess(context) else null

    private fun run(call: PluginCall, block: suspend (HealthAccess) -> JSObject) {
        val b = access()
        if (b == null || !b.available()) {
            call.reject("Health Connect indisponível neste aparelho.", "UNAVAILABLE")
            return
        }
        scope.launch {
            try {
                call.resolve(block(b))
            } catch (e: SecurityException) {
                call.reject("Sem permissão no Health Connect.", "NO_PERMISSION")
            } catch (e: Exception) {
                call.reject(e.message ?: "Erro no Health Connect.", "HC_ERROR")
            }
        }
    }

    /** O intervalo da chamada; se não servir, já responde o erro. */
    private fun range(call: PluginCall): HealthRange? {
        if (!supported) {
            call.reject("Health Connect indisponível neste aparelho.", "UNAVAILABLE")
            return null
        }
        val range = HealthRange.parse(call.getString("start"), call.getString("end"))
        if (range == null) call.reject("Intervalo de horário inválido.", "BAD_INPUT")
        return range
    }

    private fun read(call: PluginCall, block: suspend (HealthReader, HealthRange) -> JSObject) {
        val range = range(call) ?: return
        run(call) { block(HealthReader(it), range) }
    }

    @PluginMethod
    fun status(call: PluginCall) {
        val b = access()
        val out = JSObject()
        if (b == null) {
            out.put("status", "unsupported")
            out.put("granted", JSArray())
            call.resolve(out)
            return
        }
        out.put("status", b.sdkStatus())
        if (!b.available()) {
            out.put("granted", JSArray())
            call.resolve(out)
            return
        }
        scope.launch {
            try {
                out.put("granted", JSArray(b.granted()))
            } catch (e: Exception) {
                out.put("granted", JSArray())
            }
            call.resolve(out)
        }
    }

    /** Pede as permissões das partes pedidas ("heart", "sleep", "steps", "exercise-read", "exercise-write"). */
    @PluginMethod
    fun request(call: PluginCall) {
        val b = access()
        if (b == null || !b.available()) {
            call.reject("Health Connect indisponível neste aparelho.", "UNAVAILABLE")
            return
        }
        val kinds = call.getArray("kinds")?.toList<String>() ?: emptyList()
        val intent = b.permissionIntent(kinds)
        if (intent == null) {
            call.reject("Nada para pedir.", "BAD_KINDS")
            return
        }
        try {
            startActivityForResult(call, intent, "onPermissionResult")
        } catch (e: Exception) {
            // Health Connect desatualizado sem a tela de permissões: avisa em vez de fechar o app
            call.reject("Não deu para abrir as permissões do Health Connect. Atualize o Health Connect.", "NO_ACTIVITY")
        }
    }

    @ActivityCallback
    private fun onPermissionResult(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val b = access() ?: return call.reject("Health Connect indisponível.", "UNAVAILABLE")
        scope.launch {
            val out = JSObject()
            try {
                out.put("granted", JSArray(b.granted()))
            } catch (e: Exception) {
                out.put("granted", JSArray())
            }
            call.resolve(out)
        }
    }

    /** Abre o Health Connect (ou a loja, para instalar ou atualizar). */
    @PluginMethod
    fun openSettings(call: PluginCall) {
        val b = access()
        val intent = if (b != null && b.available()) b.settingsIntent() else Intent(
            Intent.ACTION_VIEW,
            Uri.parse("market://details?id=com.google.android.apps.healthdata&url=healthconnect%3A%2F%2Fonboarding")
        ).setPackage("com.android.vending")
        try {
            activity.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            call.resolve()
        } catch (e: Exception) {
            call.reject("Não deu para abrir o Health Connect.", "NO_ACTIVITY")
        }
    }

    /** O app do relógio instalado (Mi Fitness, Zepp Life...), para o botão que abre ele. */
    @PluginMethod
    fun watchApp(call: PluginCall) {
        val p = WATCH_APPS.firstOrNull { context.packageManager.getLaunchIntentForPackage(it) != null }
        call.resolve(JSObject().put("package", p ?: JSONObject.NULL))
    }

    /** Abre o app do relógio: é ele que puxa os dados do relógio e grava no Health Connect. */
    @PluginMethod
    fun openWatchApp(call: PluginCall) {
        for (p in WATCH_APPS) {
            val intent = context.packageManager.getLaunchIntentForPackage(p) ?: continue
            try {
                activity.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                call.resolve(JSObject().put("package", p))
                return
            } catch (e: Exception) {
                break
            }
        }
        call.reject("App do relógio não encontrado.", "NOT_FOUND")
    }

    @PluginMethod
    fun heartRate(call: PluginCall) = read(call) { reader, range ->
        val (samples, origins) = reader.heartRate(range)
        JSObject().put("samples", samples).put("origins", origins)
    }

    @PluginMethod
    fun heartTotals(call: PluginCall) = read(call) { reader, range ->
        JSObject().put("totals", reader.heartTotals(range))
    }

    @PluginMethod
    fun sleepTotals(call: PluginCall) = read(call) { reader, range ->
        JSObject().put("totals", reader.sleepTotals(range))
    }

    @PluginMethod
    fun probe(call: PluginCall) = read(call) { reader, range ->
        JSObject().put("result", reader.probe(range))
    }

    @PluginMethod
    fun sleep(call: PluginCall) = read(call) { reader, range ->
        JSObject().put("sessions", reader.sleep(range))
    }

    @PluginMethod
    fun steps(call: PluginCall) = run(call) { b ->
        JSObject().put("days", HealthReader(b).steps(call.getString("start")!!, call.getString("end")!!))
    }

    @PluginMethod
    fun exercises(call: PluginCall) = read(call) { reader, range ->
        JSObject().put("sessions", reader.exercises(range))
    }

    /** Grava (ou atualiza, pelo id do treino) a sessão de musculação. */
    @PluginMethod
    fun writeWorkout(call: PluginCall) {
        val range = range(call) ?: return
        val id = call.getString("id") ?: return call.reject("Treino sem identificação.", "BAD_INPUT")
        run(call) { b ->
            HealthWriter(b).writeWorkout(
                id = id,
                version = call.getLong("version") ?: 0L,
                range = range,
                title = call.getString("title") ?: "Musculação",
                notes = call.getString("notes"),
            )
            JSObject()
        }
    }

    @PluginMethod
    fun deleteWorkouts(call: PluginCall) = run(call) { b ->
        HealthWriter(b).deleteWorkouts(call.getArray("ids")?.toList<String>() ?: emptyList())
        JSObject()
    }

    override fun handleOnDestroy() {
        scope.cancel()
        super.handleOnDestroy()
    }
}
