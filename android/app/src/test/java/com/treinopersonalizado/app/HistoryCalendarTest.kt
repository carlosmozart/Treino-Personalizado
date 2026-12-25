package com.treinopersonalizado.app

import android.app.Application
import androidx.activity.ComponentActivity
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertHeightIsAtLeast
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsNotSelected
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasScrollToNodeAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.unit.dp
import com.treinopersonalizado.core.data.HistoryReader
import com.treinopersonalizado.core.data.ThemeChoice
import java.io.File
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

/** O calendário do Histórico, com os dados de history-view.json lidos do banco de verdade. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], application = Application::class, qualifiers = "w320dp-h640dp")
class HistoryCalendarTest {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()
    private val app = RuntimeEnvironment.getApplication()
    private val example = JSONObject(File("../../app/src/storage/fixtures/history-view.json").readText())
    private val restore by lazy { StateRestorationTester(compose) }

    @Before
    fun open() {
        useRoom(app, example.getJSONArray("records"))
        val history = onBase(app) { it.withData(HistoryReader::read) }!!
        restore.setContent {
            VigorTheme(Look(ThemeChoice.DARK, null, Color.Red, 100), true) { HistoryScreen(ReadState.Ready(history), {}, {}, today = example.getString("today")) }
        }
        find(hasText("Calendário")).assertIsNotSelected().performClick().assertIsSelected()
    }

    @After
    fun stop() = dropBase(app)

    private fun find(what: SemanticsMatcher) = compose.onNode(hasScrollToNodeAction()).performScrollToNode(what).let { compose.onNode(what) }
    private fun day(label: String) = find(hasContentDescription(label) and hasClickAction())
    private fun count(what: SemanticsMatcher) = compose.onAllNodes(what).fetchSemanticsNodes().size

    @Test
    fun cadaMesDizOMesmoQueAPagina() {
        val months = example.getJSONArray("calendar").let { a -> List(a.length()) { a.getJSONObject(it) } }.filter { it.getString("month") >= "2026-09" }.reversed()
        for (m in months) {
            find(hasText(m.getString("title")) and hasText(m.getString("summary")))
            val weeks = m.getJSONArray("weeks")
            for (i in 0 until weeks.length()) for (j in 0 until 7) weeks.getJSONArray(i).optJSONObject(j)?.let { d ->
                val node = day(d.getString("label"))
                if (d.getBoolean("future")) node.assertIsNotEnabled() else node.assertIsEnabled().assertHeightIsAtLeast(48.dp)
            }
            find(hasContentDescription("Próximo mês")).let { if (m.getBoolean("forward")) it.assertIsEnabled() else it.assertIsNotEnabled() }
            find(hasContentDescription("Mês anterior")).let { if (m.getBoolean("back")) it.assertIsEnabled().performClick() else it.assertIsNotEnabled() }
        }
    }

    @Test
    fun oDiaMostraOsTreinosDeleESobreviveARecriacao() {
        find(hasText("Toque num dia para ver o treino."))
        day("1 de dezembro, Escalada").performClick()
        find(hasText("Escalada · 1 h"))
        day("2 de dezembro, sem treino").performClick().assertIsSelected()
        find(hasText("Nenhum treino em 2 dez."))
        assertEquals(0, count(hasText("Escalada · 1 h")))

        find(hasContentDescription("Mês anterior")).performClick()
        find(hasText("Toque num dia para ver o treino."))
        day("3 de novembro, 2 treinos, 9,2 t").performClick()
        find(hasText("Quarta") and hasClickAction()).performClick()
        find(hasText("Barra Fixa"))
        restore.emulateSavedInstanceStateRestore()
        find(hasText("Barra Fixa"))
        find(hasText("A") and hasClickAction())
        day("3 de novembro, 2 treinos, 9,2 t").assertIsSelected().performClick()
        assertEquals("o segundo toque solta o dia", 0, count(hasText("Barra Fixa")))

        day("5 de novembro, sem treino").performClick()
        find(hasContentDescription("Próximo mês")).performClick()
        find(hasText("Dezembro de 2026"))
        find(hasContentDescription("Mês anterior")).performClick()
        day("5 de novembro, sem treino").assertIsNotSelected()
        find(hasText("Lista")).performClick()
        find(hasText("Novembro de 2026 · 2 treinos"))
        assertEquals(0, count(hasContentDescription("Próximo mês")))
    }
}
