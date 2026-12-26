package com.treinopersonalizado.core.training

enum class DecisionKind(val wire: String) { FIRST("first"), UP("up"), KEEP("keep"), DELOAD("deload") }

/** O motivo, sem texto. O que a pessoa lê sai de [DecisionText]. */
enum class Reason {
    FIRST, RETURN_AFTER_PAUSE, OTHER_RANGE, OLD_RECORD, REACHED_WITH_FAILURE, REACHED_WITHOUT_RESERVE,
    MORE_LOAD, LESS_ASSISTANCE, NO_ASSISTANCE, MORE_REPS, LAST_STEP, TOO_SOON, FEWER_SETS, AIM_FOR_REPS,
    STALLED, STALLED_AT_MINIMUM, CYCLE, CYCLE_WITHOUT_MAX, PAUSE_ANSWERED,
}

/** Volta depois de uma pausa: a pessoa escolhe manter, subir (se a última vez pedia) ou ir mais leve. */
data class Pause(val days: Int, val up: Double? = null, val down: Double? = null)

/** Os números que explicam a decisão, para o texto sair da carga final e não do pedido. */
data class Facts(
    /** O nome (ou a chave) do exercício, que diz se os quilos são ajuda. */
    val exercise: String = "",
    /** A carga da última vez. */
    val from: Double = 0.0,
    /** A mesma carga, no peso mais perto que existe. */
    val held: Double = 0.0,
    val delta: Double = 0.0,
    val goal: Int = 0,
    val did: List<Int> = emptyList(),
    val planned: Int = 0,
    val body: Boolean = false,
    val mainSetOnly: Boolean = false,
    val easy: Boolean = false,
    val days: Int = 0,
    val upFrom: String? = null,
    val stack: Boolean = false,
    val dumbbells: Boolean = false,
    val missed: Int = 0,
    val missedTechnique: Technique? = null,
    val cycle: CycleDay? = null,
)

data class Decision(val kind: DecisionKind, val weight: Double, val reps: Int, val reason: Reason, val facts: Facts, val pause: Pause? = null)

/** De qual posição do plano é um registro, quando o exercício está nele em faixas diferentes. */
enum class Origin { SAME, OTHER, UNKNOWN }

data class RepRange(val min: Int, val max: Int)

/** O pedido do plano para um exercício, já com o passo e os pesos que existem. */
data class Target(
    val sets: Int,
    val reps: Int,
    val weight: Double,
    val repMin: Int? = null,
    val repMax: Int? = null,
    val increment: Double? = null,
    val linear: Boolean = false,
    val owned: OwnedLoads? = null,
    val backoff: Boolean = false,
    val finisher: Finisher? = null,
    val origin: ((Workout, Entry) -> Origin)? = null,
) {
    val range: RepRange get() = repRange(reps, repMin, repMax)
    internal val stack get() = owned?.stack
}

fun repRange(reps: Int, repMin: Int?, repMax: Int?): RepRange {
    val min = repMin?.takeIf { it > 0 } ?: reps
    return RepRange(min, repMax?.takeIf { it > 0 && it >= min } ?: Math.max(min, reps))
}

/** Progressão automática de carga (docs/dev/progressao.md). A decisão sai do histórico a cada treino; nada é gravado. */
object Progression {
    const val DEFAULT_INCREMENT = 2.5
    const val LIGHT_INCREMENT = 1.0
    private const val LIGHT_LOAD = 20.0
    const val STALL_SESSIONS = 3
    const val MIN_DAYS_BETWEEN_UPS = 7
    /** Valor provisório, de cautela: falta a revisão de um profissional. */
    const val RETURN_DAYS = 28
    private const val NO_RESERVE_RPE = 10.0
    private const val EASY_RPE = 7.0

    fun increment(chosen: Double?, weight: Double): Double =
        chosen?.takeIf { it > 0 } ?: if (weight < LIGHT_LOAD) LIGHT_INCREMENT else DEFAULT_INCREMENT

    private fun mainSets(entry: Entry) = Metrics.straightSets(entry).filter { !it.backoff }

    /** A carga da última série de trabalho e as séries feitas com ela. */
    private class Reference(entry: Entry) {
        val weight = mainSets(entry).lastOrNull()?.weight ?: 0.0
        val sets = mainSets(entry).filter { it.weight == weight }
        val total = sets.sumOf { it.reps }
    }

    data class Evidence(val sessions: List<Session>, val otherRange: Boolean)

    /**
     * As sessões que servem de base, em ordem: nem mais leves, nem por tempo, nem só de técnica. Com o
     * exercício em faixas diferentes no plano, as desta posição; sem nenhuma, todas, com `otherRange`.
     */
    fun comparable(workouts: List<Workout>, key: String, range: RepRange, origin: ((Workout, Entry) -> Origin)?, date: String): Evidence {
        val all = Metrics.sessionsOf(Metrics.normal(workouts), key)
            .filter { it.workout.date < date && it.entry.mode == Mode.REPS && mainSets(it.entry).isNotEmpty() }
        if (origin == null) return Evidence(all, false)
        val mine = all.filter { s ->
            when (origin(s.workout, s.entry)) {
                Origin.SAME -> true
                Origin.OTHER -> false
                Origin.UNKNOWN -> mainSets(s.entry).all { it.reps in range.min..range.max }
            }
        }
        return if (mine.isNotEmpty()) Evidence(mine, false) else Evidence(all, all.isNotEmpty())
    }

    private fun stalled(sessions: List<Session>, weight: Double, min: Int, max: Int, planned: Int): Boolean {
        if (sessions.size < STALL_SESSIONS) return false
        val last = sessions.takeLast(STALL_SESSIONS).map { Reference(it.entry) }
        if (last.any { r -> r.weight != weight || (r.sets.size >= planned && r.sets.all { it.reps >= max }) }) return false
        // quantidades diferentes de séries: a soma de repetições não diz nada
        if (last.any { it.sets.size != last.first().sets.size }) return false
        return last.last().total <= last.first().total && last.last().sets.any { it.reps < min }
    }

    /** Uns 10% mais leve, no passo da carga ou num peso que existe. */
    private fun lighter(key: String, weight: Double, target: Target): FittedLoad {
        val step = increment(target.increment, weight)
        val goal = Load.easier(key, weight, 0.1)
        // a folga evita que 22,5 / 2,5 = 8,9999… ande um degrau a mais
        val steps = if (Load.isAssisted(key)) Math.ceil(goal / step - Load.EPS) else Math.floor(goal / step + Load.EPS)
        return Load.fit(key, weight, if (target.stack.isNullOrEmpty()) steps * step else goal, Intent.EASIER, target.stack)
    }

    /** Nulo quando não há o que sugerir: sem carga num exercício que não é de peso do corpo. */
    fun suggest(workouts: List<Workout>, key: String, target: Target, date: String): Decision? {
        val range = target.range
        val min = if (target.linear) range.max else range.min
        val max = range.max
        val (sessions, otherRange) = comparable(workouts, key, range, target.origin, date)
        val last = sessions.lastOrNull()?.entry
            ?: return if (target.weight <= 0) null
            else Decision(DecisionKind.FIRST, Load.fit(key, target.weight, target.weight, Intent.SAME, target.stack).weight, min, Reason.FIRST, Facts(key))

        val ref = Reference(last)
        val assisted = Load.isAssisted(key)
        val body = ref.weight <= 0
        if (body && !Load.isBodyweight(key) && !assisted) return null
        val finisher = target.finisher?.takeIf { it.sets < target.sets }
        val planned = if (target.backoff) 1 else Math.max(1, target.sets - (finisher?.sets ?: 0))
        val did = ref.sets.map { it.reps }
        // no peso do corpo a meta anda junto com as repetições já feitas
        val goal = if (body) Math.max(max, did.min()) else max
        val held = if (body) 0.0 else Load.fit(key, ref.weight, ref.weight, Intent.SAME, target.stack).weight
        val facts = Facts(
            exercise = key, from = ref.weight, held = held, goal = goal, did = did, planned = planned, body = body,
            mainSetOnly = target.backoff, stack = !target.stack.isNullOrEmpty(), dumbbells = target.owned?.dumbbells == true,
        )
        fun keep(reason: Reason, with: Facts = facts, pause: Pause? = null) =
            Decision(DecisionKind.KEEP, held, if (body) goal else min, reason, with, pause)

        val full = !last.aggregated && ref.sets.size >= planned && did.all { it >= goal }
        val failed = ref.sets.any { it.failure && !it.amrap }
        val noReserve = ref.sets.any { !it.amrap && (it.rpe ?: 0.0) >= NO_RESERVE_RPE }
        val ready = full && !failed && !noReserve && !otherRange
        val easy = !assisted && ref.sets.all { it.rpe != null && it.rpe <= EASY_RPE }
        val step = increment(target.increment, ref.weight)
        fun harder(steps: Int) = Load.fit(key, ref.weight, ref.weight + (if (assisted) -1 else 1) * steps * step, Intent.HARDER, target.stack)

        // depois de uma pausa nada muda sozinho; o dia leve também é prática
        val away = Dates.between(Metrics.lastBefore(workouts, key, date, Mode.REPS)!!.workout.date, date)
        if (away >= RETURN_DAYS) {
            val up = harder(1).takeIf { !body && ready && !it.limit }
            val down = lighter(key, ref.weight, target).takeIf { !body && !it.limit && it.weight > 0 }
            return keep(Reason.RETURN_AFTER_PAUSE, facts.copy(days = away), Pause(away, up?.weight, down?.weight))
        }
        if (otherRange) return keep(Reason.OTHER_RANGE)
        if (last.aggregated) return keep(Reason.OLD_RECORD)
        if (full && failed) return keep(Reason.REACHED_WITH_FAILURE)
        if (full && noReserve) return keep(Reason.REACHED_WITHOUT_RESERVE)

        if (ready) {
            val missed = finisher?.let { f -> f.sets - last.sets.count { it.technique == f.technique } }?.takeIf { it > 0 } ?: 0
            val noted = facts.copy(missed = missed, missedTechnique = finisher?.technique?.takeIf { missed > 0 })
            if (body) return Decision(DecisionKind.UP, 0.0, goal + 1, Reason.MORE_REPS, noted)
            val next = harder(if (easy) 2 else 1)
            // não há peso mais difícil: mantém e oferece repetições, sem mudar nada sozinho
            if (next.limit) return keep(Reason.LAST_STEP)
            // no máximo uma mudança por semana, desde a primeira sessão seguida com esta carga
            val since = sessions.takeLastWhile { Reference(it.entry).weight == ref.weight }.first().workout.date
            val days = Dates.between(since, date)
            if (days < MIN_DAYS_BETWEEN_UPS) return keep(Reason.TOO_SOON, facts.copy(days = days, upFrom = Dates.addDays(since, MIN_DAYS_BETWEEN_UPS)))
            val reason = if (!assisted) Reason.MORE_LOAD else if (next.weight > 0) Reason.LESS_ASSISTANCE else Reason.NO_ASSISTANCE
            return Decision(DecisionKind.UP, next.weight, min, reason, noted.copy(delta = next.delta, easy = easy))
        }
        if (body) return keep(if (ref.sets.size < planned && did.all { it >= goal }) Reason.FEWER_SETS else Reason.AIM_FOR_REPS)
        if (!assisted && stalled(sessions, ref.weight, range.min, max, planned)) {
            val next = lighter(key, ref.weight, target)
            return if (next.weight > 0 && !next.limit) Decision(DecisionKind.DELOAD, next.weight, min, Reason.STALLED, facts.copy(delta = next.delta))
            else keep(Reason.STALLED_AT_MINIMUM)
        }
        return keep(if (ref.sets.size < planned) Reason.FEWER_SETS else Reason.AIM_FOR_REPS)
    }
}
