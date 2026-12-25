package com.treinopersonalizado.core.protocol

import com.treinopersonalizado.core.training.Dates
import com.treinopersonalizado.core.training.Moment
import com.treinopersonalizado.core.training.decimal
import com.treinopersonalizado.core.training.round1
import java.util.TimeZone

/** `t` em milissegundos. */
data class CurvePoint(val t: Double, val value: Double)
data class CurveWeek(val week: Int, val start: String, val max: Double, val min: Double)
/** `now`: nulo fora do período mostrado. `steadyWeeks`: até chegar perto do estável. */
data class Curve(val points: List<CurvePoint>, val now: Long?, val lastDose: Double, val doses: Int, val steadyWeeks: Int, val weeks: List<CurveWeek>) { val max get() = points.maxOf { it.value } }

/**
 * A quantidade estimada ainda ativa, com a meia-vida que a pessoa informa: cada dose entra inteira na hora e cai
 * pela metade a cada meia-vida, e o que sobra das anteriores soma. Não é nível no sangue (protocol-curve.ts).
 */
class Curves(private val zone: TimeZone) {
    private class Taken(val t: Double, val amount: Double)

    private fun at(date: String, hour: Double) = Dates.at(date, 0, zone) + hour * HOUR

    private fun doses(data: ProtocolData, p: Protocol, item: ProtocolItem, logged: Boolean, today: String, until: String): List<Taken> {
        // sem horário informado, as doses do dia se espalham a partir das 8h
        fun hour(slot: Int) = item.clock(slot)?.let { it.hour + it.minute / 60.0 } ?: (DOSE_HOUR + slot * 24.0 / item.daily)
        val real = if (logged) data.doses.values.filter { it.protocolId == p.id && it.itemId == item.id && it.date <= today } else emptyList()
        val done = real.map { it.date to it.slot }.toSet()
        // a hora do registro, se foi no mesmo dia; senão, a prevista
        val past = real.map { d -> Taken(Dates.instant(d.at, zone)?.takeIf { Dates.keyAt(it, zone) == d.date }?.toDouble() ?: at(d.date, hour(d.slot)), d.dose) }
        val planned = Protocols.dates(p.startDate, until).filter { Protocols.isDue(p, item, it) }.flatMap { d -> (0 until item.daily).asSequence().filter { !logged || d >= today && d to it !in done }.map { Taken(at(d, hour(it)), item.dose) } }
        return (past + planned).sortedBy { it.t }
    }

    private fun active(doses: List<Taken>, t: Double, halfLife: Double) = doses.asSequence().takeWhile { it.t <= t }.fold(0.0) { n, d -> n + d.amount * Math.pow(0.5, (t - d.t) / halfLife) }

    /** `logged`: até hoje valem as doses registradas; sem isso, a curva é a do plano. */
    fun estimate(data: ProtocolData, p: Protocol, item: ProtocolItem, logged: Boolean, now: Moment): Curve? {
        val half = item.halfLifeHours?.takeIf { it >= MIN_HALF_LIFE } ?: return null
        val today = now.today
        val end = Protocols.end(p)
        val until = end ?: Dates.addDays(maxOf(today, p.startDate), AHEAD_DAYS)
        val doses = doses(data, p, item, logged, today, until).ifEmpty { return null }
        // o contínuo não tem queda no fim: a curva para na última dose mostrada
        val tail = if (end == null) 0 else Math.min(MAX_TAIL_DAYS, Math.ceil(5 * half / 24).toInt())
        val begin = at(p.startDate, 0.0)
        val from = Math.max(begin, at(Dates.addDays(today, -BACK_DAYS), 0.0))
        val to = Math.max(doses.last().t, at(until, 0.0) + DAY) + tail * DAY
        if (to <= from) return null

        // uma grade regular e, em cada dose, o instante antes e o depois: o "dente" da curva
        val step = Math.max(HOUR, (to - from) / MAX_POINTS)
        val grid = generateSequence(from) { it + step }.takeWhile { it <= to }.map { Math.round(it).toDouble() } + doses.asSequence().filter { it.t in from..to }.flatMap { sequenceOf(it.t - 1, it.t) }
        val points = grid.toSortedSet().map { CurvePoint(it, active(doses, it, half * HOUR)) }
        // as horas antes da primeira dose não contam
        val weeks = points.filter { it.t >= doses.first().t }.groupBy { Math.floor((it.t - begin) / (7 * DAY)).toInt() + 1 }.map { (week, list) ->
            CurveWeek(week, Dates.addDays(p.startDate, (week - 1) * 7), list.maxOf { it.value }, list.minOf { it.value })
        }
        return Curve(points, now.ms.takeIf { it.toDouble() in from..to }, doses.last().t, doses.size, Math.ceil(5 * half / (24 * 7)).toInt().coerceAtLeast(1), weeks)
    }

    companion object {
        private const val HOUR = 3_600_000.0
        private const val DAY = 24 * HOUR
        private const val DOSE_HOUR = 8
        /** A curva vai até 5 meias-vidas depois da última dose, no máximo 8 semanas. */
        private const val MAX_TAIL_DAYS = 56
        private const val AHEAD_DAYS = 56
        private const val BACK_DAYS = 182
        private const val MAX_POINTS = 360
        const val MIN_HALF_LIFE = 0.5
        const val MAX_HALF_LIFE = 90 * 24.0

        /** "8 h", "1,5 dias". */
        fun halfLifeText(hours: Double): String = if (hours < 48) "${decimal(round1(hours))} h" else round1(hours / 24).let { "${decimal(it)} ${if (it == 1.0) "dia" else "dias"}" }
    }
}
