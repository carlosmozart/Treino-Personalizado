package com.treinopersonalizado.core.training

import com.treinopersonalizado.core.records.ExerciseName

enum class LoadKind { EXTERNAL, ASSISTANCE, ADDED, BODY }
enum class Intent { HARDER, EASIER, SAME }

/** `delta` é o peso final menos o de partida: −5 no assistido é evoluir. `limit`: pedia mudar e não há para onde. */
data class FittedLoad(val weight: Double, val delta: Double, val limit: Boolean)

/** O que os quilos de um exercício querem dizer, e como uma intenção vira um peso que o equipamento tem. */
object Load {
    private val machine = Regex("maquina|polia|cabo|halter|barra\\)|anilha|mesa|cadeira|leg press|smith")
    private val body = Regex("flexao de braco|barra fixa|pull-?up|chin-?up|paralela|mergulho|dips|abdominal|prancha|burpee|polichinelo|afundo|agachamento (livre )?sem peso|peso do corpo|elevacao pelvica|roda abdominal|ponte|super-?homem|remada invertida")

    /** Só com o peso do corpo, pelo nome. Carga zero sozinha não basta: pode ser máquina sem a carga anotada. */
    fun isBodyweight(name: String): Boolean {
        val n = ExerciseName.key(name)
        return !(machine.containsMatchIn(n) && "barra fixa" !in n) && body.containsMatchIn(n)
    }

    fun isAssisted(name: String): Boolean = ExerciseName.assisted(ExerciseName.key(name))

    fun kind(name: String, weight: Double): LoadKind = when {
        isAssisted(name) -> if (weight > 0) LoadKind.ASSISTANCE else LoadKind.BODY
        isBodyweight(name) -> if (weight > 0) LoadKind.ADDED else LoadKind.BODY
        else -> LoadKind.EXTERNAL
    }

    fun text(name: String, weight: Double): String = if (kind(name, weight) == LoadKind.ASSISTANCE) "${kg(weight)} de ajuda" else kg(weight)

    /** A primeira vale mais? Por tempo decidem os segundos; senão a carga (no assistido, menos ajuda). O outro número desempata. */
    fun beats(a: TrainingSet, b: TrainingSet, name: String, mode: Mode): Boolean = when {
        mode == Mode.TIME -> if (a.reps != b.reps) a.reps > b.reps else a.weight > b.weight
        a.weight != b.weight -> if (isAssisted(name)) a.weight < b.weight else a.weight > b.weight
        else -> a.reps > b.reps
    }

    /** Uma fração mais leve (0,1 = 10%): menos carga ou, no assistido, mais ajuda. */
    fun easier(name: String, weight: Double, fraction: Double): Double = weight * (if (isAssisted(name)) 1 + fraction else 1 - fraction)

    /** O peso da pilha mais perto; no empate, o que vem antes. Sem pilha, o próprio peso. */
    fun nearest(weight: Double, stack: List<Double>?): Double {
        if (stack.isNullOrEmpty()) return weight
        return stack.reduce { best, w -> if (Math.abs(w - weight) < Math.abs(best - weight)) w else best }
    }

    /**
     * Sem pilha vale o pedido. Com ela, [Intent.HARDER] é sempre o próximo degrau difícil;
     * [Intent.EASIER], o que chega ao pedido (ou o mais leve que houver); [Intent.SAME], o mais perto.
     */
    fun fit(name: String, from: Double, target: Double, intent: Intent, stack: List<Double>?): FittedLoad {
        fun done(weight: Double) = FittedLoad(weight, roundKg(weight - from), intent != Intent.SAME && weight == from)
        if (stack.isNullOrEmpty()) return done(roundKg(Math.max(0.0, target)))
        if (intent == Intent.SAME) return done(nearest(target, stack))
        // no sentido em que os quilos andam: para cima ao carregar mais ou ao pedir mais ajuda
        val up = (intent == Intent.HARDER) != isAssisted(name)
        val ahead = (if (up) stack.sorted() else stack.sortedDescending()).filter { if (up) it > from + EPS else it < from - EPS }
        if (ahead.isEmpty()) return done(from)
        if (intent == Intent.HARDER) return done(ahead.first())
        return done(ahead.firstOrNull { if (up) it >= target - EPS else it <= target + EPS } ?: ahead.last())
    }

    internal const val EPS = 1e-9
}
