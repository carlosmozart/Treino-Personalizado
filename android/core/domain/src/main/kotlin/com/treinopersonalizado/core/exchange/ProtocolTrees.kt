package com.treinopersonalizado.core.exchange

import com.treinopersonalizado.core.protocol.Category
import com.treinopersonalizado.core.protocol.Dose
import com.treinopersonalizado.core.protocol.DoseSchedule
import com.treinopersonalizado.core.protocol.DoseUnit
import com.treinopersonalizado.core.protocol.ExamValue
import com.treinopersonalizado.core.protocol.HealthEntry
import com.treinopersonalizado.core.protocol.HealthKind
import com.treinopersonalizado.core.protocol.Pressure
import com.treinopersonalizado.core.protocol.Protocol
import com.treinopersonalizado.core.protocol.ProtocolData
import com.treinopersonalizado.core.protocol.ProtocolItem
import com.treinopersonalizado.core.protocol.ProtocolKind
import com.treinopersonalizado.core.protocol.Route
import com.treinopersonalizado.core.protocol.Site
import com.treinopersonalizado.core.protocol.Stock

/** A seção de protocolo como a página a guarda, nos dois sentidos. */
object ProtocolTrees {
    fun data(t: Tree) = ProtocolData(part(t, "protocols", ::protocol), part(t, "doses", ::dose), part(t, "healthLog", ::health))
    private fun <T> part(t: Tree, key: String, read: (Tree) -> T) = tree(t[key]).orEmpty().mapValues { read(tree(it.value)!!) }

    private fun unit(v: Any?) = DoseUnit.entries.first { it.wire == v }
    private fun route(v: Any?) = Route.entries.first { it.wire == v }
    private fun whole(t: Tree, key: String) = t.real(key)?.toInt()

    fun protocol(t: Tree) = Protocol(t.str("id"), t.str("name"), ProtocolKind.entries.first { it.wire == t["kind"] }, t.str("startDate"), t.trees("items").map(::item), whole(t, "weeks"), t["endedOn"] as String?, t["note"] as String?)

    private fun item(t: Tree) = ProtocolItem(
        t.str("id"), t.str("name"), Category.entries.first { it.wire == t["category"] }, route(t["route"]), t.real("dose")!!, unit(t["unit"]),
        tree(t["schedule"])!!.let { s -> s.real("every")?.let { DoseSchedule.Every(it.toInt()) } ?: DoseSchedule.On(s.list("weekdays").map { weekday(it)!! }) },
        whole(t, "fromWeek"), whole(t, "toWeek"), t.real("halfLifeHours"), whole(t, "timesPerDay"), t["times"]?.let { t.list("times").map { it as String } }, t.real("perMl"),
        tree(t["stock"])?.let { Stock(it.real("amount")!!, unit(it["unit"]), it.str("since"), it["openedAt"] as String?) }, t["note"] as String?,
    )

    /** `at`: a hora do registro, para uma dose que ainda não a tem. */
    fun dose(t: Tree, at: String) = Dose(
        t.str("id"), t.str("date"), t["at"] as String? ?: at, t.str("name"), t.real("dose")!!, unit(t["unit"]), route(t["route"]), t["protocolId"] as String?, t["itemId"] as String?,
        Site.entries.find { it.wire == t["site"] }, t["note"] as String?, whole(t, "slot") ?: 0,
    )
    private fun dose(t: Tree) = dose(t, "")

    fun health(t: Tree) = HealthEntry(
        t.str("id"), t.str("date"), HealthKind.entries.first { it.wire == t["kind"] }, t.list("symptoms").map { it as String }, t["text"] as String?,
        tree(t["pressure"])?.let { Pressure(it.real("sys")!!, it.real("dia")!!, it.real("pulse")) }, t.trees("exam").map { ExamValue(it.str("name"), it.real("value")!!, it.str("unit")) },
    )

    fun of(p: Protocol): Tree = treeOf(
        "id" to p.id, "name" to p.name, "kind" to p.kind.wire, "startDate" to p.startDate, "weeks" to p.weeks, "endedOn" to p.endedOn, "note" to p.note,
        "items" to p.items.map { i ->
            treeOf(
                "id" to i.id, "name" to i.name, "category" to i.category.wire, "route" to i.route.wire, "dose" to i.dose, "unit" to i.unit.wire,
                "schedule" to when (val s = i.schedule) { is DoseSchedule.Every -> mapOf("every" to s.days); is DoseSchedule.On -> mapOf("weekdays" to s.weekdays.map { it.wire }) },
                "fromWeek" to i.fromWeek, "toWeek" to i.toWeek, "halfLifeHours" to i.halfLifeHours, "timesPerDay" to i.timesPerDay, "times" to i.times, "perMl" to i.perMl,
                "stock" to i.stock?.let { treeOf("amount" to it.amount, "unit" to it.unit.wire, "since" to it.since, "openedAt" to it.openedAt) }, "note" to i.note,
            )
        },
    )

    fun of(d: Dose): Tree = treeOf(
        "id" to d.id, "date" to d.date, "at" to d.at, "name" to d.name, "dose" to d.dose, "unit" to d.unit.wire, "route" to d.route.wire, "protocolId" to d.protocolId, "itemId" to d.itemId,
        "site" to d.site?.wire, "note" to d.note, "slot" to d.slot.takeIf { it > 0 },
    )

    fun of(e: HealthEntry): Tree = treeOf(
        "id" to e.id, "date" to e.date, "kind" to e.kind.wire, "text" to e.text, "symptoms" to e.symptoms.ifEmpty { null },
        "pressure" to e.pressure?.let { treeOf("sys" to it.sys, "dia" to it.dia, "pulse" to it.pulse) }, "exam" to e.exam.map { mapOf("name" to it.name, "value" to it.value, "unit" to it.unit) }.ifEmpty { null },
    )
}
