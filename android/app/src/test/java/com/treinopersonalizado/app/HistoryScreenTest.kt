package com.treinopersonalizado.app

import android.app.Application
import androidx.compose.ui.test.assertHeightIsAtLeast
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasScrollToNodeAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.unit.dp
import androidx.test.core.app.ActivityScenario
import com.treinopersonalizado.core.bridge.NativeRoute
import com.treinopersonalizado.core.training.History
import java.io.File
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

/** O Histórico inteiro, com o banco de verdade e os mesmos dados do teste da página (history-view.json). */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], application = Application::class, qualifiers = "w320dp-h640dp")
class HistoryScreenTest {
    @get:Rule val compose = createEmptyComposeRule()
    private val app = RuntimeEnvironment.getApplication()
    private val example = JSONObject(File("../../app/src/storage/fixtures/history-view.json").readText())
    private val look = JSONObject().put("look", JSONObject().put("theme", "dark").put("season", "natal").put("accent", "#b91c1c").put("textPercent", 100)).toString()

    @Before
    fun start() = NativeScreens.cancelled(app)

    @After
    fun stop() { NativeScreens.cancelled(app); dropBase(app) }

    private fun open() = ActivityScenario.launch<ScreenActivity>(ScreenActivity.intent(app, NativeRoute.HISTORY, look))
    private fun waitFor(what: SemanticsMatcher) = compose.waitUntil(10_000) { compose.onAllNodes(what).fetchSemanticsNodes().isNotEmpty() }
    private fun scrollTo(what: SemanticsMatcher) = compose.onNode(hasScrollToNodeAction()).performScrollToNode(what).let { compose.onAllNodes(what)[0] }

    @Test
    fun mostraTudoOQueAPaginaMostra() {
        useRoom(app, example.getJSONArray("records"))
        open().use {
            val months = example.getJSONArray("view").items()
            waitFor(hasText(months[0].getString("heading")))
            for (m in months) {
                scrollTo(hasText(m.getString("heading")))
                for (w in m.getJSONArray("workouts").items()) {
                    val row = hasText(w.getString("title")) and hasText(w.getString("meta")) and hasClickAction()
                    scrollTo(row).assertHeightIsAtLeast(48.dp).performClick()
                    for (e in w.getJSONArray("entries").items()) {
                        scrollTo(hasText(e.getString("name")))
                        scrollTo(hasText(e.getString("text")))
                        for (s in e.getJSONArray("sets").items()) scrollTo(hasContentDescription(s.getString("text"), substring = true))
                        e.getJSONArray("notes").let { n -> for (i in 0 until n.length()) scrollTo(hasText(n.getString(i), substring = true)) }
                    }
                    if (!w.isNull("heart")) scrollTo(hasText(w.getString("heart")))
                    scrollTo(row).performClick()
                }
                for (a in m.getJSONArray("activities").items()) { scrollTo(hasText(a.getString("title"))); scrollTo(hasText(a.getString("when"))) }
            }
        }
    }

    @Test
    @Config(fontScale = 2f)
    fun umAbertoPorVezEContinuaDepoisDeRecriar() {
        useRoom(app, example.getJSONArray("records"))
        open().use { scenario ->
            val record = hasText("A") and hasClickAction()
            val set = hasContentDescription("1.000,25×8, melhor que da última vez, recorde: maior carga, melhor 1RM estimado")
            waitFor(record)
            scrollTo(record).performClick()
            scrollTo(set)
            scenario.recreate()
            waitFor(hasText("Só para ver", substring = true))
            scrollTo(set)
            scrollTo(hasText("Quarta") and hasClickAction()).performClick()
            scrollTo(hasText("Barra Fixa"))
            assertEquals(0, compose.onAllNodes(set).fetchSemanticsNodes().size)
            scrollTo(hasText("Quarta") and hasClickAction()).performClick()
            assertEquals("o segundo toque fecha", 0, compose.onAllNodes(hasText("Barra Fixa")).fetchSemanticsNodes().size)
            compose.onNodeWithContentDescription("Voltar").performClick()
            scenario.onActivity { assertTrue(it.isFinishing) }
            assertEquals(NativeRoute.HISTORY to null, NativeScreens.takeReturn())
        }
    }

    @Test
    fun semBancoNovoDizOndePassar() { open().use { waitFor(hasText("Passe para ele em Perfil › Sobre", substring = true)) } }

    @Test
    fun falhaDeixaTentarDeNovo() {
        val answers = mutableListOf<(Result<History?>) -> Unit>()
        val model = HistoryModel { answers += it }
        assertEquals(HistoryState.Loading, model.state.value)
        answers[0](Result.failure(IllegalStateException()))
        assertEquals(HistoryState.Failed, model.state.value)
        model.read()
        assertEquals(HistoryState.Loading, model.state.value)
        val empty = History(emptyList())
        answers[1](Result.success(empty))
        assertEquals(HistoryState.Ready(empty), model.state.value)
    }

    private fun JSONArray.items(): List<JSONObject> = List(length(), ::getJSONObject)
}
