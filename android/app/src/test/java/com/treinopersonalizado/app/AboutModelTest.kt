package com.treinopersonalizado.app

import com.treinopersonalizado.core.data.ThemeChoice
import com.treinopersonalizado.core.data.ThemeChoice.DARK
import com.treinopersonalizado.core.data.ThemeChoice.LIGHT
import com.treinopersonalizado.core.data.ThemeChoice.SYSTEM
import org.junit.Assert.assertEquals
import org.junit.Test

class AboutModelTest {
    /** Guarda as respostas para o teste dar na ordem que quiser. */
    private class Slow : ThemeStore {
        lateinit var loaded: (ThemeChoice?) -> Unit
        val writes = mutableListOf<Pair<ThemeChoice, (Boolean) -> Unit>>()
        override fun read(done: (ThemeChoice?) -> Unit) { loaded = done }
        override fun write(choice: ThemeChoice, done: (saved: Boolean) -> Unit) { writes += choice to done }
    }

    private val store = Slow()
    private val model = AboutModel(store)

    @Test
    fun soMudaDepoisDeLer() {
        assertEquals(AboutState(), model.state.value)
        model.choose(DARK)
        assertEquals(0, store.writes.size)
        store.loaded(LIGHT)
        assertEquals(AboutState(LIGHT, true), model.state.value)
        model.choose(LIGHT)
        assertEquals("o mesmo tema não grava de novo", 0, store.writes.size)
    }

    @Test
    fun semBancoNovoNaoMuda() {
        store.loaded(null)
        assertEquals(AboutState(null, false), model.state.value)
        model.choose(DARK)
        assertEquals(0, store.writes.size)
    }

    @Test
    fun falhaVoltaAoGravado() {
        store.loaded(SYSTEM)
        model.choose(DARK)
        store.writes[0].second(true)
        model.choose(LIGHT)
        assertEquals("aparece na hora", LIGHT, model.state.value.theme)
        store.writes[1].second(false)
        assertEquals(AboutState(DARK, true, failed = true), model.state.value)
        model.choose(LIGHT)
        assertEquals(AboutState(LIGHT, true, failed = false), model.state.value)
    }

    @Test
    fun oUltimoToqueDecide() {
        store.loaded(SYSTEM)
        model.choose(DARK)
        model.choose(LIGHT)
        store.writes[0].second(false)
        assertEquals("a falha do toque antigo não mexe na tela", AboutState(LIGHT, true), model.state.value)
        store.writes[1].second(true)
        assertEquals(AboutState(LIGHT, true), model.state.value)
    }

    @Test
    fun horaComoADaPagina() = assertEquals("2026-10-12T13:00:00.007Z", isoNow(1791810000007))
}
