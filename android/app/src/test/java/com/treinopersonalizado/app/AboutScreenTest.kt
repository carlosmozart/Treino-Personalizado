package com.treinopersonalizado.app

import android.app.Application
import android.content.ClipboardManager
import android.content.Intent
import androidx.compose.ui.test.assertHeightIsAtLeast
import androidx.compose.ui.test.assertIsNotSelected
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isSelectable
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.unit.dp
import androidx.test.core.app.ActivityScenario
import com.treinopersonalizado.core.bridge.NativeRoute
import com.treinopersonalizado.core.bridge.ReturnAction
import java.io.File
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

/** A tela Sobre inteira, com a entrada que a página gera (about-input.json) e o banco de verdade. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], application = Application::class, qualifiers = "w320dp-h640dp")
class AboutScreenTest {
    @get:Rule val compose = createEmptyComposeRule()
    private val app = RuntimeEnvironment.getApplication()
    private val example = File("../../app/src/platform/fixtures/about-input.json").readText()

    @Before
    fun start() = NativeScreens.cancelled(app)

    @After
    fun stop() { NativeScreens.cancelled(app); dropBase(app) }

    private fun open(input: String = example) = ActivityScenario.launch<ScreenActivity>(ScreenActivity.intent(app, NativeRoute.ABOUT, input))
    private fun settings() = onBase(app) { b -> b.withData { d -> JSONObject(d.record("settings", "").json!!) } }!!
    private fun waitFor(text: String) = compose.waitUntil(20_000) { compose.onAllNodesWithText(text).fetchSemanticsNodes().isNotEmpty() }

    @Test
    fun trocaOTemaNoBancoEContinuaDepoisDeRecriar() {
        useRoom(app, JSONArray(listOf(record("root", JSONObject().put("schemaVersion", 1)), record("settings", JSONObject().put("theme", "light").put("futuro", 7)))))
        open().use { scenario ->
            waitFor("Escuro")
            compose.onNodeWithText("Claro").assertIsSelected()
            compose.onNodeWithText("Escuro").performScrollTo().assertHeightIsAtLeast(48.dp).performClick()
            compose.onNodeWithText("Escuro").assertIsSelected()
            compose.waitUntil(20_000) { settings().getString("theme") == "dark" }
            assertEquals("o resto do registro fica", 7, settings().getInt("futuro"))
            scenario.recreate()
            waitFor("Escuro")
            compose.onNodeWithText("Escuro").assertIsSelected()
            compose.onNodeWithText("Claro").assertIsNotSelected()
        }
        // outra abertura lê do banco, e não do que a página mandou
        open().use { waitFor("Escuro"); compose.onNodeWithText("Escuro").assertIsSelected() }
    }

    @Test
    fun semBancoNovoSoMostraOndeMudar() {
        open().use {
            waitFor("Por enquanto o tema muda em Perfil › Aparência. Aqui, só depois de passar para o banco novo.")
            assertEquals(0, compose.onAllNodes(isSelectable()).fetchSemanticsNodes().size)
        }
    }

    @Test
    @Config(fontScale = 2f)
    fun textosEAcoesComFonteGrande() {
        open().use { scenario ->
            waitFor("Versão 3.43.0")
            compose.onNodeWithText("Segunda novidade.").performScrollTo().assertExists()
            compose.onNodeWithText("Programas de código aberto").performScrollTo().performClick()
            compose.onNode(hasText("Jetpack Compose", substring = true)).performScrollTo().assertExists()
            compose.onNodeWithText("Copiar registro de erros").performScrollTo().assertHeightIsAtLeast(48.dp).performClick()
            waitFor("Registro copiado.")
            assertEquals("Versão 3.43.0\nerro de exemplo", app.getSystemService(ClipboardManager::class.java).primaryClip!!.getItemAt(0).text)
            compose.onNodeWithText("Relatar um problema").performScrollTo().performClick()
            compose.waitForIdle()
            scenario.onActivity { a ->
                val web = shadowOf(a).nextStartedActivity
                assertEquals(Intent.ACTION_VIEW, web.action)
                assertEquals("https://github.com/exemplo/issues/new", web.dataString)
            }
            compose.onNode(hasText("Gerar relatório") and hasClickAction()).performScrollTo().performClick()
            scenario.onActivity { assertTrue(it.isFinishing) }
            assertEquals(NativeRoute.ABOUT to ReturnAction.REPORT, NativeScreens.takeReturn())
        }
    }

    @Test
    fun voltarFechaSemPedirNada() {
        open().use { scenario ->
            waitFor("Versão 3.43.0")
            compose.onNodeWithContentDescription("Voltar").performClick()
            scenario.onActivity { assertTrue(it.isFinishing) }
            assertEquals(NativeRoute.ABOUT to null, NativeScreens.takeReturn())
        }
    }

    @Test
    fun entradaIlegivelFechaSemTravar() {
        open("{}").use { assertEquals(androidx.lifecycle.Lifecycle.State.DESTROYED, it.state) }
        assertNull(NativeScreens.takeReturn())
        assertTrue(NativeJournal.lines(app).any { "sem o que mostrar" in it })
        assertNull("só páginas da web", AboutInput.parse(example.replace("https://github.com/exemplo", "intent://exemplo")).problemUrl)
    }
}
