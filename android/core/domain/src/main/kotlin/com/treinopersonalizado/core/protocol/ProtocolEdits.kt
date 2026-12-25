package com.treinopersonalizado.core.protocol

import com.treinopersonalizado.core.training.Dates
import com.treinopersonalizado.core.training.Moment

/** `changed` e `deleted`: as chaves de sincronização que recebem carimbo. */
data class ProtocolChange(val data: ProtocolData, val changed: List<String> = emptyList(), val deleted: List<String> = emptyList())

/** As ações da seção. Com algum campo fora do lugar nada muda, e a resposta é nula. */
object ProtocolEdits {
    private const val MAX_NAME = 60
    private const val MAX_NOTE = 300
    private const val MAX_UNIT = 12
    private const val MAX_ITEMS = 12
    private const val MAX_DOSE = 100_000.0
    private const val MAX_WEEKS = 520
    /** "Marcar as anteriores" volta até 2 anos. */
    private const val BACKFILL_DAYS = 730
    private val dateShape = Regex("[0-9]{4}-[0-9]{2}-[0-9]{2}")
    private val clockShape = Regex("(?:[01][0-9]|2[0-3]):[0-5][0-9]")

    private fun clean(text: String?, max: Int) = text?.trim()?.take(max)?.ifEmpty { null }
    private fun isDose(n: Double) = n > 0 && n <= MAX_DOSE
    private fun <T> Map<String, T>.put(id: String, value: T) = this + (id to value)

    // ---------- protocolo ----------

    private fun valid(i: ProtocolItem): Boolean = clean(i.name, MAX_NAME) != null && isDose(i.dose) &&
        when (val s = i.schedule) { is DoseSchedule.Every -> s.days in 1..90; is DoseSchedule.On -> s.weekdays.isNotEmpty() } &&
        (i.fromWeek ?: 1) >= 1 && (i.toWeek ?: Int.MAX_VALUE) >= (i.fromWeek ?: 1) && (i.halfLifeHours ?: 1.0) in Curves.MIN_HALF_LIFE..Curves.MAX_HALF_LIFE && (i.timesPerDay ?: 1) in 1..Protocols.MAX_DAILY &&
        (i.perMl == null || isDose(i.perMl) && i.unit.byMl) && i.times.orEmpty().let { t -> t.size <= Protocols.MAX_DAILY && t.all { it.isEmpty() || clockShape.matches(it) } } &&
        (i.stock == null || isDose(i.stock.amount) && dateShape.matches(i.stock.since))

    fun save(data: ProtocolData, p: Protocol): ProtocolChange? {
        val name = clean(p.name, MAX_NAME) ?: return null
        if (p.items.size !in 1..MAX_ITEMS || !p.items.all(::valid) || !dateShape.matches(p.startDate) || (p.weeks ?: 1) !in 1..MAX_WEEKS) return null
        // um horário por dose do dia; sem nenhum, o campo some
        val items = p.items.map { i -> i.copy(name = clean(i.name, MAX_NAME)!!, note = clean(i.note, MAX_NOTE), times = i.times?.take(i.daily)?.takeIf { t -> t.any { it.isNotEmpty() } }) }
        return ProtocolChange(data.copy(protocols = data.protocols.put(p.id, p.copy(name = name, items = items, note = clean(p.note, MAX_NOTE)))), listOf("protocol:${p.id}"))
    }

    /** Encerra hoje; as doses registradas ficam. O que ainda não começou se apaga ou muda de data, não se encerra. */
    fun end(data: ProtocolData, id: String, today: String): ProtocolChange? = data.protocols[id]?.takeIf { Protocols.isActive(it, today) }?.let { save(data, it.copy(endedOn = today)) }

    /** Foi encerrado à mão e, sem isso, ainda estaria em andamento. */
    fun canReopen(p: Protocol, today: String): Boolean = p.endedOn != null && Protocols.isActive(p.copy(endedOn = null), today)
    fun reopen(data: ProtocolData, id: String, today: String): ProtocolChange? = data.protocols[id]?.takeIf { canReopen(it, today) }?.let { save(data, it.copy(endedOn = null)) }

    private fun pending(data: ProtocolData, p: Protocol, today: String): Sequence<DueDose> {
        val yesterday = Dates.addDays(today, -1)
        return Protocols.due(p, data.doses, Protocols.dates(maxOf(p.startDate, Dates.addDays(today, -BACKFILL_DAYS)), listOfNotNull(Protocols.end(p), yesterday).min())).filter { it.taken == null }
    }

    /** As previstas antes de hoje que não têm registro. */
    fun pendingBefore(data: ProtocolData, p: Protocol, today: String): Int = pending(data, p, today).count()

    /** Para quem cadastra um protocolo que já faz: marca as anteriores com a dose do plano. Hoje fica para registrar na hora. */
    fun backfill(data: ProtocolData, id: String, now: Moment): ProtocolChange? {
        val p = data.protocols[id] ?: return null
        val added = pending(data, p, now.today).map { d ->
            // a mesma id em qualquer aparelho: a junção não duplica
            val key = "prev-${p.id}-${d.item.id}-${d.date}${if (d.slot > 0) "-${d.slot + 1}" else ""}"
            Dose(key, d.date, Dates.iso(Dates.at(d.date, 12, now.zone)), d.item.name, d.item.dose, d.item.unit, d.item.route, p.id, d.item.id, note = "marcada ao cadastrar o protocolo", slot = d.slot)
        }.toList()
        return if (added.isEmpty()) null else ProtocolChange(data.copy(doses = data.doses + added.associateBy { it.id }), added.map { "dose:${it.id}" })
    }

    /** As doses registradas continuam no diário, como avulsas. */
    fun delete(data: ProtocolData, id: String): ProtocolChange? = if (id !in data.protocols) null else ProtocolChange(data.copy(protocols = data.protocols - id), deleted = listOf("protocol:$id"))

    /** Informa o frasco em uso, ou o tira com `amount` nulo. */
    fun stock(data: ProtocolData, id: String, itemId: String, amount: Double?, since: String, now: Moment): ProtocolChange? {
        val p = data.protocols[id] ?: return null
        val item = p.items.find { it.id == itemId } ?: return null
        if (amount != null && (!isDose(amount) || !dateShape.matches(since))) return null
        val stock = amount?.let { Stock(Math.round(it * 1000) / 1000.0, Stocks.unit(item), since, if (since == now.today) Dates.iso(now.ms) else null) }
        return save(data, p.copy(items = p.items.map { if (it.id == itemId) it.copy(stock = stock) else it }))
    }

    // ---------- doses ----------

    private fun tidy(d: Dose, today: String): Dose? {
        val name = clean(d.name, MAX_NAME) ?: return null
        if (!isDose(d.dose) || !dateShape.matches(d.date) || d.date > today) return null
        return d.copy(name = name, note = clean(d.note, MAX_NOTE), site = d.site?.takeIf { d.route.injection })
    }

    /** A mesma dose do mesmo dia já está registrada, em outro registro. */
    private fun repeated(data: ProtocolData, d: Dose) = d.protocolId != null && d.itemId != null &&
        data.doses.values.any { it.id != d.id && it.protocolId == d.protocolId && it.itemId == d.itemId && it.date == d.date && it.slot == d.slot }

    fun log(data: ProtocolData, dose: Dose, today: String): ProtocolChange? {
        val d = tidy(dose, today) ?: return null
        return if (d.id in data.doses || repeated(data, d)) null else ProtocolChange(data.copy(doses = data.doses.put(d.id, d)), listOf("dose:${d.id}"))
    }

    /** Corrige uma dose: continua ligada ao mesmo item, com a hora em que foi registrada. O nome só muda na avulsa. */
    fun update(data: ProtocolData, dose: Dose, today: String): ProtocolChange? {
        val old = data.doses[dose.id] ?: return null
        val d = tidy(dose.copy(at = old.at, name = if (old.protocolId != null) old.name else dose.name, protocolId = old.protocolId, itemId = old.itemId, slot = old.slot), today) ?: return null
        return if (repeated(data, d)) null else ProtocolChange(data.copy(doses = data.doses.put(d.id, d)), listOf("dose:${d.id}"))
    }

    fun deleteDose(data: ProtocolData, id: String): ProtocolChange? = if (id !in data.doses) null else ProtocolChange(data.copy(doses = data.doses - id), deleted = listOf("dose:$id"))

    // ---------- diário ----------

    private fun tidy(e: HealthEntry, today: String): HealthEntry? {
        if (!dateShape.matches(e.date) || e.date > today) return null
        val symptoms = e.symptoms.mapNotNull { clean(it, MAX_NAME) }
        val exam = e.exam.mapNotNull { x -> clean(x.name, MAX_NAME)?.let { ExamValue(it, x.value, clean(x.unit, MAX_UNIT).orEmpty()) } }.filter { it.value >= 0 && it.value.isFinite() }
        fun whole(n: Double) = Math.round(n).toDouble()
        val pressure = e.pressure?.takeIf { it.sys in 50.0..300.0 && it.dia in 30.0..200.0 && it.dia < it.sys }?.let { p -> Pressure(whole(p.sys), whole(p.dia), p.pulse?.takeIf { it in 20.0..250.0 }?.let(::whole)) }
        val base = HealthEntry(e.id, e.date, e.kind, text = clean(e.text, MAX_NOTE))
        return when (e.kind) {
            HealthKind.SYMPTOMS -> base.copy(symptoms = symptoms).takeIf { symptoms.isNotEmpty() || base.text != null }
            HealthKind.PRESSURE -> pressure?.let { base.copy(pressure = it) }
            HealthKind.EXAM -> base.copy(exam = exam).takeIf { exam.isNotEmpty() }
            HealthKind.NOTE -> base.takeIf { base.text != null }
        }
    }

    private fun put(data: ProtocolData, e: HealthEntry?) = e?.let { ProtocolChange(data.copy(health = data.health.put(it.id, it)), listOf("health:${it.id}")) }

    fun add(data: ProtocolData, e: HealthEntry, today: String): ProtocolChange? = if (e.id in data.health) null else put(data, tidy(e, today))

    /** O tipo do registro não muda. */
    fun update(data: ProtocolData, e: HealthEntry, today: String): ProtocolChange? = if (data.health[e.id]?.kind != e.kind) null else put(data, tidy(e, today))
    fun deleteHealth(data: ProtocolData, id: String): ProtocolChange? = if (id !in data.health) null else ProtocolChange(data.copy(health = data.health - id), deleted = listOf("health:$id"))

    /** Apaga tudo o que é da seção. */
    fun clear(data: ProtocolData): ProtocolChange? = if (data == ProtocolData()) null
        else ProtocolChange(ProtocolData(), deleted = data.protocols.keys.map { "protocol:$it" } + data.doses.keys.map { "dose:$it" } + data.health.keys.map { "health:$it" })
}
