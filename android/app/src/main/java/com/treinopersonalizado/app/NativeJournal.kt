package com.treinopersonalizado.app

import android.app.KeyguardManager
import android.content.Context
import android.media.AudioManager
import android.os.PowerManager
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import java.io.PrintWriter
import java.io.StringWriter

/**
 * O diário do lado nativo, para o relatório do app: o que acontece com a página fechada (botões do
 * aviso, alarme, seletor de arquivos, travamento) e em que condição estava o aparelho. Sem cargas, nomes
 * nem saúde. As marcas dizem quais itens do roteiro de aparelho já aconteceram; elas não se perdem
 * quando o diário dá a volta.
 */
object NativeJournal {
    private const val PREFS = "diario-nativo"
    private const val LINES = "linhas"
    private const val MARK = "marca."
    private const val MAX = 300
    private const val MAX_TEXT = 1500

    @JvmStatic
    @JvmOverloads
    @Synchronized
    fun add(ctx: Context, text: String, vararg marks: String, now: Long = System.currentTimeMillis()) {
        val prefs = prefs(ctx)
        val line = "$now\t${text.take(MAX_TEXT).replace("\r", "").replace("\n", " | ").replace("\t", " ")}"
        val edit = prefs.edit().putString(LINES, (lines(ctx) + line).takeLast(MAX).joinToString("\n"))
        for (m in marks) edit.putLong(MARK + m, now)
        edit.apply()
    }

    @Synchronized
    fun lines(ctx: Context): List<String> = prefs(ctx).getString(LINES, "").orEmpty().split("\n").filter { '\t' in it }

    fun toJson(ctx: Context): JSObject {
        val events = JSArray()
        for (line in lines(ctx)) events.put(JSObject().put("at", line.substringBefore('\t').toLongOrNull() ?: 0L).put("text", line.substringAfter('\t')))
        val marks = JSObject()
        for ((key, value) in prefs(ctx).all) if (key.startsWith(MARK) && value is Long) marks.put(key.removePrefix(MARK), value)
        return JSObject().put("events", events).put("marks", marks)
    }

    /** O aparelho na hora: é o que a pessoa esqueceria de anotar. */
    @JvmStatic
    fun locked(ctx: Context): Boolean =
        ctx.getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true || ctx.getSystemService(PowerManager::class.java)?.isInteractive == false

    @JvmStatic
    fun music(ctx: Context): Boolean = ctx.getSystemService(AudioManager::class.java)?.isMusicActive == true

    @JvmStatic
    fun conditions(ctx: Context): String {
        val screen = if (ctx.getSystemService(PowerManager::class.java)?.isInteractive == false) "tela apagada" else if (locked(ctx)) "tela bloqueada" else "tela ligada"
        return screen + if (music(ctx)) ", com música" else ""
    }

    /** Guarda a pilha antes de o Android fechar o app; o tratamento normal segue igual. */
    @JvmStatic
    fun catchCrashes(context: Context) {
        val before = Thread.getDefaultUncaughtExceptionHandler()
        if (before is CrashHandler) return
        Thread.setDefaultUncaughtExceptionHandler(CrashHandler(context.applicationContext, before))
    }

    private class CrashHandler(val ctx: Context, val next: Thread.UncaughtExceptionHandler?) : Thread.UncaughtExceptionHandler {
        override fun uncaughtException(thread: Thread, error: Throwable) {
            try {
                val stack = StringWriter().also { error.printStackTrace(PrintWriter(it)) }.toString()
                add(ctx, "O APP FECHOU POR ERRO em ${thread.name}: $stack")
                // o processo morre a seguir: espera a gravação
                prefs(ctx).edit().putLong("ultimo-erro", System.currentTimeMillis()).commit()
            } catch (e: Throwable) {
                // nada pode atrapalhar o fechamento
            }
            next?.uncaughtException(thread, error)
        }
    }

    private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
}
