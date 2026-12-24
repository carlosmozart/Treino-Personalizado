package com.treinopersonalizado.core.rest

/** O relógio do descanso. `endsAt` em ms (0 = sem descanso), `total` em segundos; `seq` sobe a cada botão. */
data class RestClock(val endsAt: Long, val total: Long, val seq: Long)

enum class RestAction { MINUS, PLUS, SKIP, FINISH }

enum class RestEffect {
    NONE,
    /** O fim mudou: refazer o aviso e o alarme. */
    RESCHEDULE,
    /** Acabou: tirar o aviso e o alarme. */
    STOP,
    /** Acabou, e a pessoa precisa saber: tirar os dois e tocar. */
    STOP_AND_ALERT
}

/** `lateMs`: quanto o alarme do fim atrasou (só quando foi ele que encerrou). */
data class RestStep(val clock: RestClock, val effect: RestEffect, val byButton: Boolean, val lateMs: Long? = null)

/** As regras dos botões do aviso e do alarme do fim (M21), iguais às da tela. */
object RestRules {
    const val STEP_MS = 15_000L
    /** Menos que isto para o fim, o descanso acaba (mesma regra do −15 da tela). */
    const val MIN_LEFT_MS = 1_000L
    /** O alarme pode disparar um pouco antes sem ser um alarme velho. */
    private const val EARLY_MS = 1_000L

    @JvmStatic
    fun apply(clock: RestClock, action: RestAction, now: Long): RestStep {
        if (action == RestAction.FINISH) return finish(clock, now)
        // descanso que já acabou (ou toque repetido em Pular): nada muda
        if (clock.endsAt <= now) return RestStep(clock, RestEffect.NONE, false)
        val seq = clock.seq + 1
        if (action == RestAction.SKIP) return RestStep(clock.copy(endsAt = 0, seq = seq), RestEffect.STOP, true)
        val delta = if (action == RestAction.PLUS) STEP_MS else -STEP_MS
        val endsAt = clock.endsAt + delta
        val total = maxOf(1, clock.total + delta / 1000)
        return if (endsAt - now < MIN_LEFT_MS) RestStep(RestClock(0, total, seq), RestEffect.STOP_AND_ALERT, true)
        else RestStep(RestClock(endsAt, total, seq), RestEffect.RESCHEDULE, true)
    }

    private fun finish(clock: RestClock, now: Long): RestStep = when {
        clock.endsAt == 0L -> RestStep(clock, RestEffect.STOP, false)
        // o alarme de antes do +15 já estava a caminho quando o fim mudou: vale o novo
        clock.endsAt - now > EARLY_MS -> RestStep(clock, RestEffect.NONE, false)
        else -> RestStep(clock.copy(endsAt = 0), RestEffect.STOP_AND_ALERT, false, maxOf(0, now - clock.endsAt))
    }
}
