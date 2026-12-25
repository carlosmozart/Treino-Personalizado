package com.treinopersonalizado.core.exchange

import com.treinopersonalizado.core.protocol.Curves
import com.treinopersonalizado.core.protocol.DatedValue
import com.treinopersonalizado.core.protocol.DoseReminders
import com.treinopersonalizado.core.protocol.DueDose
import com.treinopersonalizado.core.protocol.HealthLog
import com.treinopersonalizado.core.protocol.Protocol
import com.treinopersonalizado.core.protocol.ProtocolChange
import com.treinopersonalizado.core.protocol.ProtocolData
import com.treinopersonalizado.core.protocol.ProtocolEdits
import com.treinopersonalizado.core.protocol.ProtocolItem
import com.treinopersonalizado.core.protocol.Protocols
import com.treinopersonalizado.core.protocol.ReminderSettings
import com.treinopersonalizado.core.protocol.Route
import com.treinopersonalizado.core.protocol.Stocks
import com.treinopersonalizado.core.training.Dates
import com.treinopersonalizado.core.training.Moment

/** A seção de protocolo depois de um roteiro de ações, no formato de tools-compare.ts. */
internal class ProtocolScript(private val now: Moment) {
    private val today = now.today

    private fun step(data: ProtocolData, action: List<*>): ProtocolChange? {
        val id by lazy { action[1] as String }
        fun input() = tree(action[1])!!
        return when (val what = action[0]) {
            "salvar" -> ProtocolEdits.save(data, ProtocolTrees.protocol(input()))
            "encerrar" -> ProtocolEdits.end(data, id, today)
            "reabrir" -> ProtocolEdits.reopen(data, id, today)
            "anteriores" -> ProtocolEdits.backfill(data, id, now)
            "apagar" -> ProtocolEdits.delete(data, id)
            "frasco" -> ProtocolEdits.stock(data, id, action[2] as String, (action[3] as Number?)?.toDouble(), action[4] as String, now)
            "dose" -> ProtocolEdits.log(data, ProtocolTrees.dose(input(), Dates.iso(now.ms)), today)
            "corrigir dose" -> ProtocolEdits.update(data, ProtocolTrees.dose(input(), ""), today)
            "apagar dose" -> ProtocolEdits.deleteDose(data, id)
            "diario" -> ProtocolEdits.add(data, ProtocolTrees.health(input()), today)
            "corrigir diario" -> ProtocolEdits.update(data, ProtocolTrees.health(input()), today)
            "apagar diario" -> ProtocolEdits.deleteHealth(data, id)
            "limpar" -> ProtocolEdits.clear(data)
            else -> error("ação \"$what\"")
        }
    }

    private fun short(n: Double) = Math.round(n * 1e6) / 1e6
    private fun due(d: DueDose) = "${d.date} ${d.protocol.id} ${d.item.id} ${d.label} ${d.taken?.id ?: "-"}"

    fun run(source: Tree, actions: List<List<*>>): Tree {
        var data = ProtocolTrees.data(source)
        val steps = actions.map { a -> step(data, a)?.let { c -> data = c.data; mapOf("changed" to c.changed.sorted(), "deleted" to c.deleted.sorted()) } }
        val s = tree(source["settings"])!!
        val settings = ReminderSettings(s["protocolEnabled"] == true && s["doseReminders"] == true, s["doseReminderDetails"] == true, s.real("examEveryWeeks")?.toInt() ?: 0)
        val routes = listOf(Route.IM, Route.SC, Route.ORAL)
        val pressure = HealthLog.lastPressure(data)
        val exam = HealthLog.examSchedule(data, settings.examWeeks, today)
        fun value(v: DatedValue?) = v?.let { mapOf("date" to it.date, "value" to it.value) }
        return mapOf(
            "steps" to steps, "protocols" to data.protocols.mapValues { ProtocolTrees.of(it.value) }, "doses" to data.doses.mapValues { ProtocolTrees.of(it.value) }, "health" to data.health.mapValues { ProtocolTrees.of(it.value) },
            "today" to Protocols.due(data, today).map(::due), "next" to Protocols.upcoming(data, today).map { (d, list) -> listOf(d, list.size) }, "missed" to Protocols.missed(data, today).map(::due),
            "each" to data.protocols.values.map { protocol(data, it) }, "sites" to routes.map { Protocols.nextSite(data, it)?.wire }, "last" to routes.map { Protocols.lastSite(data, it)?.id },
            "pressure" to pressure?.id, "high" to pressure?.pressure?.high, "exams" to HealthLog.markers(data).map { mapOf("name" to it.name, "unit" to it.unit, "last" to value(it.last), "previous" to value(it.previous)) },
            "exam" to mapOf("last" to exam.last, "due" to exam.due, "overdue" to exam.overdue, "daysLeft" to exam.daysLeft), "symptoms" to HealthLog.symptoms(data, today).map { (name, n) -> mapOf("name" to name, "count" to n) },
            "reminders" to DoseReminders.list(data, settings, now).map { mapOf("id" to it.id, "at" to it.at, "title" to it.title, "body" to it.body) }, "summary" to HealthLog.doctorSummary(data, today).split("\n"),
        )
    }

    private fun protocol(data: ProtocolData, p: Protocol): Tree {
        val s = Protocols.status(p, today)
        val a = Protocols.adherence(data, p, today)
        return mapOf(
            "week" to s.week, "totalWeeks" to s.totalWeeks, "ended" to s.ended, "future" to s.future, "end" to s.end, "daysLeft" to s.daysLeft, "active" to Protocols.isActive(p, today), "next" to Protocols.isFuture(p, today),
            "reopen" to ProtocolEdits.canReopen(p, today), "adherence" to mapOf("due" to a.due, "taken" to a.taken), "pending" to ProtocolEdits.pendingBefore(data, p, today),
            "items" to p.items.map { i ->
                mapOf(
                    "line" to HealthLog.line(i), "unit" to Stocks.unit(i).wire, "convert" to Stocks.inMl(i), "stock" to stock(data, p, i), "half" to i.halfLifeHours?.let(Curves::halfLifeText),
                    "plan" to curve(data, p, i, false), "logged" to curve(data, p, i, true),
                )
            },
        )
    }

    private fun stock(data: ProtocolData, p: Protocol, i: ProtocolItem): Tree? {
        val (stock, left) = Stocks.view(data, p, i, today) ?: return null
        if (left == null) return mapOf("stale" to true)
        return mapOf("stale" to false, "used" to short(left.used), "left" to short(left.left), "perDose" to short(left.perDose), "applications" to left.applications, "enough" to left.enough, "low" to left.low) +
            treeOf("lastCovered" to left.lastCovered, "shortOn" to left.shortOn, "text" to "${Stocks.text(left.left, stock.unit)} de ${Stocks.text(stock.amount, stock.unit)}")
    }

    private fun curve(data: ProtocolData, p: Protocol, i: ProtocolItem, logged: Boolean): Tree? = Curves(now.zone).estimate(data, p, i, logged, now)?.let { c ->
        mapOf(
            "now" to c.now, "lastDose" to short(c.lastDose), "doses" to c.doses, "steadyWeeks" to c.steadyWeeks, "max" to short(c.max), "count" to c.points.size,
            "points" to c.points.filterIndexed { n, _ -> n % 60 == 0 }.map { listOf(short(it.t), short(it.value)) }, "weeks" to c.weeks.filterIndexed { n, _ -> n % 4 == 0 }.map { listOf(it.week, it.start, short(it.max), short(it.min)) },
        )
    }
}
