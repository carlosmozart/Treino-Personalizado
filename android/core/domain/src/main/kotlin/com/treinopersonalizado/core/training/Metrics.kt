package com.treinopersonalizado.core.training

import com.treinopersonalizado.core.records.ExerciseName

enum class Trend(val wire: String) { UP("up"), SAME("same"), DOWN("down"), FIRST("first") }
enum class RecordKind(val wire: String) { ONE_REP_MAX("e1rm"), WEIGHT("weight"), VOLUME("volume") }

data class Session(val workout: Workout, val entry: Entry)
data class WeighIn(val date: String, val weight: Double)
data class Estimate(val value: Double, val set: TrainingSet)
data class Comparison(val trend: Trend, val before: TrainingSet?)

/** O que entra na soma do volume. `bodyAt`: o peso do corpo naquela data, somado na barra fixa e nas paralelas. */
data class VolumeOptions(val warmup: Boolean = false, val bodyAt: ((String) -> Double?)? = null)

/** Leituras derivadas dos treinos. Nada daqui é gravado: corrigir um treino corrige tudo. */
object Metrics {
    /** Acima disso a estimativa de 1RM não é usada. */
    const val MAX_ESTIMATE_REPS = 12

    /** Séries de trabalho: o aquecimento fica de fora. */
    fun workSets(entry: Entry) = entry.sets.filter { it.kind == SetKind.WORK }

    /** As de trabalho sem drop-set nem rest-pause: valem para recorde, 1RM e progressão. */
    fun straightSets(entry: Entry) = entry.sets.filter { it.kind == SetKind.WORK && it.technique == null }

    /** Os treinos que contam para a progressão: nem deload, nem dia leve. */
    fun normal(workouts: List<Workout>) = workouts.filter { !it.deload && it.light == null }

    /** Sessões de um exercício, em ordem de data, início e id. */
    fun sessionsOf(workouts: List<Workout>, key: String): List<Session> = workouts
        .flatMap { w -> w.entries.filter { it.key == key }.map { Session(w, it) } }
        .sortedWith(compareBy({ it.workout.date }, { it.workout.startedAt ?: "" }, { it.workout.id }))

    /** `a` veio antes de `b`. No mesmo dia, só com a hora dos dois. */
    fun cameBefore(a: Workout, b: Workout): Boolean {
        if (a.id == b.id) return false
        val (x, y) = a.startedAt to b.startedAt
        return a.date < b.date || (a.date == b.date && !x.isNullOrEmpty() && !y.isNullOrEmpty() && x < y)
    }

    fun lastBefore(workouts: List<Workout>, key: String, date: String, mode: Mode? = null): Session? =
        sessionsOf(workouts, key).lastOrNull { it.workout.date < date && (mode == null || it.entry.mode == mode) }

    /** Peso do corpo numa data: a última pesagem até ela, senão a primeira depois, senão o do perfil. */
    fun bodyWeightAt(weighIns: List<WeighIn>, profileKg: Double?, date: String): Double? {
        val sorted = weighIns.sortedBy { it.date }
        return (sorted.lastOrNull { it.date <= date } ?: sorted.firstOrNull())?.weight ?: profileKg
    }

    private val notLifted = Regex("assistid|graviton|maquina|australian|invertid")
    private val lifted = Regex("barra fixa|paralela|mergulho|\\bchin ?up\\b|\\bpull ?up\\b|\\bdips?\\b")

    /** O corpo é a carga, e os quilos anotados são o lastro. */
    fun liftsBodyweight(name: String): Boolean {
        val n = ExerciseName.key(name)
        return !notLifted.containsMatchIn(n) && lifted.containsMatchIn(n)
    }

    /** Volume em kg: zero por tempo; por lado conta os dois; no assistido, o corpo menos a ajuda. */
    fun volume(entry: Entry, options: VolumeOptions? = null, date: String? = null): Double {
        if (entry.mode == Mode.TIME) return 0.0
        val sets = if (options?.warmup == true) entry.sets else workSets(entry)
        val sides = if (entry.perSide) 2 else 1
        val body = date?.let { options?.bodyAt?.invoke(it) } ?: 0.0
        if (Load.isAssisted(entry.name)) return sets.fold(0.0) { n, s -> n + s.reps * Math.max(0.0, body - s.weight) } * sides
        val extra = if (liftsBodyweight(entry.name)) body else 0.0
        return sets.fold(0.0) { n, s -> n + s.reps * (s.weight + extra) } * sides
    }

    fun volume(workout: Workout, options: VolumeOptions? = null): Double =
        workout.entries.fold(0.0) { n, e -> n + volume(e, options, workout.date) }

    fun bestSet(entry: Entry): TrainingSet? =
        workSets(entry).reduceOrNull { best, s -> if (Load.beats(s, best, entry.name, entry.mode)) s else best }

    /** 1RM estimado (Epley); uma repetição é a própria carga. */
    fun oneRepMax(weight: Double, reps: Int): Double? = when {
        weight <= 0 || reps < 1 || reps > MAX_ESTIMATE_REPS -> null
        reps == 1 -> weight
        else -> round1(weight * (1 + reps / 30.0))
    }

    /** A menor e a maior de sete fórmulas conhecidas: quanto elas discordam. Uma repetição é medida, sem faixa. */
    fun oneRepMaxRange(weight: Double, reps: Int): Pair<Double, Double>? {
        if (weight <= 0 || reps < 2 || reps > MAX_ESTIMATE_REPS) return null
        val r = reps.toDouble()
        val all = listOf(
            weight * (1 + r / 30), weight * 36 / (37 - r), 100 * weight / (101.3 - 2.67123 * r), weight * Math.pow(r, 0.1),
            100 * weight / (52.2 + 41.9 * Math.exp(-0.055 * r)), weight * (1 + 0.025 * r), 100 * weight / (48.8 + 53.8 * Math.exp(-0.075 * r)),
        )
        val (low, high) = round1(all.min()) to round1(all.max())
        return if (high - low >= 0.1) low to high else null
    }

    /** Ajuda não é força, e segundos não são repetições: nesses, nulo. */
    fun bestOneRepMax(entry: Entry): Estimate? {
        if (entry.mode != Mode.REPS || Load.isAssisted(entry.name)) return null
        var best: Estimate? = null
        for (set in straightSets(entry)) {
            val value = oneRepMax(set.weight, set.reps) ?: continue
            if (best == null || value > best.value) best = Estimate(value, set)
        }
        return best
    }

    internal fun marks(entry: Entry): Map<RecordKind, Double> = mapOf(
        RecordKind.ONE_REP_MAX to (bestOneRepMax(entry)?.value ?: 0.0),
        RecordKind.WEIGHT to if (Load.isAssisted(entry.name)) 0.0 else Math.max(0.0, straightSets(entry).maxOfOrNull { it.weight } ?: 0.0),
        RecordKind.VOLUME to volume(entry),
    )

    /** Recordes frente às sessões anteriores do mesmo tipo. A primeira não conta. Para o histórico todo, [RecordIndex]. */
    fun records(workouts: List<Workout>, workout: Workout, entry: Entry): List<RecordKind> {
        if (entry.mode == Mode.CARDIO || workSets(entry).isEmpty()) return emptyList()
        val before = sessionsOf(workouts, entry.key).filter { it.entry.mode == entry.mode && cameBefore(it.workout, workout) }.map { marks(it.entry) }
        val now = marks(entry)
        return RecordKind.entries.filter { kind ->
            val best = before.maxOfOrNull { it.getValue(kind) } ?: 0.0
            best > 0 && now.getValue(kind) > best
        }
    }

    private fun sign(n: Double) = if (n > Load.EPS) Trend.UP else if (n < -Load.EPS) Trend.DOWN else Trend.SAME

    /** A seta de uma série contra a mesma série da última vez. Em sentidos opostos, decide o 1RM; no assistido, as repetições. */
    fun compareSet(before: TrainingSet?, now: TrainingSet, mode: Mode, assisted: Boolean): Trend? {
        if (before == null || mode == Mode.CARDIO) return null
        val reps = (now.reps - before.reps).toDouble()
        if (mode == Mode.TIME) return if (reps != 0.0) sign(reps) else sign(now.weight - before.weight)
        val load = if (assisted) before.weight - now.weight else now.weight - before.weight
        fun strength(s: TrainingSet) = oneRepMax(s.weight, s.reps) ?: (s.weight * s.reps)
        return when {
            Math.abs(load) < Load.EPS -> sign(reps)
            load > 0 && reps >= 0 -> Trend.UP
            load < 0 && reps <= 0 -> Trend.DOWN
            assisted -> sign(reps)
            else -> sign(strength(now) - strength(before))
        }
    }

    /** A melhor série contra a da última vez. Um treino normal procura o último normal, se houver. */
    fun compareWithLast(workouts: List<Workout>, workout: Workout, entry: Entry): Comparison? {
        val now = bestSet(entry) ?: return null
        val earlier = sessionsOf(workouts, entry.key).filter { it.entry.mode == entry.mode && cameBefore(it.workout, workout) }
        val lighter = workout.light != null || workout.deload
        val last = (if (lighter) null else earlier.lastOrNull { !it.workout.deload && it.workout.light == null }) ?: earlier.lastOrNull()
        val before = last?.let { bestSet(it.entry) } ?: return Comparison(Trend.FIRST, null)
        val assisted = Load.isAssisted(entry.name)
        if (entry.mode == Mode.TIME || assisted) return Comparison(compareSet(before, now, entry.mode, assisted) ?: Trend.SAME, before)
        val diff = if (now.weight != before.weight) now.weight - before.weight else (now.reps - before.reps).toDouble()
        return Comparison(if (diff > 0) Trend.UP else if (diff < 0) Trend.DOWN else Trend.SAME, before)
    }
}

/** Os recordes de todo o histórico numa passada, iguais aos de [Metrics.records]. Vale só para esta lista: corrigir um treino pede outro. */
class RecordIndex(workouts: List<Workout>) {
    private class Item(val workout: Workout, val entry: Entry, val marks: Map<RecordKind, Double>)

    // por identidade: dois exercícios iguais no mesmo treino são entradas diferentes
    private val found = java.util.IdentityHashMap<Entry, List<RecordKind>>()

    init {
        val groups = workouts.flatMap { w -> w.entries.filter { it.mode != Mode.CARDIO && Metrics.workSets(it).isNotEmpty() }.map { Item(w, it, Metrics.marks(it)) } }
            .groupBy { it.entry.mode to it.entry.key }
        for (items in groups.values) {
            var best = emptyMap<RecordKind, Double>()
            for (day in items.sortedBy { it.workout.date }.groupBy { it.workout.date }.values) {
                for (now in day) {
                    val before = day.filter { Metrics.cameBefore(it.workout, now.workout) }.fold(best) { m, o -> higher(m, o.marks) }
                    val kinds = RecordKind.entries.filter { kind -> (before[kind] ?: 0.0).let { it > 0 && now.marks.getValue(kind) > it } }
                    if (kinds.isNotEmpty()) found[now.entry] = kinds
                }
                best = day.fold(best) { m, o -> higher(m, o.marks) }
            }
        }
    }

    private fun higher(a: Map<RecordKind, Double>, b: Map<RecordKind, Double>) = RecordKind.entries.associateWith { Math.max(a[it] ?: 0.0, b[it] ?: 0.0) }

    fun of(entry: Entry): List<RecordKind> = found[entry].orEmpty()
}
