package com.treinopersonalizado.core.exchange

import com.treinopersonalizado.core.records.ExerciseName
import com.treinopersonalizado.core.training.Mode
import com.treinopersonalizado.core.training.Plan
import com.treinopersonalizado.core.training.PlanDay
import com.treinopersonalizado.core.training.PlanEdit
import com.treinopersonalizado.core.training.PlanExercise
import com.treinopersonalizado.core.training.Weekday
import com.treinopersonalizado.core.training.comma
import com.treinopersonalizado.core.training.repRange

enum class ReviewKind(val wire: String) { CHANGE("change"), SWAP("swap"), ADD("add"), REMOVE("remove") }

/** `details`: o que muda, em texto ("Séries: 3 → 4"). `reason`: o porquê, nas palavras da IA. */
data class ReviewChange(val id: String, val day: Weekday, val kind: ReviewKind, val before: PlanExercise?, val after: PlanExercise?, val details: List<String>, val reason: String? = null)

/** `days`: os dias da resposta, de onde sai o nome de um dia vazio que ganha exercícios. */
data class Review(val changes: List<ReviewChange>, val days: Map<Weekday, PlanDay>)

/** A volta da revisão: cada diferença vira uma mudança, e nada muda sem a pessoa aprovar (ai-review.ts). */
object AiReview {
    private val modes = mapOf(Mode.REPS to "repetições", Mode.TIME to "tempo", Mode.CARDIO to "cardio")
    private val PlanExercise.time get() = seconds ?: 30

    internal fun reps(ex: PlanExercise, dash: String): String = repRange(ex.reps, ex.repMin, ex.repMax).let { if (it.min == it.max) "${it.max}" else "${it.min}$dash${it.max}" }

    /** "4 × 8–12 · 40 kg", "3 × 30 s", "20 min". */
    fun target(ex: PlanExercise): String =
        if (ex.mode == Mode.CARDIO) "${comma(ex.minutes)} min" else "${ex.sets} × ${if (ex.mode == Mode.TIME) "${ex.time} s" else reps(ex, "–")}${if (ex.weight != 0.0) " · ${comma(ex.weight)} kg" else ""}"

    private fun diff(a: PlanExercise, b: PlanExercise): List<String> = buildList {
        val same = a.mode == b.mode
        fun change(label: String, from: String, to: String, applies: Boolean = true) { if (applies && from != to) add("$label: $from → $to") }
        change("Tipo", modes.getValue(a.mode), modes.getValue(b.mode))
        change("Séries", "${a.sets}", "${b.sets}", b.mode != Mode.CARDIO)
        change("Repetições", reps(a, "–"), reps(b, "–"), same && b.mode == Mode.REPS)
        change("Segundos", "${a.time}", "${b.time}", same && b.mode == Mode.TIME)
        change("Minutos", comma(a.minutes), comma(b.minutes), same && b.mode == Mode.CARDIO)
        // carga vazia na resposta: manter a atual
        change("Carga", if (a.weight != 0.0) "${comma(a.weight)} kg" else "sem carga", "${comma(b.weight)} kg", b.mode != Mode.CARDIO && b.weight > 0)
    }

    fun changes(plan: Plan, ai: AiPlan, isCardio: (String) -> Boolean, makeId: () -> String): Review {
        val proposed = AiPlans.plan(ai, "revisao", "", "2000-01-01", isCardio, makeId).plan
        val out = mutableListOf<ReviewChange>()
        for (k in Weekday.entries) {
            fun add(kind: ReviewKind, before: PlanExercise?, after: PlanExercise?, details: List<String>, reason: String?) { out += ReviewChange("mudanca-${out.size + 1}", k, kind, before, after, details, reason) }
            // o mesmo dia duas vezes na resposta: os exercícios vêm juntados, na ordem
            val reasons = ai.days.filter { it.day == k }.flatMap { it.exercises }.map { it.reason }
            val left = plan.days[k].orEmpty().toMutableList()
            val new = mutableListOf<Pair<PlanExercise, String?>>()
            proposed.days[k].orEmpty().forEachIndexed { i, after ->
                val at = left.indexOfFirst { ExerciseName.key(it.name) == ExerciseName.key(after.name) }
                if (at < 0) new += after to reasons.getOrNull(i)
                else left.removeAt(at).let { before -> diff(before, after).takeIf { it.isNotEmpty() }?.let { add(ReviewKind.CHANGE, before, after, it, reasons.getOrNull(i)) } }
            }
            // um que sai e um que entra no mesmo dia, na ordem: é uma troca
            val pairs = left.zip(new)
            for ((before, entering) in pairs) add(ReviewKind.SWAP, before, entering.first, listOf("${before.name} → ${entering.first.name}", target(entering.first)), entering.second)
            for ((after, reason) in new.drop(pairs.size)) add(ReviewKind.ADD, null, after, listOf(target(after)), reason)
            for (before in left.drop(pairs.size)) add(ReviewKind.REMOVE, before, null, listOf(target(before)), null)
        }
        return Review(out, Weekday.entries.filter(proposed::has).associateWith(proposed::day))
    }

    /** O plano com as mudanças aprovadas, e quantas não couberam no dia. Alterar mexe só no que mudou: descanso, dica e reservas ficam. */
    fun apply(plan: Plan, review: Review, approved: Set<String>): Pair<Plan, Int> {
        val chosen = review.changes.filter { it.id in approved }
        var skipped = 0
        var next = plan
        for (c in chosen) {
            val day = next.day(c.day)
            val at = day.exercises.indexOfFirst { it.id == c.before?.id }
            if (at < 0) continue
            val list = day.exercises.toMutableList()
            if (c.after == null) list.removeAt(at) else list[at] = if (c.kind == ReviewKind.SWAP) c.after else changed(list[at], c.after)
            next = next.with(c.day, day.copy(exercises = list))
        }
        for (c in chosen) {
            if (c.kind != ReviewKind.ADD) continue
            val day = next.day(c.day)
            if (day.exercises.size >= PlanEdit.MAX_PER_DAY) { skipped++; continue }
            // dia de descanso que ganha o primeiro exercício: nome e foco vêm da resposta
            val named = if (day.exercises.isEmpty()) review.days[c.day]?.let { day.copy(name = it.name, focus = it.focus) } ?: day else day
            next = next.with(c.day, named.copy(exercises = day.exercises + c.after!!))
        }
        return next to skipped
    }

    private fun changed(now: PlanExercise, to: PlanExercise) = now.copy(
        mode = to.mode, sets = to.sets, reps = to.reps, minutes = if (to.mode == Mode.CARDIO) to.minutes else now.minutes, weight = if (to.weight > 0) to.weight else now.weight,
        seconds = if (to.mode == Mode.TIME) to.time else null, repMin = to.repMin, repMax = to.repMax,
    )
}
