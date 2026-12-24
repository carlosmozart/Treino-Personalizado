package com.treinopersonalizado.core.training

enum class Sex(val wire: String) { MALE("masculino"), FEMALE("feminino"), UNKNOWN("") }
enum class ActivityLevel(val wire: String, internal val factor: Double, internal val extraWaterMl: Int) {
    SEDENTARY("sedentario", 1.2, 0), MODERATE("moderado", 1.55, 350), INTENSE("intenso", 1.725, 700)
}
enum class PaceStatus(val text: String) { ON_PACE("no ritmo"), TOO_FAST("rápido demais"), SLOW("devagar"), STABLE("estável"), RISING("subindo"), FALLING("descendo") }

/** A meta de peso: de onde a pessoa saiu e aonde quer chegar. */
data class WeightGoal(val start: Double, val target: Double)
data class WeightPace(val kgPerWeek: Double, val percentPerWeek: Double, val status: PaceStatus, val range: String?, val weighIns: Int)
/** Um quarto do caminho até a meta: o peso dele e se já chegou. */
data class GoalMark(val percent: Int, val weight: Double, val reached: Boolean)
data class GoalProgress(val percent: Double, val maintenance: Boolean, val remaining: Double, val marks: List<GoalMark>)
/** `trend`: a média das últimas 7 pesagens (menos, no começo: `count`). */
data class TrendPoint(val date: String, val weight: Double, val trend: Double, val count: Int)
data class WeightRange(val min: Double, val max: Double)

/** Estimativas para adultos, apresentadas como tal (docs/dev/metricas.md). */
object Health {
    private const val WINDOW_DAYS = 21

    /** Metabolismo por Mifflin-St Jeor, kcal por dia. Sem o sexo, a média das duas constantes. */
    fun mifflin(weightKg: Double, heightCm: Double, age: Int?, sex: Sex): Double? {
        if (weightKg == 0.0 || heightCm == 0.0 || age == null) return null
        val base = 10 * weightKg + 6.25 * heightCm - 5 * age
        return when (sex) {
            Sex.MALE -> base + 5
            Sex.FEMALE -> base - 161
            Sex.UNKNOWN -> base + (5 - 161) / 2.0
        }
    }

    /** Harris-Benedict revisada (1984). */
    fun harrisBenedict(weightKg: Double, heightCm: Double, age: Int?, sex: Sex): Double? {
        if (weightKg == 0.0 || heightCm == 0.0 || age == null) return null
        val male = 88.362 + 13.397 * weightKg + 4.799 * heightCm - 5.677 * age
        val female = 447.593 + 9.247 * weightKg + 3.098 * heightCm - 4.33 * age
        return when (sex) {
            Sex.MALE -> male
            Sex.FEMALE -> female
            Sex.UNKNOWN -> (male + female) / 2
        }
    }

    /** Pela massa magra; fora de 0 a 70% de gordura não é um corpo plausível. */
    fun katchMcArdle(weightKg: Double, fatPercent: Double?): Double? =
        if (weightKg == 0.0 || fatPercent == null || fatPercent < 0 || fatPercent > 70) null else 370 + 21.6 * weightKg * (1 - fatPercent / 100)

    fun dailyBurn(metabolism: Double, activity: ActivityLevel): Double = metabolism * activity.factor

    fun bmi(weightKg: Double, heightCm: Double): Double? {
        val h = heightCm / 100
        return if (weightKg == 0.0 || h == 0.0) null else weightKg / (h * h)
    }

    /** As faixas do IMC são de adultos. */
    fun bmiApplies(age: Int?): Boolean = age == null || age >= 20

    fun bmiLabel(value: Double): String = when {
        value < 18.5 -> "Abaixo do peso"
        value < 25 -> "Peso normal"
        value < 30 -> "Sobrepeso"
        value < 35 -> "Obesidade grau I"
        else -> "Obesidade grau II/III"
    }

    fun idealWeight(heightCm: Double): WeightRange? {
        val h = heightCm / 100
        return if (h == 0.0) null else WeightRange(round1(18.5 * h * h), round1(24.9 * h * h))
    }

    /** Água por dia, em ml: a meta da pessoa ou, sem ela, 35 ml/kg mais o extra da atividade. */
    fun waterGoalMl(weightKg: Double?, activity: ActivityLevel, chosenMl: Double? = null): Int {
        if (chosenMl != null && chosenMl != 0.0) return (Math.round(chosenMl / 50) * 50).toInt().coerceIn(500, 8000)
        if (weightKg == null || weightKg == 0.0) return 0
        return (Math.round((weightKg * 35 + activity.extraWaterMl) / 50) * 50).toInt()
    }

    /** Quanto do caminho até a meta já foi andado. Meta igual ao início é manutenção. */
    fun goalProgress(goal: WeightGoal, currentKg: Double): GoalProgress? {
        if (goal.start <= 0 || currentKg <= 0 || goal.target <= 0) return null
        val distance = goal.target - goal.start
        val remaining = Math.abs(goal.target - currentKg)
        if (Math.abs(distance) < 0.1) return GoalProgress(if (Math.abs(currentKg - goal.target) < 0.1) 100.0 else 0.0, true, remaining, emptyList())
        val percent = Math.max(0.0, Math.min(100.0, (currentKg - goal.start) / distance * 100))
        return GoalProgress(percent, false, remaining, listOf(25, 50, 75, 100).map { GoalMark(it, goal.start + distance * it / 100, percent + 1e-8 >= it) })
    }

    /** Média das últimas 7 pesagens, por registros e não por dias. */
    fun weightTrend(weighIns: List<WeighIn>): List<TrendPoint> {
        val valid = weighIns.filter { it.weight > 0 }
        return valid.mapIndexed { i, w ->
            val recent = valid.subList(Math.max(0, i - 6), i + 1)
            TrendPoint(w.date, w.weight, recent.fold(0.0) { n, r -> n + r.weight } / recent.size, recent.size)
        }
    }

    /** Kg e % por semana, pela reta das últimas 3 semanas: ao menos 3 pesagens em 7 dias ou mais. */
    fun weightPace(weighIns: List<WeighIn>, today: String, goal: WeightGoal? = null): WeightPace? {
        val from = Dates.addDays(today, -WINDOW_DAYS)
        val points = weighIns.filter { it.date > from && it.date <= today && it.weight > 0 }.sortedBy { it.date }
        if (points.size < 3) return null
        val xs = points.map { Dates.toEpochDay(it.date).toDouble() }
        val ys = points.map { it.weight }
        if (xs.last() - xs.first() < 7) return null
        val mx = xs.fold(0.0, Double::plus) / xs.size
        val my = ys.fold(0.0, Double::plus) / ys.size
        var num = 0.0
        var den = 0.0
        for ((i, x) in xs.withIndex()) {
            num += (x - mx) * (ys[i] - my)
            den += (x - mx) * (x - mx)
        }
        val kg = roundKg(num / den * 7)
        val percent = roundKg(kg / my * 100)
        val losing = goal != null && goal.target < goal.start - 0.5
        val gaining = goal != null && goal.target > goal.start + 0.5
        val (range, status) = when {
            losing -> "0,25% a 1% por semana" to if (percent < -1) PaceStatus.TOO_FAST else if (percent <= -0.25) PaceStatus.ON_PACE else PaceStatus.SLOW
            gaining -> "0,1% a 0,5% por semana" to if (percent > 0.5) PaceStatus.TOO_FAST else if (percent >= 0.1) PaceStatus.ON_PACE else PaceStatus.SLOW
            else -> (if (goal == null) null else "até 0,25% por semana para cima ou para baixo") to
                if (Math.abs(percent) <= 0.25) PaceStatus.STABLE else if (percent > 0) PaceStatus.RISING else PaceStatus.FALLING
        }
        return WeightPace(kg, percent, status, range, points.size)
    }
}
