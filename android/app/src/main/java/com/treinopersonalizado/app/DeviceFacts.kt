package com.treinopersonalizado.app

import android.app.ActivityManager
import android.app.AlarmManager
import android.app.ApplicationExitInfo
import android.app.NotificationManager
import android.content.Context
import android.media.AudioManager
import android.os.Build
import android.os.PowerManager
import android.os.StatFs
import android.os.SystemClock
import android.provider.Settings
import android.view.accessibility.AccessibilityManager
import androidx.core.app.NotificationManagerCompat
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject

/** O estado do aparelho que muda o resultado de um teste, para o relatório do app. Cada parte é lida à parte: uma falha não esconde o resto. */
object DeviceFacts {
    fun toJson(ctx: Context): JSObject {
        val out = JSObject()
        fun put(key: String, read: () -> Any?) {
            try { read()?.let { out.put(key, it) } } catch (e: Exception) { out.put("falhou_$key", e.toString()) }
        }
        val info = ctx.packageManager.getPackageInfo(ctx.packageName, 0)
        put("package") { ctx.packageName }
        put("version") { info.versionName }
        put("installedAt") { info.firstInstallTime }
        put("updatedAt") { info.lastUpdateTime }
        put("sdk") { Build.VERSION.SDK_INT }
        put("model") { "${Build.MANUFACTURER} ${Build.MODEL}" }
        put("bootAt") { System.currentTimeMillis() - SystemClock.elapsedRealtime() }
        put("fontScale") { Math.round(ctx.resources.configuration.fontScale * 100) / 100.0 }
        put("density") { ctx.resources.displayMetrics.densityDpi }
        put("screenReader") { ctx.getSystemService(AccessibilityManager::class.java).isTouchExplorationEnabled }
        put("notifications") { NotificationManagerCompat.from(ctx).areNotificationsEnabled() }
        put("exactAlarm") { Build.VERSION.SDK_INT < Build.VERSION_CODES.S || ctx.getSystemService(AlarmManager::class.java).canScheduleExactAlarms() }
        put("powerSave") { ctx.getSystemService(PowerManager::class.java).isPowerSaveMode }
        put("batteryFree") { ctx.getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(ctx.packageName) }
        put("dontKeep") { dontKeep(ctx) }
        put("alarmVolume") { ctx.getSystemService(AudioManager::class.java).let { "${it.getStreamVolume(AudioManager.STREAM_ALARM)}/${it.getStreamMaxVolume(AudioManager.STREAM_ALARM)}" } }
        put("doNotDisturb") { ctx.getSystemService(NotificationManager::class.java).currentInterruptionFilter > NotificationManager.INTERRUPTION_FILTER_ALL }
        put("freeMb") { StatFs(ctx.filesDir.path).availableBytes / 1_000_000 }
        put("channels") { channels(ctx) }
        put("exits") { exits(ctx) }
        return out
    }

    /** "Não manter atividades", nas opções do desenvolvedor. */
    @JvmStatic
    fun dontKeep(ctx: Context): Boolean = Settings.Global.getInt(ctx.contentResolver, Settings.Global.ALWAYS_FINISH_ACTIVITIES, 0) != 0

    /** Só os canais de treino: o de dose diria que a pessoa usa o Protocolo. */
    private fun channels(ctx: Context): JSArray? {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return null
        val out = JSArray()
        for (c in ctx.getSystemService(NotificationManager::class.java).notificationChannels) {
            if (!c.id.startsWith("treino-")) continue
            out.put(JSObject().put("id", c.id).put("importance", c.importance).put("sound", c.sound != null).put("vibration", c.shouldVibrate()))
        }
        return out
    }

    /** Por que o app foi fechado nas últimas vezes (Android 11 em diante). */
    private fun exits(ctx: Context): JSArray? {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return null
        val out = JSArray()
        for (e in ctx.getSystemService(ActivityManager::class.java).getHistoricalProcessExitReasons(null, 0, 12)) {
            out.put(JSObject().put("at", e.timestamp).put("reason", reason(e.reason)).put("detail", e.description.orEmpty().take(200)))
        }
        return out
    }

    private fun reason(code: Int): String = when (code) {
        ApplicationExitInfo.REASON_CRASH -> "erro no app"
        ApplicationExitInfo.REASON_CRASH_NATIVE -> "erro nativo"
        ApplicationExitInfo.REASON_ANR -> "app sem responder"
        ApplicationExitInfo.REASON_LOW_MEMORY -> "falta de memória"
        ApplicationExitInfo.REASON_USER_REQUESTED -> "a pessoa fechou"
        ApplicationExitInfo.REASON_USER_STOPPED -> "usuário do aparelho encerrado"
        ApplicationExitInfo.REASON_EXCESSIVE_RESOURCE_USAGE -> "uso demais de recursos"
        ApplicationExitInfo.REASON_PERMISSION_CHANGE -> "permissão mudou"
        ApplicationExitInfo.REASON_SIGNALED -> "encerrado pelo sistema"
        ApplicationExitInfo.REASON_EXIT_SELF -> "saiu sozinho"
        else -> "motivo $code"
    }
}
