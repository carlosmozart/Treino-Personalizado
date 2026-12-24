package com.treinopersonalizado.core.training

import com.treinopersonalizado.core.records.ExerciseName

/** `weight`: a maior carga numa série de pelo menos `reps` repetições. `estimate`: o que o melhor 1RM diz ser possível. */
data class RepRecord(val reps: Int, val weight: Double?, val date: String?, val estimate: Double?)

/** 1RM ÷ peso do corpo onde começam Novato, Intermediário, Avançado e Elite. */
enum class Lift(val wire: String, val label: String, internal val male: List<Double>, internal val female: List<Double>) {
    BENCH("supino", "Supino reto", listOf(0.75, 1.0, 1.5, 2.0), listOf(0.5, 0.75, 1.0, 1.4)),
    SQUAT("agachamento", "Agachamento", listOf(1.0, 1.5, 2.0, 2.5), listOf(0.75, 1.0, 1.5, 2.0)),
    DEADLIFT("terra", "Levantamento terra", listOf(1.25, 1.75, 2.5, 3.0), listOf(1.0, 1.25, 1.75, 2.5)),
    PRESS("desenvolvimento", "Desenvolvimento", listOf(0.5, 0.75, 1.0, 1.4), listOf(0.35, 0.5, 0.75, 1.0)),
    ROW("remada", "Remada curvada", listOf(0.65, 0.9, 1.2, 1.5), listOf(0.45, 0.65, 0.9, 1.1)),
}

enum class StrengthLevel(val label: String) { BEGINNER("Iniciante"), NOVICE("Novato"), INTERMEDIATE("Intermediário"), ADVANCED("Avançado"), ELITE("Elite") }

/** `nextKg`: o 1RM em que começa o próximo nível. */
data class LevelView(val level: StrengthLevel, val ratio: Double, val nextKg: Double?)
data class LiftPair(val a: Lift, val b: Lift, val aKg: Double, val bKg: Double, val weaker: Lift?, val gap: Int, val text: String)

/** Como foi a última vez, contra a anterior do mesmo tipo, e a melhor de todas. */
data class Outlook(val lastDate: String, val last: TrainingSet, val mode: Mode, val before: Comparison?, val recordLabel: String, val recordDate: String, val record: TrainingSet)

object Strength {
    private const val BALANCE_DAYS = 120
    private const val TOLERANCE = 0.15

    fun weightForReps(oneRepMax: Double, reps: Int): Double = if (reps <= 1) oneRepMax else round1(oneRepMax / (1 + reps / 30.0))

    /** De 1 a 12 repetições. No assistido a maior carga seria a maior ajuda: sem recordes. */
    fun repRecords(workouts: List<Workout>, key: String): List<RepRecord> {
        if (ExerciseName.assisted(key)) return emptyList()
        val sessions = Metrics.sessionsOf(workouts, key)
        val sets = sessions.filter { it.entry.mode == Mode.REPS }.flatMap { s -> Metrics.workSets(s.entry).filter { it.weight > 0 && it.reps > 0 }.map { s.workout.date to it } }
        if (sets.isEmpty()) return emptyList()
        val best = sessions.maxOf { Metrics.bestOneRepMax(it.entry)?.value ?: 0.0 }
        return (1..12).map { reps ->
            val top = sets.filter { it.second.reps >= reps }.maxByOrNull { it.second.weight }
            RepRecord(reps, top?.second?.weight, top?.first, if (best > 0) weightForReps(best, reps) else null)
        }
    }

    private val otherLift = Regex("halter|maquina|smith|polia|articulad|inclinad|declinad|unilateral")
    private val bench = Regex("^supino reto\\b")
    private val squat = Regex("^agachamento (livre|\\(barra\\))|^agachamento$")
    private val deadlift = Regex("levantamento terra|^terra\\b")
    private val otherDeadlift = Regex("romeno|stiff|sumo")
    private val press = Regex("^desenvolvimento( militar)?( \\(barra\\)| com barra)?$|^desenvolvimento militar")
    private val row = Regex("^remada curvada")

    /** O levantamento principal, com barra; os outros exercícios não têm nível. */
    fun liftOf(name: String): Lift? {
        val n = ExerciseName.key(name)
        return when {
            otherLift.containsMatchIn(n) -> null
            bench.containsMatchIn(n) -> Lift.BENCH
            squat.containsMatchIn(n) -> Lift.SQUAT
            deadlift.containsMatchIn(n) && !otherDeadlift.containsMatchIn(n) -> Lift.DEADLIFT
            press.containsMatchIn(n) -> Lift.PRESS
            row.containsMatchIn(n) -> Lift.ROW
            else -> null
        }
    }

    /** Nulo sem o sexo: as referências são diferentes, e supor uma daria um nível errado. */
    fun level(lift: Lift, oneRepMax: Double, bodyKg: Double, sex: Sex): LevelView? {
        if (oneRepMax <= 0 || bodyKg <= 0 || sex == Sex.UNKNOWN) return null
        val marks = if (sex == Sex.FEMALE) lift.female else lift.male
        val ratio = oneRepMax / bodyKg
        val i = marks.count { ratio >= it }
        return LevelView(StrengthLevel.entries[i], roundKg(ratio), marks.getOrNull(i)?.let { Math.ceil(it * bodyKg / 2.5) * 2.5 })
    }

    fun bestLifts(workouts: List<Workout>, since: String): Map<Lift, Double> {
        val out = LinkedHashMap<Lift, Double>()
        for (w in workouts) if (w.date >= since) for (e in w.entries) {
            val lift = liftOf(e.name) ?: continue
            val best = Metrics.bestOneRepMax(e)?.value ?: continue
            if (best > (out[lift] ?: 0.0)) out[lift] = best
        }
        return out
    }

    /** `expected`: b ÷ a na proporção comum. */
    private class Pair(val a: Lift, val b: Lift, val expected: Double, val weakA: String, val weakB: String)
    private val pairs = listOf(
        Pair(Lift.BENCH, Lift.ROW, 0.9, "ao peito e ao tríceps", "às costas"),
        Pair(Lift.SQUAT, Lift.DEADLIFT, 1.2, "ao quadríceps", "ao posterior e às costas"),
        Pair(Lift.BENCH, Lift.PRESS, 0.65, "ao peito", "aos ombros"),
    )

    fun balance(workouts: List<Workout>, today: String): List<LiftPair> {
        val best = bestLifts(workouts, Dates.addDays(today, -BALANCE_DAYS))
        return pairs.mapNotNull { p ->
            val a = best[p.a] ?: return@mapNotNull null
            val b = best[p.b] ?: return@mapNotNull null
            val ratio = b / a
            val off = ratio / p.expected - 1
            val (nameA, nameB) = p.a.label.lowercase() to p.b.label.lowercase()
            when {
                off < -TOLERANCE -> {
                    val gap = Math.round((1 - ratio / p.expected) * 100).toInt()
                    LiftPair(p.a, p.b, a, b, p.b, gap, "${p.b.label} uns $gap% abaixo do comum para o seu $nameA (${Math.round(a)} kg): vale dar atenção ${p.weakB}.")
                }
                off > TOLERANCE -> {
                    val gap = Math.round((1 - p.expected / ratio) * 100).toInt()
                    LiftPair(p.a, p.b, a, b, p.a, gap, "${p.a.label} uns $gap% abaixo do comum para o seu $nameB (${Math.round(b)} kg): vale dar atenção ${p.weakA}.")
                }
                else -> LiftPair(p.a, p.b, a, b, null, 0, "Na proporção comum ($nameB perto de ${Math.round(p.expected * 100)}% do $nameA).")
            }
        }
    }

    fun outlook(workouts: List<Workout>, key: String): Outlook? {
        val done = Metrics.sessionsOf(workouts, key).filter { it.entry.mode != Mode.CARDIO }.mapNotNull { s -> Metrics.bestSet(s.entry)?.let { s to it } }
        val (last, set) = done.lastOrNull() ?: return null
        // só o mesmo tipo de série se compara: segundos não batem repetições
        val (from, record) = done.filter { it.first.entry.mode == last.entry.mode }.reduce { m, d -> if (Load.beats(d.second, m.second, d.first.entry.name, d.first.entry.mode)) d else m }
        val label = when {
            last.entry.mode == Mode.TIME -> "Maior tempo"
            Load.isAssisted(last.entry.name) -> "Menor ajuda"
            record.weight > 0 -> "Maior carga"
            else -> "Mais repetições"
        }
        return Outlook(last.workout.date, set, last.entry.mode, Metrics.compareWithLast(workouts, last.workout, last.entry)?.takeIf { it.before != null }, label, from.workout.date, record)
    }
}
