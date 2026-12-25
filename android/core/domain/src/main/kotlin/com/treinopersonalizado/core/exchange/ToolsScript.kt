package com.treinopersonalizado.core.exchange

import com.treinopersonalizado.core.records.ExerciseName
import com.treinopersonalizado.core.training.ActivityLevel
import com.treinopersonalizado.core.training.BurnFormula
import com.treinopersonalizado.core.training.Dates
import com.treinopersonalizado.core.training.EntryText
import com.treinopersonalizado.core.training.Heart
import com.treinopersonalizado.core.training.Metrics
import com.treinopersonalizado.core.training.Moment
import com.treinopersonalizado.core.training.Plan
import com.treinopersonalizado.core.training.Profile
import com.treinopersonalizado.core.training.QueryData
import com.treinopersonalizado.core.training.Sex
import com.treinopersonalizado.core.training.TrainingData
import com.treinopersonalizado.core.training.TrainingSettings
import com.treinopersonalizado.core.training.VolumeOptions
import com.treinopersonalizado.core.training.WeekStart
import com.treinopersonalizado.core.training.WeighIn
import com.treinopersonalizado.core.training.Workout
import com.treinopersonalizado.core.watch.KnownActivity
import com.treinopersonalizado.core.watch.Sleep
import com.treinopersonalizado.core.watch.SleepSession
import com.treinopersonalizado.core.watch.SleepStage
import com.treinopersonalizado.core.watch.Span
import com.treinopersonalizado.core.watch.Watch
import com.treinopersonalizado.core.watch.WatchSession
import java.util.TimeZone

/** KT15.5: as respostas aos pedidos de tools-compare.ts, só para comparar com a página. */
internal class ToolsScript(private val zone: TimeZone) {
    /** Nulo se o pedido não é daqui. */
    fun run(ask: Tree): Any? = when (ask["do"]) {
        "pedido ia" -> {
            val data = tree(Json.parse(ask.str("data")))!!
            val o = tree(ask["options"])!!
            val profile = profile(tree(data["profile"])!!)
            val query = query(data)
            val request = AiRequest(goal(o["goal"]), o.int("days"), o.int("minutes"), o.str("notes"), o["includeHealth"] == true, o["includeCurrent"] == true)
            mapOf(
                "goal" to AiTexts.suggestedGoal(profile).wire, "days" to AiTexts.trainingDays(query.training.plans.find { it.id == query.training.activePlanId }),
                "text" to AiTexts.newPlan(query, profile, request, Dates.keyAt(ask.long("now"), zone)).split("\n"),
            )
        }
        "pedido converter" -> AiTexts.convert(ask.str("text")).split("\n")
        "pedido revisao" -> query(tree(Json.parse(ask.str("data")))!!).let { data ->
            AiTexts.review(data, data.training.plans.first { it.id == ask["plan"] }, goal(ask["goal"]), ask.str("notes"), Dates.keyAt(ask.long("now"), zone)).split("\n")
        }
        "revisao" -> review(ask)
        "buscar" -> pool(ask["pool"]).let { pool -> ask.list("queries").map { NameSearch.find(it as String, pool) } }
        "digitado" -> typed(ask)
        "relogio" -> watch(ask)
        "sono" -> sleep(ask)
        "protocolo" -> ProtocolScript(Moment(ask.long("now"), zone)).run(tree(Json.parse(ask.str("data")))!!, ask.list("actions").map { it as List<*> })
        else -> null
    }

    private fun review(ask: Tree): Tree {
        val plan = Trees.plan(tree(Json.parse(ask.str("plan")))!!)
        val block = AiTexts.block(plan)
        val ai = AiPlans.parse(ask.str("text")) ?: return mapOf("block" to block, "changes" to null)
        val cardio = ask.list("cardio").toSet()
        val skip = ask.int("skip")
        var n = 0
        val review = AiReview.changes(plan, ai, { it in cardio }) { "novo-${++n}" }
        val (next, skipped) = AiReview.apply(plan, review, review.changes.filterIndexed { i, _ -> skip == 0 || (i + 1) % skip != 0 }.map { it.id }.toSet())
        return mapOf(
            "block" to block, "changes" to review.changes.map { c -> mapOf("id" to c.id, "day" to c.day.wire, "kind" to c.kind.wire, "before" to c.before?.id, "after" to c.after?.id, "details" to c.details, "reason" to c.reason) },
            "days" to review.days.entries.associate { (k, d) -> k.wire to mapOf("name" to d.name, "focus" to d.focus) }, "plan" to Trees.of(next), "skipped" to skipped,
        )
    }

    private fun typed(ask: Tree): Tree {
        val cardio = ask.list("cardio").toSet()
        val reader = TypedWorkouts(pool(ask["pool"]), zone) { it in cardio }
        val lines = reader.read(ask.str("text"))
        val time = ask.str("time").split(":").map { it.toIntOrNull() ?: 0 }
        val made = reader.workout(lines, "digitado", ask.str("date"), time[0], time.getOrElse(1) { 0 }, (ask["minutes"] as Number).toDouble(), ask.str("title"))
        return mapOf(
            "lines" to lines.map { l -> mapOf("text" to l.text, "typed" to l.typed, "matched" to l.matched, "problem" to l.problem, "read" to l.entry?.let(TypedWorkouts::describe), "short" to l.entry?.let(EntryText::of)) },
            "workout" to made?.let(Trees::of),
        )
    }

    // ---------- relógio ----------

    private fun workouts(text: String): List<Workout> = (Json.parse(text) as List<*>).map { Trees.workout(tree(it)!!) }
    private fun span(o: Tree) = Span(o.long("start"), o.long("end"))
    private fun heart(h: Heart?) = h?.let { Trees.of(it) + ("text" to Watch.text(it)) }

    private fun watch(ask: Tree): Tree {
        val workouts = workouts(ask.str("workouts"))
        val now = ask.long("now")
        val sessions = ask.trees("sessions").map { WatchSession(span(it), it.int("type"), it.str("origin"), it["title"] as String?) }
        val samples = ask.list("samples").map { s -> (s as List<*>).map { it as Number }.let { it[0].toLong() to it[1].toDouble() } }
        val bpm = samples.map { it.second }
        val plan = Watch.writePlan(workouts, tree(ask["written"])!!.mapValues { it.value as String }, now, zone)
        return mapOf(
            "targets" to Watch.heartTargets(workouts, sessions, now, zone).map { treeOf("id" to it.id, "start" to it.span.start, "end" to it.span.end, "watchMin" to it.watchMin) },
            "waiting" to Watch.needingHeart(workouts, now, zone).map { it.id }, "hearts" to workouts.map { w -> Watch.span(w, zone)?.let { heart(Watch.heart(samples, it)) } },
            "totals" to heart(Watch.heart(bpm.size, bpm.ifEmpty { null }?.average(), bpm.maxOrNull(), bpm.minOrNull())),
            "activities" to Watch.activities(sessions, ask.trees("activities").map { KnownActivity(it.str("id"), it.str("date"), it.str("kind")) }, ask.list("hidden").map { it as String }.toSet(), now, zone)
                .map { treeOf("id" to it.id, "date" to it.date, "kind" to it.kind, "minutes" to it.minutes, "note" to it.note, "start" to it.start) },
            "plan" to mapOf("write" to plan.write.map { mapOf("id" to it.id, "start" to it.start, "end" to it.end, "title" to it.title, "notes" to it.notes) }, "remove" to plan.remove, "keep" to plan.keep),
            "off" to workouts.map { w -> listOf(true, false).map { Trees.of(Watch.withoutHeart(w, it)) } },
        )
    }

    private fun sleep(ask: Tree): Tree {
        val sessions = ask.trees("sessions").map { s -> SleepSession(span(s), s.list("stages").map { x -> (x as List<*>).map { it as Number }.let { SleepStage(Span(it[0].toLong(), it[1].toLong()), it[2].toInt()) } }) }
        val days = ask.list("days").map { it as String }
        val nights = Sleep(zone).let { sleep -> days.associateWith { sleep.night(sessions, it) } }
        val asleep = nights.mapValues { it.value?.asleep }
        val bands = Sleep.beforeWorkouts(workouts(ask.str("workouts")), asleep, ask.str("today"))
        return mapOf(
            "nights" to days.map { d ->
                nights[d]?.let { n -> mapOf("start" to n.span.start, "end" to n.span.end, "asleepMin" to n.asleep, "deepMin" to n.deep, "remMin" to n.rem, "lightMin" to n.light, "text" to Sleep.text(n.asleep), "score" to Sleep.score(n.asleep)) }
            },
            "trend" to Sleep.trend(asleep.values.toList()).let { mapOf("avg" to it.average, "count" to it.days, "best" to it.best) },
            "workouts" to mapOf("n" to bands.sumOf { it.workouts }, "bands" to bands.map { mapOf("id" to it.band.wire, "label" to it.band.label, "n" to it.workouts, "change" to it.change) }),
        )
    }

    // ---------- os dados ----------

    private fun goal(wire: Any?) = AiGoal.entries.first { it.wire == wire }
    private fun weighIns(p: Tree) = p.trees("weighIns").map { WeighIn(it.str("date"), it.real("weight")!!) }

    private fun profile(p: Tree) = Profile(
        p.str("birthdate"), Sex.entries.first { it.wire == p["sex"] }, ActivityLevel.entries.first { it.wire == p["activityLevel"] }, BurnFormula.entries.first { it.wire == p["tmbFormula"] },
        p.real("heightCm"), p.real("weightKg"), p.real("bodyFatPercent"), tree(p["weightGoal"])?.real("targetWeight") ?: p.real("targetWeightKg"), weighIns(p),
    )

    private fun query(data: Tree): QueryData {
        val s = tree(data["settings"])!!
        val p = tree(data["profile"])!!
        val body = if (s["volumeBodyweight"] != true) null else { date: String -> Metrics.bodyWeightAt(weighIns(p).sortedBy { it.date }, p.real("weightKg"), date) }
        val plans: List<Plan> = tree(data["plans"])!!.values.map { Trees.plan(tree(it)!!) }
        val settings = TrainingSettings(weekStart = WeekStart.entries.find { it.wire == s["weekStart"] } ?: WeekStart.MONDAY)
        return QueryData(TrainingData(data.trees("workouts").map(Trees::workout), plans, settings, data["activePlanId"] as String?), emptyMap(), volume = VolumeOptions(s["volumeWarmup"] == true, body))
    }

    private fun pool(v: Any?) = tree(v)!!.let { p ->
        fun keys(name: String) = p.list(name).map { it as String }.toSet()
        NamePool(p.list("names").map { it as String }, keys("done"), keys("favorites"), tree(p["aliases"])!!.mapValues { (_, a) -> (a as List<*>).map { it as String } }.mapKeys { ExerciseName.key(it.key) })
    }
}

internal fun Tree.str(key: String) = this[key] as String
internal fun Tree.real(key: String) = (this[key] as Number?)?.toDouble()
internal fun Tree.int(key: String) = (this[key] as Number).toInt()
internal fun Tree.long(key: String) = (this[key] as Number).toLong()
internal fun Tree.list(key: String) = (this[key] as List<*>?).orEmpty()
internal fun Tree.trees(key: String) = list(key).map { tree(it)!! }
