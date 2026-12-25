package com.treinopersonalizado.core.protocol

import com.treinopersonalizado.core.training.Dates
import com.treinopersonalizado.core.training.Weekday
import com.treinopersonalizado.core.training.decimal
import com.treinopersonalizado.core.training.roundKg
import java.util.Locale

/** Uma dose prevista: `slot` é qual das `of` doses do dia. `taken`: a registrada, se houver. */
data class DueDose(val protocol: Protocol, val item: ProtocolItem, val date: String, val slot: Int, val of: Int, val taken: Dose?) { val label get() = "${slot + 1}ª de $of" }
/** `week`: a atual, a partir de 1; 0 antes de começar. */
data class ProtocolStatus(val week: Int, val totalWeeks: Int?, val ended: Boolean, val future: Boolean, val end: String?, val daysLeft: Int?)
data class Adherence(val due: Int, val taken: Int)

/** O que está previsto, registrado e atrasado (protocol.ts). O app nunca sugere substância nem dose. */
object Protocols {
    const val MAX_DAILY = 6

    // ---------- textos ----------

    /** "250 mg", "0,5 ml", "1 comprimido", "2 gotas". */
    fun text(dose: Double, unit: DoseUnit): String = "${decimal(dose)} ${unit.wire}${if ((unit == DoseUnit.TABLET || unit == DoseUnit.DROP) && dose != 1.0) "s" else ""}"

    /** Abaixo de 0,1 ml, com três casas. */
    fun volumeText(ml: Double): String = "${decimal(if (ml < 0.1) ml else roundKg(ml))} ml"

    /** Marcas da seringa de insulina (1 ml = 100), de meia em meia. */
    fun syringe(ml: Double): Double = Math.round(ml * 200) / 2.0

    /** Pela diluição: quanto tem no frasco ÷ ml de diluente. */
    fun concentration(amount: Double, ml: Double): Double? = if (amount > 0 && ml > 0) Math.round(amount / ml * 1000) / 1000.0 else null

    private fun and(list: List<String>) = if (list.size < 2) list.firstOrNull().orEmpty() else "${list.dropLast(1).joinToString(", ")} e ${list.last()}"

    /** "todo dia", "a cada 7 dias", "segunda e quinta", "2 vezes por dia". */
    fun scheduleText(s: DoseSchedule, daily: Int = 1): String {
        val base = when (s) {
            is DoseSchedule.Every -> if (s.days == 1) EVERY_DAY else "a cada ${s.days} dias"
            is DoseSchedule.On -> Weekday.entries.filter { it in s.weekdays }.let { days -> if (days.size == 7) EVERY_DAY else and(days.map { it.full.lowercase(Locale.ROOT) }).ifEmpty { "sem dia" } }
        }
        return if (daily <= 1) base else if (base == EVERY_DAY) "$daily vezes por dia" else "$base, $daily vezes no dia"
    }

    /** Com os horários informados: "todo dia às 08:00 e 20:00". */
    fun scheduleText(i: ProtocolItem): String = scheduleText(i.schedule, i.daily) + (0 until i.daily).mapNotNull { i.clock(it)?.text }.let { if (it.isEmpty()) "" else " às ${and(it)}" }

    // ---------- agenda ----------

    /** Último dia, encerrado ou previsto; nulo é contínuo. */
    fun end(p: Protocol): String? = p.endedOn ?: p.weeks?.let { Dates.addDays(p.startDate, it * 7 - 1) }
    fun isActive(p: Protocol, today: String): Boolean = p.startDate <= today && end(p).let { it == null || it >= today }
    fun isFuture(p: Protocol, today: String): Boolean = p.startDate > today && p.endedOn == null

    fun isDue(p: Protocol, item: ProtocolItem, date: String): Boolean {
        val from = Dates.addDays(p.startDate, ((item.fromWeek ?: 1) - 1) * 7)
        val to = listOfNotNull(item.toWeek?.let { Dates.addDays(p.startDate, it * 7 - 1) }, end(p)).minOrNull()
        if (date < from || to != null && date > to) return false
        return when (val s = item.schedule) {
            is DoseSchedule.Every -> Dates.between(from, date) % s.days.coerceAtLeast(1) == 0
            is DoseSchedule.On -> Weekday.entries[Dates.weekday(date)] in s.weekdays
        }
    }

    /** Na unidade da dose. */
    fun weekly(i: ProtocolItem): Double = when (val s = i.schedule) {
        is DoseSchedule.Every -> 7.0 / s.days.coerceAtLeast(1)
        is DoseSchedule.On -> s.weekdays.size.toDouble()
    }.let { roundKg(i.dose * it * i.daily) }

    fun status(p: Protocol, today: String): ProtocolStatus {
        val end = end(p)
        val future = p.startDate > today
        val ended = end != null && end < today
        return ProtocolStatus(if (future) 0 else Math.floorDiv(Dates.between(p.startDate, if (ended) end!! else today), 7) + 1, p.weeks, ended, future, end, if (end != null && !ended) Dates.between(today, end) else null)
    }

    /** Da mais nova à mais antiga. */
    fun doses(data: ProtocolData): List<Dose> = data.doses.values.sortedWith(compareByDescending<Dose> { it.date }.thenByDescending { it.at })

    /** As registradas de protocolos, por item, dia e vez: procurar uma a uma em meses de doses travaria a tela. */
    internal class Taken(doses: Map<String, Dose>) {
        private val first = HashMap<List<Any?>, Dose>().also { out -> for (d in doses.values) if (d.protocolId != null) out.getOrPut(listOf(d.protocolId, d.itemId, d.date, d.slot)) { d } }
        fun at(p: Protocol, item: ProtocolItem, date: String, slot: Int): Dose? = first[listOf(p.id, item.id, date, slot)]
    }

    private fun due(protocols: Collection<Protocol>, taken: Taken, date: String): List<DueDose> = protocols.sortedBy { it.startDate }.flatMap { p ->
        p.items.filter { isDue(p, it, date) }.flatMap { item -> List(item.daily) { DueDose(p, item, date, it, item.daily, taken.at(p, item, date, it)) } }
    }

    fun due(data: ProtocolData, date: String): List<DueDose> = due(data.protocols.values, Taken(data.doses), date)

    internal fun due(p: Protocol, doses: Map<String, Dose>, dates: Sequence<String>): Sequence<DueDose> = Taken(doses).let { taken -> dates.flatMap { due(listOf(p), taken, it) } }
    internal fun dates(from: String, to: String): Sequence<String> = generateSequence(from) { Dates.addDays(it, 1) }.takeWhile { it <= to }

    /** Os próximos dias com dose, sem hoje. */
    fun upcoming(data: ProtocolData, today: String, days: Int = 7): Map<String, List<DueDose>> = (1..days).map { Dates.addDays(today, it) }.associateWith { due(data, it) }.filterValues { it.isNotEmpty() }

    /** As dos últimos dias, sem hoje, que ficaram sem registro. */
    fun missed(data: ProtocolData, today: String, days: Int = 3): List<DueDose> = (days downTo 1).flatMap { due(data, Dates.addDays(today, -it)) }.filter { it.taken == null }

    /** Até hoje. */
    fun adherence(data: ProtocolData, p: Protocol, today: String): Adherence = due(p, data.doses, dates(p.startDate, listOfNotNull(end(p), today).min())).toList().let { all -> Adherence(all.size, all.count { it.taken != null }) }

    /** Sugestão para alternar o local: o seguinte ao último usado nesta via. */
    fun nextSite(data: ProtocolData, route: Route): Site? {
        if (!route.injection) return null
        val options = Site.entries.filter { route in it.routes && it != Site.OTHER }
        val last = lastSite(data, route)?.site ?: return options.first()
        return options[(options.indexOf(last) + 1) % options.size]
    }

    fun lastSite(data: ProtocolData, route: Route): Dose? = doses(data).find { it.site != null && it.route == route }

    private const val EVERY_DAY = "todo dia"
}
