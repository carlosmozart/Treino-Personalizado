package com.treinopersonalizado.app

import android.content.Context
import androidx.compose.ui.graphics.Color
import androidx.lifecycle.ViewModel
import com.treinopersonalizado.core.bridge.OperationResult
import com.treinopersonalizado.core.data.SettingsEdit
import com.treinopersonalizado.core.data.ThemeChoice
import com.treinopersonalizado.core.records.DataRepository
import java.util.concurrent.atomic.AtomicInteger
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import org.json.JSONArray
import org.json.JSONObject

/** Um trecho de texto, com endereço se for um link. */
internal data class TextPart(val text: String, val href: String? = null)
internal data class Credit(val title: String, val paragraphs: List<List<TextPart>>)
internal data class Notes(val version: String, val items: List<String>)

/** O que a página manda ao abrir (aboutInput, em NativeAbout.tsx). */
internal data class AboutInput(val look: Look, val version: String, val notes: List<Notes>, val credits: List<Credit>, val problemUrl: String?, val errors: String?) {
    companion object {
        fun parse(text: String): AboutInput {
            val o = JSONObject(text)
            return AboutInput(
                lookOf(o.getJSONObject("look")),
                o.getString("version"),
                o.getJSONArray("notes").objects { n -> Notes(n.getString("version"), n.getJSONArray("items").let { a -> List(a.length(), a::getString) }) },
                o.getJSONArray("credits").objects { s ->
                    Credit(s.getString("title"), s.getJSONArray("paragraphs").let { ps -> List(ps.length()) { i -> parts(ps.getJSONArray(i)) } })
                },
                (o.opt("problemUrl") as? String)?.takeIf(::isWebAddress), o.opt("errors") as? String
            )
        }

        private fun <T> JSONArray.objects(read: (JSONObject) -> T): List<T> = List(length()) { read(getJSONObject(it)) }
        private fun parts(list: JSONArray): List<TextPart> = List(list.length()) {
            when (val v = list.get(it)) {
                is JSONObject -> TextPart(v.getString("text"), v.getString("href").takeIf(::isWebAddress))
                else -> TextPart(v.toString())
            }
        }
    }
}

/** A aparência que a página mandou (Look, em native-screens.ts). */
internal fun lookOf(o: JSONObject) = Look(
    ThemeChoice.of(o.getString("theme")), Season.entries.firstOrNull { it.wire == o.opt("season") },
    Color(android.graphics.Color.parseColor(o.getString("accent"))), o.getInt("textPercent").coerceIn(80, 150)
)

/** A tela só abre páginas da web, nunca outro tipo de endereço. */
internal fun isWebAddress(url: String) = url.startsWith("https://")

/** De onde vem e para onde vai o tema. As respostas podem chegar de outra linha. */
internal interface ThemeStore {
    /** Null: os dados ainda estão no banco antigo, que só a página abre. */
    fun read(done: (ThemeChoice?) -> Unit)
    fun write(choice: ThemeChoice, done: (saved: Boolean) -> Unit)
}

/** O banco do app, pela mesma linha da página. */
internal class BaseThemeStore(context: Context) : ThemeStore {
    private val app = context.applicationContext

    override fun read(done: (ThemeChoice?) -> Unit) = BaseLine.ask(app, { base -> base.withData { edit(it).theme() } }) { done(it.getOrNull()) }

    override fun write(choice: ThemeChoice, done: (Boolean) -> Unit) = BaseLine.ask(app, { base -> base.withData { edit(it).setTheme(choice) } }) { r ->
        val result = r.getOrNull()
        val saved = result is OperationResult.Confirmed
        if (saved) NativeJournal.add(app, "tema trocado na tela em Kotlin", "screen.theme")
        else NativeJournal.add(app, "a tela em Kotlin não gravou o tema: ${(result as? OperationResult.Failed)?.code ?: r.exceptionOrNull()?.javaClass?.simpleName ?: "sem o banco novo"}")
        done(saved)
    }

    private fun edit(data: DataRepository) = SettingsEdit(data, ::isoNow)
}

/** Como o toISOString() da página: sempre com três casas. `java.time` só existe do Android 8 em diante. */
internal fun isoNow(ms: Long = System.currentTimeMillis()): String =
    java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", java.util.Locale.ROOT).apply { timeZone = java.util.TimeZone.getTimeZone("UTC") }.format(java.util.Date(ms))

/** `editable` null: ainda lendo. `theme` null: vale o que a página mandou. */
internal data class AboutState(val theme: ThemeChoice? = null, val editable: Boolean? = null, val failed: Boolean = false)

internal class AboutModel(private val store: ThemeStore) : ViewModel() {
    private val mutable = MutableStateFlow(AboutState())
    val state: StateFlow<AboutState> = mutable.asStateFlow()
    /** O que o banco confirmou por último. */
    @Volatile private var saved: ThemeChoice? = null
    private val order = AtomicInteger()

    init { store.read { theme -> saved = theme; mutable.value = AboutState(theme, theme != null) } }

    /** Aparece na hora; se não gravar, volta ao que estava gravado e avisa. */
    fun choose(choice: ThemeChoice) {
        if (mutable.value.editable != true || mutable.value.theme == choice) return
        val turn = order.incrementAndGet()
        mutable.update { it.copy(theme = choice, failed = false) }
        store.write(choice) { ok ->
            if (ok) saved = choice
            // um toque mais novo já está a caminho: é ele que decide
            else if (order.get() == turn) mutable.update { it.copy(theme = saved, failed = true) }
        }
    }
}
