package com.treinopersonalizado.core.training

import com.treinopersonalizado.core.records.ExerciseName

enum class BarKind(val wire: String, internal val kg: Double) { OLYMPIC("olimpica", 20.0), WOMEN("feminina", 15.0), CURL("w", 10.0), HEX("hex", 25.0) }

/** Os pesos em que a carga anda: a pilha da máquina ou os halteres da pessoa. */
data class OwnedLoads(val stack: List<Double>, val dumbbells: Boolean)

/** Como montar a rampa: a barra (nula fora da barra livre), o passo de carga e os passos da pessoa. */
data class WarmupConfig(val bar: Double?, val step: Double, val ramp: List<RampStep>? = null)

object Equipment {
    // nomes da biblioteca que não dizem o equipamento
    private val dumbbellNames = setOf(
        "pullover", "elevacao frontal", "rosca martelo", "rosca concentrada", "rosca zottman", "triceps frances",
        "afundo (passada)", "agachamento bulgaro",
    )
    private val hexagonal = Regex("hexagonal|trap bar")
    private val curl = Regex("\\bbarra w\\b|\\bbarra ez\\b|\\brosca w\\b|\\btriceps w\\b")
    private val barbell = Regex("\\bbarra\\b|agachamento livre|levantamento terra|smith")
    private val compound = Regex("supino|agachamento|levantamento terra|\\bterra\\b|remada|desenvolvimento|leg press|\\bhack\\b|stiff|afundo|bulgaro|passada|avanco|elevacao pelvica|hip thrust")
    private val notCompound = Regex("rosca|triceps|extensora|flexora|elevacao lateral|crucifixo|panturrilha|abdominal")
    private val defaultPlates = listOf(25.0, 20.0, 15.0, 10.0, 5.0, 2.5, 1.25)
    private val defaultRamp = listOf(RampStep(40.0, 8), RampStep(60.0, 5), RampStep(80.0, 3))
    private const val MAX_STEP = 50.0
    private const val MAX_RAMP_STEPS = 5
    private const val MIN_RAMP_TOP = 20.0

    fun usesDumbbells(name: String): Boolean {
        val n = ExerciseName.key(name)
        return n in dumbbellNames || ("halter" in n && "smith" !in n)
    }

    fun owned(name: String, planStack: List<Double>?, dumbbells: List<Double>): OwnedLoads? = when {
        !planStack.isNullOrEmpty() -> OwnedLoads(planStack, false)
        dumbbells.isNotEmpty() && usesDumbbells(name) -> OwnedLoads(dumbbells, true)
        else -> null
    }

    /** O passo do exercício (vale em qualquer plano) ou o do plano; sem escolha, nulo. */
    fun step(name: String, increment: Double?, settings: TrainingSettings): Double? =
        settings.steps[ExerciseName.key(name)]?.takeIf { it > 0 && it <= MAX_STEP } ?: increment?.takeIf { it > 0 }

    /** "Barra Fixa" é a de pendurar. */
    fun isBarbell(name: String): Boolean {
        val n = ExerciseName.key(name)
        return "barra fixa" !in n && barbell.containsMatchIn(n)
    }

    fun barKind(name: String, settings: TrainingSettings): BarKind {
        val n = ExerciseName.key(name)
        return settings.exerciseBars[n] ?: when {
            hexagonal.containsMatchIn(n) -> BarKind.HEX
            curl.containsMatchIn(n) -> BarKind.CURL
            else -> BarKind.OLYMPIC
        }
    }

    private fun barKg(name: String, settings: TrainingSettings): Double {
        val kind = barKind(name, settings)
        return (if (kind == BarKind.OLYMPIC) settings.barWeight else settings.barWeights[kind]) ?: kind.kg
    }

    fun isCompound(name: String): Boolean {
        val n = ExerciseName.key(name)
        return compound.containsMatchIn(n) && !notCompound.containsMatchIn(n)
    }

    private fun cleanRamp(steps: List<RampStep>): List<RampStep>? = steps
        .map { RampStep(Math.round(it.percent).toDouble(), it.reps) }
        .filter { it.percent in 10.0..95.0 && it.reps in 1..20 }
        .distinctBy { it.percent }.sortedBy { it.percent }.take(MAX_RAMP_STEPS).ifEmpty { null }

    fun warmupConfig(name: String, settings: TrainingSettings): WarmupConfig {
        val ramp = cleanRamp(settings.ramp)
        if (!isBarbell(name)) return WarmupConfig(null, 2.5, ramp)
        val smallest = settings.plates.ifEmpty { defaultPlates }.filter { it > 0 }.minOrNull() ?: 1.25
        return WarmupConfig(barKg(name, settings), roundKg(smallest * 2), ramp)
    }

    /** Da barra (ou de 40%) até perto da carga, sempre num peso que dá para montar e nunca acima do planejado. */
    fun warmupRamp(top: Double, config: WarmupConfig, stack: List<Double>?): List<TrainingSet> {
        val bar = config.bar
        if (top <= 0 || (if (bar == null) top < MIN_RAMP_TOP else top <= bar)) return emptyList()
        fun fit(kg: Double) = when {
            !stack.isNullOrEmpty() -> Load.nearest(kg, stack)
            bar == null -> Math.round(kg / config.step) * config.step
            else -> bar + Math.max(0.0, Math.floor((kg - bar) / config.step + Load.EPS)) * config.step
        }
        val out = mutableListOf<TrainingSet>()
        fun add(reps: Int, weight: Double) { out += TrainingSet(reps, weight, SetKind.WARMUP, auto = true) }
        if (bar != null) add(10, bar)
        for ((percent, reps) in config.ramp ?: defaultRamp) {
            val weight = roundKg(fit(top * percent / 100))
            if (weight > (out.lastOrNull()?.weight ?: 0.0) && weight < top && weight > 0) add(reps, weight)
        }
        return out
    }
}
