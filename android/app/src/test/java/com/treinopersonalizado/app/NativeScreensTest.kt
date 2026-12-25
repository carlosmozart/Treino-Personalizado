package com.treinopersonalizado.app

import android.app.Application
import com.treinopersonalizado.core.bridge.NativeRoute
import com.treinopersonalizado.core.bridge.NativeRoute.ABOUT
import com.treinopersonalizado.core.bridge.NativeRoute.HISTORY
import com.treinopersonalizado.core.bridge.NativeRoute.STATS
import com.treinopersonalizado.core.bridge.ReturnAction
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [24, 35], application = Application::class)
class NativeScreensTest {
    private val app = RuntimeEnvironment.getApplication()

    @After
    fun clean() { NativeScreens.cancelled(app) }

    /** O processo morreu: o que estava só na memória some. */
    private fun restart() { NativeScreens.takeReturn() }

    @Test
    fun soNoAppDeTeste() {
        assertEquals("o app oficial não oferece", emptyList<Any>(), NativeScreens.routes(app))
        assertEquals(NativeRoute.entries, NativeScreens.routes(app, allowed = true))
    }

    @Test
    fun telaQueFechaOAppNaoEOferecidaDeNovoAteInstalarOutra() {
        NativeScreens.opening(app, ABOUT)
        restart()
        assertEquals("só a que falhou", listOf(HISTORY, STATS), NativeScreens.routes(app, true))
        assertEquals("continua assim", listOf(HISTORY, STATS), NativeScreens.routes(app, true))
        shadowOf(app.packageManager).getInternalMutablePackageInfo(app.packageName).lastUpdateTime = 99
        assertEquals(NativeRoute.entries, NativeScreens.routes(app, true))
    }

    @Test
    fun encerradaDepoisDeAparecerContinuaValendo() {
        NativeScreens.opening(app, ABOUT)
        NativeScreens.entered(ABOUT)
        NativeScreens.shown(app)
        restart()
        assertEquals(NativeRoute.entries, NativeScreens.routes(app, true))
    }

    @Test
    fun aPaginaQueRecarregaComATelaAbrindoNaoADescarta() {
        NativeScreens.opening(app, ABOUT)
        NativeScreens.entered(ABOUT)
        assertEquals(NativeRoute.entries, NativeScreens.routes(app, true))
    }

    @Test
    fun aVoltaEEntregueUmaVez() {
        assertNull(NativeScreens.takeReturn())
        NativeScreens.entered(ABOUT)
        assertEquals(ABOUT to null, NativeScreens.takeReturn())
        NativeScreens.entered(ABOUT)
        NativeScreens.ask(ReturnAction.REPORT)
        assertEquals(ABOUT to ReturnAction.REPORT, NativeScreens.takeReturn())
        assertNull(NativeScreens.takeReturn())
    }
}
