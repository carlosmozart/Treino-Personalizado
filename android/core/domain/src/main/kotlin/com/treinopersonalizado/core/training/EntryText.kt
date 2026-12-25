package com.treinopersonalizado.core.training

/** O resumo curto de um exercício feito: "3x10 · 40kg", "12/10/8 · 50-40kg", "25min · 3km". */
object EntryText {
    fun of(e: Entry): String {
        if (e.mode == Mode.CARDIO) return e.cardio?.let { c -> "${comma(c.minutes)}min${if (c.km != 0.0) " · ${comma(c.km)}km" else ""}${c.level?.takeIf { it != 0 }?.let { " · nível $it" }.orEmpty()}" } ?: "--"
        val sets = Metrics.workSets(e).ifEmpty { return "--" }
        val reps = sets.map { it.reps }
        val weights = sets.map { it.weight }
        val least = weights.min()
        val most = weights.max()
        return buildString {
            append(if (reps.distinct().size == 1) "${sets.size}x${reps[0]}" else reps.joinToString("/"))
            if (e.mode == Mode.TIME) append("s")
            if (e.perSide) append(" por lado")
            append(" · ${if (least == most) comma(most) else "${comma(most)}-${comma(least)}"}kg")
            if (most > 0 && Load.isAssisted(e.name)) append(" de ajuda")
            if (sets.any { it.failure }) append(" · até a falha")
            for (t in Technique.entries) if (sets.any { it.technique == t }) append(" · ${t.label}")
            // registro antigo: identificado, para não fingir precisão
            if (e.aggregated) append(" (registro antigo)")
        }
    }
}
