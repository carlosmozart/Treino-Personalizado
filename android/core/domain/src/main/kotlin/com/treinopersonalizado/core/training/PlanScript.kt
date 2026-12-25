package com.treinopersonalizado.core.training

import java.util.TimeZone

data class PlanAsk(val now: Long, val plan: String?, val actions: List<Action>)

/** Montar e editar planos como um roteiro de ações, no formato de plan-compare.ts, só para comparar com a página. */
class PlanScript(private val full: TrainingData, private val zone: TimeZone, isCardio: (String) -> Boolean) {
    private val edit = PlanEdit(isCardio)

    fun run(ask: PlanAsk): Map<String, List<String>> {
        var today = Dates.keyAt(ask.now, zone)
        var data = full
        var open = ask.plan.orEmpty()
        var made = 0
        val makeId = { "n${++made}" }
        val steps = mutableListOf<String>()
        ask.actions.forEachIndexed { step, (what, args) ->
            fun text(i: Int) = args[i] as String
            fun n(i: Int) = (args.getOrNull(i) as Number?)?.toInt()
            fun day(wire: Any?) = Weekday.entries.first { it.wire == wire }
            fun workout() = full.workouts.first { it.id == args[0] }
            fun plan(id: String?) = data.plans.firstOrNull { it.id == id }
            val details = mutableListOf<String>()
            fun change(edit: (Plan) -> Plan) = Plans.edit(data, open, today, edit)
            fun create(plan: Plan, activate: Boolean = true) = Plans.add(data, plan, activate).also { open = it.plans.last().id }
            val next = when (what) {
                "em" -> { today = Dates.keyAt(Dates.instant(text(0), zone)!!, zone); return@forEachIndexed }
                "abrir" -> { open = text(0); return@forEachIndexed }
                "do zero" -> create(Plans.scratch("novo", today, text(0), (args[1] as List<*>).map(::day), args[2] as Boolean))
                "copiar" -> plan(open)?.let { create(Plans.duplicate(it, "copia", today, makeId), false) } ?: data
                "apagar" -> Plans.delete(data, text(0))
                "de treino" -> create(edit.planOf(workout(), "treino", today, makeId))
                "juntar" -> change { p ->
                    val (plan, report) = Plans.merge(p, plan(text(0)) ?: return@change p)
                    report.mapTo(details) { "${it.day.wire}${if (it.filled) " cheio" else ""} +${it.added} -${it.skipped}" }
                    plan
                }
                "dia" -> change { p -> edit.day(p, day(args[0])) { patch(it, args[1] as Map<*, *>) } }
                "limpar" -> change { edit.clear(it, day(args[0])) }
                "treino no dia" -> change { it.with(day(args[1]), edit.dayOf(workout(), makeId)) }
                "por" -> change { edit.add(it, day(args[0]), edit.create(text(1), makeId(), n(2), n(3))) }
                "duplicar" -> change { edit.duplicate(it, day(args[0]), text(1), makeId()) }
                "tirar" -> change { edit.remove(it, day(args[0]), text(1)) }
                "devolver" -> change { p ->
                    full.plans.firstOrNull { it.id == ask.plan }?.days?.get(day(args[2]))?.firstOrNull { it.id == args[3] }?.let { edit.insert(p, day(args[0]), n(1)!!, it) } ?: p
                }
                "mover" -> change { edit.move(it, day(args[0]), text(1), n(2)!!) }
                "mudar" -> change { p -> edit.update(p, day(args[0]), text(1)) { patch(it, args[2] as Map<*, *>) } }
                "descanso" -> change { edit.rest(it, day(args[0]), text(1), n(2)) }
                "trocar" -> change { edit.swap(it, day(args[0]), text(1), text(2), data.workouts) }
                "reserva" -> change { edit.addAlternative(it, day(args[0]), text(1), text(2)) }
                "tirar reserva" -> change { edit.removeAlternative(it, day(args[0]), text(1), n(2)!!) }
                "superset" -> change { edit.toggleSuperset(it, day(args[0]), n(1)!!, "junto$step") }
                "ligar rotação" -> change(Rotations::enable)
                "desligar rotação" -> change(Rotations::disable)
                "sem repetidos" -> change(Rotations::withoutRepeats)
                "conferir" -> data.also { PlanDiff.of(plan(open), workout()).mapTo(details) { c -> c.text }; PlanDiff.added(plan(open), workout()).mapTo(details) { e -> "novo ${e.name}" } }
                "novos" -> change { p -> PlanDiff.addAll(p, workout(), PlanDiff.added(p, workout()).map { it.key }, edit, makeId) }
                "levar" -> workout().let { w ->
                    val kinds = args.getOrNull(1) as List<*>?
                    if (w.day == null) data else change { p -> PlanDiff.apply(p, w.day, PlanDiff.of(p, w).filter { kinds == null || kind(it) in kinds }, data.workouts, edit) }
                }
                else -> error("ação \"$what\"")
            }
            steps += (listOf("$what: ${if (next !== data) "feito" else "nada"}") + details).joinToString("; ")
            data = next
        }
        return mapOf("passos" to steps, "planos" to data.plans.sortedBy { it.id }.flatMap { describe(it, it.id == data.activePlanId) })
    }

    private fun kind(c: PlanChange) = when (c) {
        is PlanChange.Swap -> "swap"
        is PlanChange.Sets -> "sets"
        is PlanChange.Reps -> "reps"
        is PlanChange.Seconds -> "seconds"
        is PlanChange.Weight -> "weight"
        is PlanChange.Dropped -> "dropped"
    }

    // ---------- campos vindos da página: nulo apaga ----------

    private fun patch(d: PlanDay, p: Map<*, *>): PlanDay = p.entries.fold(d) { out, (key, v) ->
        when (key) {
            "name" -> out.copy(name = v as String)
            "focus" -> out.copy(focus = v as String)
            "optional" -> out.copy(optional = v as Boolean)
            "note" -> out.copy(note = v as String?)
            "second" -> out.copy(second = Weekday.entries.firstOrNull { it.wire == v })
            else -> error("campo \"$key\"")
        }
    }

    private fun patch(ex: PlanExercise, p: Map<*, *>): PlanExercise = p.entries.fold(ex) { out, (key, v) ->
        val whole = (v as? Number)?.toInt()
        val real = (v as? Number)?.toDouble()
        val inner = v as? Map<*, *>
        when (key) {
            "sets" -> out.copy(sets = whole!!)
            "reps" -> out.copy(reps = whole!!)
            "repMin" -> out.copy(repMin = whole)
            "repMax" -> out.copy(repMax = whole)
            "weight" -> out.copy(weight = real!!)
            "seconds" -> out.copy(seconds = whole)
            "minutes" -> out.copy(minutes = real!!)
            "km" -> out.copy(km = real!!)
            "increment" -> out.copy(increment = real)
            "perSide" -> out.copy(perSide = v == true)
            "sideRestSeconds" -> out.copy(sideRestSeconds = whole)
            "restSeconds" -> out.copy(restSeconds = whole)
            "supersetRest" -> out.copy(supersetRest = whole)
            "optional" -> out.copy(optional = v == true)
            "lockWeight" -> out.copy(lockWeight = v == true)
            "tip" -> out.copy(tip = v as String?)
            "warmupSets" -> out.copy(warmupSets = whole ?: 0)
            "repHold" -> out.copy(repHold = whole)
            "stack" -> out.copy(stack = (v as List<*>?)?.map { (it as Number).toDouble() })
            "wendler" -> out.copy(follows531 = v == true)
            "tm" -> out.copy(trainingMax = real)
            "tmSince" -> out.copy(trainingMaxSince = v as String?)
            "backoff" -> out.copy(backoff = inner?.let { b -> Backoff((b["percent"] as Number).toDouble(), (b["reps"] as Number?)?.toInt()) })
            "finisher" -> out.copy(finisher = inner?.let { f -> Finisher(Technique.entries.first { it.wire == f["technique"] }, (f["sets"] as Number).toInt()) })
            "toFailure" -> out.copy(toFailure = when (v) {
                null -> null
                true -> FailurePlan.Last
                "all" -> FailurePlan.All
                else -> FailurePlan.Chosen((v as List<*>).map { (it as Number).toInt() })
            })
            else -> error("campo \"$key\"")
        }
    }

    // ---------- textos ----------

    private fun number(n: Double) = if (n % 1.0 == 0.0) n.toLong().toString() else n.toString()
    private fun line(vararg parts: String?) = parts.filterNot { it.isNullOrEmpty() }.joinToString(" | ")
    private fun Int?.some() = this?.takeIf { it != 0 }
    private fun Double?.some() = this?.takeIf { it != 0.0 }

    private fun describe(e: PlanExercise) = line(
        "${e.id} ${e.name}", e.mode.wire, "${e.sets}x${e.reps}", if (e.repMin.some() != null || e.repMax.some() != null) "faixa ${e.repMin.some() ?: "-"} a ${e.repMax.some() ?: "-"}" else null,
        "${number(e.weight)} kg", e.seconds.some()?.let { "$it s" }, if (e.minutes != 0.0 || e.km != 0.0) "${number(e.minutes)} min ${number(e.km)} km" else null,
        e.restSeconds?.let { "descanso $it" }, e.increment.some()?.let { "sobe ${number(it)}" }, "por lado".takeIf { e.perSide }, e.sideRestSeconds.some()?.let { "entre lados $it" },
        e.superset?.ifEmpty { null }?.let { "superset $it" }, e.supersetRest.some()?.let { "pausa $it" }, "opcional".takeIf { e.optional }, "travada".takeIf { e.lockWeight }, e.finisher?.let { "${it.technique.wire} ${it.sets}" },
        when (val f = e.toFailure) {
            null -> null
            FailurePlan.Last -> "falha última"
            FailurePlan.All -> "falha todas"
            is FailurePlan.Chosen -> "falha ${f.positions.joinToString("+")}"
        },
        e.backoff?.let { "backoff ${number(it.percent)} ${it.reps.some() ?: "-"}" }, e.repHold.some()?.let { "segurar $it" }, e.warmupSets.some()?.let { "aquecer $it" },
        e.stack?.takeIf { it.isNotEmpty() }?.let { "pilha ${it.joinToString("+", transform = ::number)}" }, if (Cycle.follows(e)) "5/3/1 ${e.trainingMax.some()?.let(::number) ?: "-"} ${e.trainingMaxSince ?: "-"}" else null,
        e.tip?.ifEmpty { null }?.let { "dica $it" }, e.alternatives.takeIf { it.isNotEmpty() }?.let { "reservas ${it.joinToString(", ") { a -> "${a.name} (${a.mode.wire})" }}" },
    )

    private fun describe(p: Plan, active: Boolean): List<String> = listOf(line(
        "${p.id} ${p.name}", "ativo".takeIf { active }, p.description, p.trainingTime, "criado ${p.createdAt} mudado ${p.updatedAt}", "linear".takeIf { p.linear },
        p.rotation?.let { r -> "volta ${r.order.joinToString("+") { it?.wire ?: "rest" }.ifEmpty { "-" }} meta ${r.perWeek} desde ${r.restartAt ?: "-"} lugar ${r.startIndex ?: 0}" },
    )) + Weekday.entries.flatMap { k ->
        val d = p.day(k)
        val head = line(d.name, d.focus, "opcional".takeIf { d.optional }, d.note?.let { "nota $it" }, d.second?.let { "depois ${it.wire}" })
        if (head.isEmpty() && d.exercises.isEmpty()) emptyList() else listOf("${k.wire} ${head.ifEmpty { "-" }}") + d.exercises.map(::describe)
    }
}
