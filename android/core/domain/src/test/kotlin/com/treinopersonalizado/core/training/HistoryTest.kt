package com.treinopersonalizado.core.training

import org.junit.Assert.assertEquals
import org.junit.Test

/** O que o exemplo da página (history-view.json) não cobre. */
class HistoryTest {
    @Test
    fun oCalendarioVoltaAteAPrimeiraAtividade() {
        val h = History(emptyList(), listOf(LoggedActivity("a1", "2026-08-15", "sauna", 30)))
        assertEquals(listOf(false, true, true), listOf("2026-08", "2026-09", "2026-10").map { h.calendar(it, "2026-10-10").back })
        assertEquals("sem nada, fica no mês de hoje", false, History(emptyList()).calendar("2026-10", "2026-10-10").back)
    }

    @Test
    fun trocaDeMesPassaOAno() = assertEquals(listOf("2025-12", "2027-01", "2026-12"), listOf(History.shiftMonth("2026-01", -1), History.shiftMonth("2026-12", 1), History.shiftMonth("2026-12", 0)))
}
