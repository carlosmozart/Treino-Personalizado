package com.treinopersonalizado.app

import android.app.Application
import androidx.activity.ComponentActivity
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasScrollToNodeAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.performScrollToNode
import androidx.test.core.app.ActivityScenario
import com.treinopersonalizado.core.bridge.NativeRoute
import com.treinopersonalizado.core.data.StatsReader
import com.treinopersonalizado.core.data.ThemeChoice
import com.treinopersonalizado.core.training.Moment
import com.treinopersonalizado.core.training.QueryData
import com.treinopersonalizado.core.training.Stats
import com.treinopersonalizado.core.training.TrainingData
import java.io.File
import java.util.TimeZone
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

/** As Estatísticas inteiras, com o banco de verdade e os mesmos dados do teste da página (stats-view.json). */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], application = Application::class, qualifiers = "w320dp-h640dp")
class StatsScreenTest {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()
    private val app = RuntimeEnvironment.getApplication()
    private val example = JSONObject(File("../../app/src/storage/fixtures/stats-view.json").readText())

    @After
    fun stop() { NativeScreens.cancelled(app); dropBase(app) }

    private fun JSONArray.items(): List<JSONObject> = List(length(), ::getJSONObject)
    private fun scrollTo(what: SemanticsMatcher) = compose.onNode(hasScrollToNodeAction()).performScrollToNode(what)
    private fun show(stats: Stats, cards: List<StatsCard> = StatsCard.entries) =
        compose.setContent { VigorTheme(Look(ThemeChoice.DARK, null, Color.Red, 100), true) { StatsScreen(ReadState.Ready(stats), cards, {}, {}) } }

    @Test
    fun mostraTudoOQueAPaginaMostra() {
        useRoom(app, example.getJSONArray("records"))
        val view = example.getJSONArray("views").getJSONObject(1)
        show(onBase(app) { base -> base.withData { StatsReader.read(it, example.getJSONObject("groups"), Moment(view.getLong("now"), TimeZone.getTimeZone(example.getString("timeZone")))) } }!!)
        for (b in view.getJSONArray("blocks").items()) scrollTo(hasText(b.getString("label")) and hasText(b.getString("value")) and hasText(b.getString("hint"), substring = true))
        view.getJSONObject("heat").let { scrollTo(hasContentDescription(it.getString("said"))); scrollTo(hasText(it.getString("text"))) }
        view.getJSONObject("volume").let { v ->
            scrollTo(hasText("Esta semana: ${v.getString("now")} · semana passada: ${v.getString("before")}"))
            scrollTo(hasText("${v.getString("change")} contra a semana passada"))
            scrollTo(hasContentDescription(v.getString("said")))
            scrollTo(hasText(v.getString("foot")))
        }
        for (card in listOf("series", "groups", "recovery")) for (r in view.getJSONObject(card).getJSONArray("rows").items()) scrollTo(hasContentDescription(r.getString("said")))
        for (card in listOf("series", "recovery")) scrollTo(hasText(view.getJSONObject(card).getString("intro")))
        scrollTo(hasText(view.getJSONObject("groups").getJSONArray("untrained").let { a -> List(a.length(), a::getString) }.joinToString(" · ")))
        for (r in view.getJSONArray("balance").items()) scrollTo(hasText(r.getString("a")) and hasText(r.getString("b")) and hasText(r.getString("text")))
    }

    @Test
    @Config(fontScale = 2f)
    fun semTreinosESoOsCartoesEscolhidosNaOrdem() {
        val cards = statsCards(JSONArray(listOf("equilibrio", "exercicio", "grupos", "relogio")))
        assertEquals(listOf(StatsCard.BALANCE, StatsCard.GROUPS), cards)
        show(Stats(QueryData(TrainingData(emptyList()), emptyMap()), Moment(0, TimeZone.getTimeZone("UTC"))), cards)
        scrollTo(hasText("some a carga × repetições de todas as séries"))
        scrollTo(hasText("Faça os dois de um par para ver.", substring = true))
        scrollTo(hasText("Sem séries registradas no período."))
        assertEquals(0, compose.onAllNodes(hasText("Volume semanal")).fetchSemanticsNodes().size)
    }

    @Test
    fun abrePelaRotaComOQueAPaginaManda() {
        useRoom(app, example.getJSONArray("records"))
        val input = JSONObject().put("look", JSONObject().put("theme", "light").put("season", JSONObject.NULL).put("accent", "#2563eb").put("textPercent", 100))
            .put("groups", example.getJSONObject("groups")).put("cards", JSONArray(listOf("calor")))
        ActivityScenario.launch<ScreenActivity>(ScreenActivity.intent(app, NativeRoute.STATS, input.toString())).use {
            compose.waitUntil(10_000) { compose.onAllNodes(hasText("Últimos 6 meses")).fetchSemanticsNodes().isNotEmpty() }
        }
    }

    @Test
    fun naVoltaSoReleSePassouUmMinuto() {
        val answers = mutableListOf<(Result<Stats?>) -> Unit>()
        var clock = 0L
        val model = StatsModel({ answers += it }) { clock }
        val stats = Stats(QueryData(TrainingData(emptyList()), emptyMap()), Moment(0, TimeZone.getTimeZone("UTC")))
        model.resumed()
        assertEquals("ainda lendo", 1, answers.size)
        answers[0](Result.success(stats))
        clock = 59_999
        model.resumed()
        assertEquals(1, answers.size)
        clock = 60_000
        model.resumed()
        assertEquals(2, answers.size)
        assertEquals("não pisca", ReadState.Ready(stats), model.state.value)
    }
}
