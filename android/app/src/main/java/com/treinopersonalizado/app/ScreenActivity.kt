package com.treinopersonalizado.app

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.withFrameNanos
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import com.treinopersonalizado.core.bridge.NativeRoute
import com.treinopersonalizado.core.bridge.ReturnAction
import org.json.JSONObject

/** KT16: a janela das telas em Kotlin. Fica por cima da página, que continua viva embaixo; voltar é fechar esta. */
class ScreenActivity : ComponentActivity() {
    private val about: AboutModel by viewModels { viewModelFactory { initializer { AboutModel(BaseThemeStore(applicationContext)) } } }
    private val history: HistoryModel by viewModels { viewModelFactory { initializer { HistoryModel(applicationContext) } } }
    private val stats: StatsModel by viewModels { viewModelFactory { initializer { StatsModel(applicationContext, JSONObject(intent.getStringExtra(INPUT).orEmpty()).getJSONObject("groups")) } } }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // o Android pode recriar só esta tela, num processo novo
        NativeJournal.catchCrashes(this)
        val route = NativeRoute.of(intent.getStringExtra(ROUTE))
        val screen = try { screenFor(route, intent.getStringExtra(INPUT).orEmpty()) } catch (e: Exception) { null }
        if (route == null || screen == null) {
            NativeJournal.add(this, "tela em Kotlin sem o que mostrar")
            finish()
            return
        }
        NativeScreens.entered(route)
        setContent(content = screen)
    }

    private fun screenFor(route: NativeRoute?, input: String): (@Composable () -> Unit)? = when (route) {
        NativeRoute.ABOUT -> AboutInput.parse(input).let { { About(it) } }
        NativeRoute.HISTORY -> lookOf(JSONObject(input).getJSONObject("look")).let { { HistoryPage(it) } }
        NativeRoute.STATS -> JSONObject(input).let { o -> lookOf(o.getJSONObject("look")) to statsCards(o.getJSONArray("cards")) }.let { (look, cards) -> { StatsPage(look, cards) } }
        null -> null
    }

    @Composable
    private fun About(input: AboutInput) {
        val state by about.state.collectAsStateWithLifecycle()
        val look = input.look.copy(theme = state.theme ?: input.look.theme)
        Themed(look) { AboutScreen(input, look.theme, state, about::choose, onBack = ::finish, onReport = { NativeScreens.ask(ReturnAction.REPORT); finish() }) }
    }

    @Composable
    private fun HistoryPage(look: Look) {
        val state by history.state.collectAsStateWithLifecycle()
        Themed(look) { HistoryScreen(state, onBack = ::finish, onRetry = history::read) }
    }

    @Composable
    private fun StatsPage(look: Look, cards: List<StatsCard>) {
        val state by stats.state.collectAsStateWithLifecycle()
        LifecycleResumeEffect(Unit) { stats.resumed(); onPauseOrDispose { } }
        Themed(look) { StatsScreen(state, cards, onBack = ::finish, onRetry = stats::read) }
    }

    /** As cores, também nas barras do Android; e o aviso de que a tela funciona neste aparelho. */
    @Composable
    private fun Themed(look: Look, content: @Composable () -> Unit) {
        val dark = isDark(look.theme)
        LaunchedEffect(dark) {
            val style = if (dark) SystemBarStyle.dark(Color.TRANSPARENT) else SystemBarStyle.light(Color.TRANSPARENT, Color.argb(0x80, 0x1b, 0x1b, 0x1b))
            enableEdgeToEdge(style, style)
        }
        LaunchedEffect(Unit) { withFrameNanos { }; NativeScreens.shown(applicationContext) }
        VigorTheme(look, dark, content)
    }

    companion object {
        private const val ROUTE = "rota"
        private const val INPUT = "entrada"
        fun intent(context: Context, route: NativeRoute, input: String): Intent =
            Intent(context, ScreenActivity::class.java).putExtra(ROUTE, route.wire).putExtra(INPUT, input)
    }
}
