package com.treinopersonalizado.core.exchange

import java.util.TimeZone

/**
 * KT15.5: responde a um pedido de exchange-compare.ts, para comparar com a página. Os arquivos vêm como texto,
 * porque ler o texto também está em prova.
 */
class ExchangeScript(private val zone: TimeZone) {
    fun run(ask: Tree): Any? = when (val what = ask["do"]) {
        "plano sai" -> PlanFile.export(tree(Json.parse(ask.str("plan")))!!, ask["loads"] == true, ask["notes"] == true)
        "plano entra" -> when (val r = PlanFile.read(ask.str("text"), ask.str("today"), counter())) {
            is PlanRead.Refused -> mapOf("error" to r.reason)
            is PlanRead.Ready -> mapOf("plan" to Trees.of(r.plan), "notes" to r.notes, "stacks" to r.stacks.map { mapOf("id" to it.exerciseId, "name" to it.name, "stack" to it.stack) })
        }
        "plano da ia" -> AiPlans.parse(ask.str("text"))?.let { ai ->
            val cardio = names(ask["cardio"])
            val id = counter()
            val made = AiPlans.plan(ai, "p", ask.str("name"), ask.str("today"), { it in cardio }) { id("ex") }
            mapOf("warnings" to ai.warnings, "reasons" to ai.days.flatMap { d -> d.exercises.map { it.reason.orEmpty() } }, "plan" to Trees.of(made.plan), "notes" to made.notes, "exercises" to made.exercises, "days" to made.days)
        }
        "outro app" -> AppImport(KnownNames(table(ask["english"]), table(ask["library"]), names(ask["cardio"])), zone).read(ask.str("text"), ask["unit"] == "lb")?.let { p ->
            mapOf("app" to p.app, "workouts" to p.workouts.map(Trees::of), "names" to p.names.map { mapOf("source" to it.source, "name" to it.name, "matched" to it.matched, "count" to it.count) }, "skipped" to p.skipped)
        }
        "planilha" -> Csv.history((Json.parse(ask.str("workouts")) as List<*>).map { Trees.workout(tree(it)!!) }, zone)
        "backup" -> read(ask)
        "juntar" -> {
            val (here, there) = tree(Json.parse(ask.str("local")))!! to tree(Json.parse(ask.str("file")))!!
            val p = Sync.preview(here, there)
            fun count(c: RecordCount) = mapOf("workouts" to c.workouts, "plans" to c.plans, "others" to c.others)
            mapOf(
                "data" to Sync.merge(here, there),
                "preview" to mapOf("file" to mapOf("workouts" to p.workouts, "plans" to p.plans, "from" to p.from, "to" to p.to), "adds" to count(p.adds), "updates" to p.updates, "loses" to count(p.loses)),
            )
        }
        else -> ToolsScript(zone).run(ask) ?: error("pedido \"$what\"")
    }

    private fun read(ask: Tree): Tree = when (val r = BackupFile(zone).read(ask.str("text"), (ask["now"] as Number).toLong(), ask["password"] as String?)) {
        is BackupRead.Ready -> mapOf("kind" to "ok", "data" to r.data, "exportedAt" to r.exportedAt, "appVersion" to r.appVersion) + treeOf("report" to r.report?.let(::report))
        BackupRead.NeedsPassword -> mapOf("kind" to "needs-password")
        is BackupRead.Refused -> mapOf("kind" to "invalid", "reason" to r.reason)
    }

    private fun report(r: LegacyReport): Tree = mapOf(
        "plans" to r.plans, "workouts" to r.workouts, "entries" to r.entries, "aggregatedEntries" to r.aggregated, "weighIns" to r.weighIns, "checkins" to r.checkins, "skippedEntries" to r.skipped,
        "rejectedKeys" to r.rejected.map { (key, why) -> mapOf("key" to key, "reason" to why) },
    )

    private fun names(v: Any?) = (v as List<*>).map { it as String }.toSet()
    private fun table(v: Any?) = tree(v)!!.mapValues { it.value as String }
    private fun counter(): (String) -> String { var n = 0; return { "$it-${++n}" } }
}
