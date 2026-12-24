package com.treinopersonalizado.core.training

enum class RecoveryStatus(val wire: String) { READY("recuperado"), RECOVERING("recuperando"), TIRED("cansado") }

/** `percent` de 0 a 100. `readyAt`: quando volta a 100%, em milissegundos, se ainda não voltou. */
data class GroupRecovery(val group: String, val percent: Int, val status: RecoveryStatus, val readyAt: Long?, val lastDate: String?)

/**
 * Estimativa para orientar, não medida do corpo: cada treino cansa o grupo na proporção das séries, e o
 * cansaço some em linha reta. As horas e as proporções são escolhas do app (recovery.ts).
 */
object Recovery {
    private val baseHours = linkedMapOf(
        "Peito" to 60, "Costas" to 60, "Pernas (Quadríceps)" to 72, "Pernas (Posterior/Glúteo)" to 72,
        "Ombro" to 48, "Bíceps" to 48, "Tríceps" to 48, "Panturrilha" to 36, "Abdômen / Core" to 36,
    )
    /** Quanto um exercício cansa os grupos que ajudam. */
    private val helpers = mapOf(
        "Peito" to linkedMapOf("Tríceps" to 0.5, "Ombro" to 0.3), "Costas" to linkedMapOf("Bíceps" to 0.5), "Ombro" to linkedMapOf("Tríceps" to 0.3),
        "Pernas (Quadríceps)" to linkedMapOf("Pernas (Posterior/Glúteo)" to 0.3), "Pernas (Posterior/Glúteo)" to linkedMapOf("Pernas (Quadríceps)" to 0.2),
    )
    /** Séries de um treino "cheio" de um grupo. */
    private const val REFERENCE_SETS = 10.0
    private const val HOUR = 3_600_000.0
    /** Sem hora nenhuma, o treino terminou às 19 h. */
    private const val USUAL_HOUR = 19

    private class Fatigue(val value: Double = 0.0, val until: Double = 0.0, val last: String = "")

    private fun endedAt(w: Workout, now: Moment): Long {
        w.endedAt?.takeIf { it.isNotEmpty() }?.let { end -> Dates.instant(end, now.zone)?.let { return it } }
        return w.entries.flatMap { it.sets }.mapNotNull { s -> s.at?.let { Dates.instant(it, now.zone) } }.maxOrNull() ?: Dates.at(w.date, USUAL_HOUR, now.zone)
    }

    private fun load(w: Workout, data: QueryData): Map<String, Double> {
        val out = LinkedHashMap<String, Double>()
        for (e in w.entries) {
            if (e.mode == Mode.CARDIO) continue
            val group = data.groupOf(e.name)?.takeIf { it in baseHours } ?: continue
            val count = Metrics.workSets(e).size
            val sets = if (count > 0) count else if (e.aggregated) 3 else continue
            out[group] = (out[group] ?: 0.0) + sets
            helpers[group]?.forEach { (helper, share) -> out[helper] = (out[helper] ?: 0.0) + sets * share }
        }
        return out
    }

    /** De 60% a 150% da base do grupo. */
    fun hours(group: String, sets: Double): Double = (baseHours[group] ?: 48) * Math.min(1.5, Math.max(0.6, sets / REFERENCE_SETS))

    fun of(data: QueryData, now: Moment): List<GroupRecovery> {
        val today = now.today
        val since = Dates.addDays(today, -5)
        val fatigue = HashMap<String, Fatigue>()
        for (w in data.workouts) {
            if (w.date < since || w.date > today) continue
            val end = endedAt(w, now)
            if (end > now.ms) continue
            for ((group, sets) in load(w, data)) {
                val span = hours(group, sets) * HOUR
                val left = 1 - (now.ms - end) / span
                if (left <= 0) continue
                val before = fatigue[group] ?: Fatigue()
                fatigue[group] = Fatigue(before.value + Math.min(1.0, sets / REFERENCE_SETS) * left, Math.max(before.until, end + span), maxOf(before.last, w.date))
            }
        }
        return baseHours.keys.map { group ->
            val f = fatigue[group]
            val percent = if (f == null) 100 else Math.max(0, Math.round((1 - Math.min(1.0, f.value)) * 100).toInt())
            val status = if (percent >= 90) RecoveryStatus.READY else if (percent >= 50) RecoveryStatus.RECOVERING else RecoveryStatus.TIRED
            GroupRecovery(group, percent, status, f?.until?.toLong()?.takeIf { percent < 100 }, f?.last)
        }
    }
}
