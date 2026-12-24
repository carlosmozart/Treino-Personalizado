package com.treinopersonalizado.core.training

/** O que o plano pede além das séries iguais: back-off, técnica no fim e séries até a falha. */
object Schemes {
    /** A porcentagem da principal, no peso mais perto que dá para montar, nunca acima dela (no assistido, nunca com menos ajuda). */
    fun backoffWeight(top: Double, percent: Double, config: WarmupConfig, stack: List<Double>?, name: String): Double {
        if (top <= 0) return top
        val pins = !stack.isNullOrEmpty()
        if (Load.isAssisted(name)) {
            val help = Load.easier(name, top, 1 - percent / 100)
            return Math.max(top, if (pins) Load.nearest(help, stack) else roundKg(Math.round(help / config.step) * config.step))
        }
        val target = top * percent / 100
        if (pins) return Math.min(top, Load.nearest(target, stack))
        val step = if (config.bar == null && top < 20) 0.5 else config.step
        val base = config.bar ?: 0.0
        return Math.min(top, if (target <= base) base else roundKg(base + Math.round((target - base) / step) * step))
    }

    /** A primeira série de trabalho é a principal; as outras normais viram back-off. */
    fun backoff(sets: List<TrainingSet>, backoff: Backoff?, config: WarmupConfig, stack: List<Double>?, name: String): List<TrainingSet> {
        val first = sets.indexOfFirst { it.kind == SetKind.WORK }
        if (backoff == null || first < 0) return sets
        val weight = backoffWeight(sets[first].weight, backoff.percent, config, stack, name)
        return sets.mapIndexed { i, s ->
            if (i > first && s.kind == SetKind.WORK && s.technique == null) s.copy(weight = weight, reps = backoff.reps ?: s.reps, backoff = true) else s
        }
    }

    /** Uns 20% mais leve que a série anterior (no assistido, mais ajuda), de meio em meio quilo ou num peso que existe. */
    private fun dropWeight(name: String, weight: Double, stack: List<Double>?): Double {
        val target = Load.easier(name, weight, 0.2)
        return if (weight > 0 && !stack.isNullOrEmpty()) Load.fit(name, weight, target, Intent.EASIER, stack).weight
        else Math.max(0.0, Math.round(target * 2) / 2.0)
    }

    /** As últimas séries de trabalho com a técnica do plano: como na última vez ou, sem ela, a partir da série anterior. */
    fun finisher(sets: List<TrainingSet>, finisher: Finisher?, last: List<TrainingSet>, name: String, stack: List<Double>?): List<TrainingSet> {
        if (finisher == null) return sets
        val work = sets.indices.filter { sets[it].kind == SetKind.WORK }
        val n = Math.min(finisher.sets, work.size - 1)
        if (n < 1) return sets
        val before = last.filter { it.technique == finisher.technique }
        val out = sets.toMutableList()
        work.takeLast(n).forEachIndexed { k, i ->
            val prev = out[i - 1]
            val drop = finisher.technique == Technique.DROP
            out[i] = out[i].copy(
                technique = finisher.technique,
                weight = before.getOrNull(k)?.let { Load.nearest(it.weight, stack) } ?: if (drop) dropWeight(name, prev.weight, stack) else prev.weight,
                reps = before.getOrNull(k)?.reps ?: if (drop) prev.reps else Math.max(2, Math.round(prev.reps * 0.4).toInt()),
            )
        }
        return out
    }

    /** Marca as séries de trabalho normais que o plano leva até a falha. */
    fun toFailure(sets: List<TrainingSet>, plan: FailurePlan?): List<TrainingSet> {
        val plain = sets.indices.filter { sets[it].kind == SetKind.WORK && sets[it].technique == null }
        val picked = when (plan) {
            null -> return sets
            FailurePlan.Last -> plain.takeLast(1)
            FailurePlan.All -> plain
            is FailurePlan.Chosen -> plan.positions.mapNotNull { plain.getOrNull(it - 1) }
        }.toSet()
        return sets.mapIndexed { i, s -> if (i in picked) s.copy(failure = true, amrap = true) else s }
    }
}
