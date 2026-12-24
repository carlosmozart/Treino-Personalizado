package com.treinopersonalizado.core.rest

import org.junit.Assert.assertEquals
import org.junit.Test

class RestRulesTest {
    private val now = 1_000_000L
    private val resting = RestClock(now + 60_000, 90, 3)

    @Test
    fun maisEMenos15MudamOFimEOTotal() {
        assertEquals(RestStep(RestClock(now + 75_000, 105, 4), RestEffect.RESCHEDULE, true), RestRules.apply(resting, RestAction.PLUS, now))
        assertEquals(RestStep(RestClock(now + 45_000, 75, 4), RestEffect.RESCHEDULE, true), RestRules.apply(resting, RestAction.MINUS, now))
    }

    @Test
    fun menos15PertoDoFimEncerraEToca() {
        val almost = resting.copy(endsAt = now + 15_500)
        assertEquals(RestStep(RestClock(0, 75, 4), RestEffect.STOP_AND_ALERT, true), RestRules.apply(almost, RestAction.MINUS, now))
        // sobra exatamente 1 s: ainda descansa
        assertEquals(RestEffect.RESCHEDULE, RestRules.apply(almost.copy(endsAt = now + 16_000), RestAction.MINUS, now).effect)
    }

    @Test
    fun pularDuasVezesContaUma() {
        val first = RestRules.apply(resting, RestAction.SKIP, now)
        assertEquals(RestStep(RestClock(0, 90, 4), RestEffect.STOP, true), first)
        assertEquals(RestStep(first.clock, RestEffect.NONE, false), RestRules.apply(first.clock, RestAction.SKIP, now))
        assertEquals(RestEffect.NONE, RestRules.apply(first.clock, RestAction.PLUS, now).effect)
    }

    @Test
    fun oAlarmeTocaUmaVezEContaOAtraso() {
        val end = RestRules.apply(resting, RestAction.FINISH, resting.endsAt + 2_300)
        assertEquals(RestStep(RestClock(0, 90, 3), RestEffect.STOP_AND_ALERT, false, 2_300), end)
        assertEquals(RestEffect.STOP, RestRules.apply(end.clock, RestAction.FINISH, resting.endsAt + 2_400).effect)
        // um pouco adiantado não é alarme velho
        assertEquals(0L, RestRules.apply(resting, RestAction.FINISH, resting.endsAt - 500).lateMs)
    }

    @Test
    fun alarmeDeAntesDoMais15NaoEncerraODescansoNovo() {
        val more = RestRules.apply(resting, RestAction.PLUS, resting.endsAt - 10)
        assertEquals(RestStep(more.clock, RestEffect.NONE, false), RestRules.apply(more.clock, RestAction.FINISH, resting.endsAt + 5))
    }
}
