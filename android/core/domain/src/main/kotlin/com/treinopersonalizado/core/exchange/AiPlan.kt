package com.treinopersonalizado.core.exchange

import com.treinopersonalizado.core.training.Alternative
import com.treinopersonalizado.core.training.Mode
import com.treinopersonalizado.core.training.Plan
import com.treinopersonalizado.core.training.PlanDay
import com.treinopersonalizado.core.training.PlanExercise
import com.treinopersonalizado.core.training.Weekday
import java.util.Locale

/** `value`: repetições (numa faixa, o topo), segundos ou minutos, conforme o tipo. */
data class AiExercise(
    val name: String, val mode: Mode, val sets: Int, val value: Int, val weight: Double, val alternative: String,
    val least: Int? = null,
    /** Numa revisão, o porquê da mudança. */
    val reason: String? = null,
)

data class AiDay(val day: Weekday, val name: String, val focus: String, val exercises: List<AiExercise>)
data class AiPlan(val days: List<AiDay>, val warnings: List<String>)
data class AiPlanImport(val plan: Plan, val notes: List<String>, val exercises: Int, val days: Int)

/** O plano que a IA devolve entre [PLANO] e [FIM], no formato combinado no pedido (ai-plan.ts). */
object AiPlans {
    private const val EDGE = "[A-Za-z0-9_]"
    private const val MAX_EXERCISES = 10
    private val start = Regex("(?:[=\\[]|$SPACE)*(?<!$EDGE)PLANO(?!$EDGE)(?:[=\\]]|$SPACE)*")
    private val end = Regex("(?:[=\\[/]|$SPACE)*(?<!$EDGE)FIM(?!$EDGE)")
    // DIA e EX separam os registros, não a quebra de linha: há IAs que devolvem tudo numa linha só
    private val marker = Regex("(?:^|$SPACE)(DIA|EX)$SPACE*[|:-]$SPACE*", RegexOption.IGNORE_CASE)
    private val firstNumber = Regex("[0-9]+(?:[.,][0-9]+)?")
    private val range = Regex("^([0-9]+)$SPACE*(?:-|–|a|até)$SPACE*([0-9]+)", RegexOption.IGNORE_CASE)
    private val kinds = mapOf("forca" to Mode.REPS, "tempo" to Mode.TIME, "cardio" to Mode.CARDIO)

    /** Com mais de um bloco vale o maior: o pedido traz um exemplo curto, que pode vir colado junto. */
    fun parse(text: String): AiPlan? = start.findAll(text)
        .map { m -> text.substring(m.range.last + 1).let { rest -> end.find(rest)?.let { rest.substring(0, it.range.first) } ?: rest } }
        .map(::block).filter { it.days.isNotEmpty() }.toList().maxByOrNull { p -> p.days.sumOf { it.exercises.size } }

    fun block(text: String): AiPlan {
        val warnings = mutableListOf<String>()
        val days = mutableListOf<AiDay>()
        var current: AiDay? = null
        fun close() { current?.takeIf { it.exercises.isNotEmpty() }?.let(days::add) }
        val marks = marker.findAll(text).toList()
        marks.forEachIndexed { i, m ->
            val fields = text.substring(m.range.last + 1, marks.getOrNull(i + 1)?.range?.first ?: text.length).split("|").map { it.clean() }.dropLastWhile { it.isEmpty() }
            fun field(n: Int) = fields.getOrElse(n) { "" }
            if (m.groupValues[1].equals("DIA", ignoreCase = true)) {
                close()
                val day = weekday(field(0).uppercase(Locale.ROOT).take(3))
                if (day == null) warnings += "Dia não reconhecido: \"${field(0)}\" — ignorado."
                current = day?.let { AiDay(it, field(1), field(2), emptyList()) }
                return@forEachIndexed
            }
            val into = current
            when {
                into == null -> warnings += "\"${field(0)}\" veio antes de qualquer dia — ignorado."
                field(0).isEmpty() -> warnings += "Um exercício veio sem nome e foi ignorado."
                else -> current = into.copy(exercises = into.exercises + exercise(fields, warnings))
            }
        }
        close()
        return AiPlan(days, warnings)
    }

    private fun exercise(fields: List<String>, warnings: MutableList<String>): AiExercise {
        fun field(n: Int) = fields.getOrElse(n) { "" }
        val mode = kinds[field(1).ifEmpty { "forca" }.lowercase(Locale.ROOT)] ?: Mode.REPS.also {
            warnings += "Tipo desconhecido em \"${field(0)}\" (${field(1)}) — tratado como força."
        }
        // o primeiro número do campo: juntar todos os dígitos faria "30-45" virar 3045
        fun number(n: Int, default: Double, scale: Double = 1.0): Double {
            val v = firstNumber.find(field(n))?.value?.replace(',', '.')?.toDouble() ?: return default
            return (Math.floor(v * scale + 0.5) / scale).takeIf { it > 0 && it.isFinite() } ?: default
        }
        val (a, b) = (if (mode == Mode.REPS) range.find(field(3)) else null)?.destructured?.let { (a, b) -> a.toDouble().toInt() to b.toDouble().toInt() } ?: (0 to 0)
        val ranged = a > 0 && b > 0
        return AiExercise(
            field(0), mode, number(2, 3.0).toInt(), if (ranged) maxOf(a, b) else number(3, 10.0).toInt(), number(4, 0.0, 100.0), field(5),
            minOf(a, b).takeIf { ranged && a != b }, field(6).ifEmpty { null },
        )
    }

    /** O plano do app, com o que precisou ser adaptado. */
    fun plan(ai: AiPlan, id: String, name: String, today: String, isCardio: (String) -> Boolean, makeId: () -> String): AiPlanImport {
        // o mesmo dia duas vezes (dois treinos na segunda): um não pode apagar os exercícios do outro
        val days = ai.days.groupBy { it.day }.values.map { same -> same.first().copy(exercises = same.flatMap { it.exercises }) }
        val notes = mutableListOf<String>()
        val fixed = LinkedHashSet<String>()
        if (days.size < ai.days.size) notes += "Um dia da semana veio mais de uma vez: os exercícios foram juntados."
        var plan = Plan(id, Weekday.entries.associateWith { emptyList() }, name = name, description = "Plano montado com IA", createdAt = today, updatedAt = today)
        for (d in days) {
            val extra = d.exercises.size - MAX_EXERCISES
            if (extra > 0) notes += "${d.name.ifEmpty { d.day.wire }}: ${d.exercises.size} exercícios vieram, mas o app aceita $MAX_EXERCISES por dia. Os últimos $extra ficaram de fora."
            plan = plan.with(d.day, PlanDay(d.name.ifEmpty { "${d.day.full}: Treino" }, d.focus, exercises = d.exercises.take(MAX_EXERCISES).map { exercise(it, makeId(), isCardio, fixed) }))
        }
        val all = plan.days.values.flatten()
        val timed = all.count { it.mode == Mode.TIME }
        val cardios = all.count { it.mode == Mode.CARDIO }
        if (timed > 0) notes += "$timed ${if (timed > 1) "exercícios são contados" else "exercício é contado"} em segundos (prancha e parecidos)."
        if (cardios > 0) notes += "$cardios ${if (cardios > 1) "exercícios de cardio entraram marcados" else "exercício de cardio entrou marcado"} como opcional — não vai segurar a conclusão do treino nos dias em que você pular. Dá para mudar no editor."
        if (fixed.isNotEmpty()) notes += "Números fora do que o app aceita foram acertados em ${fixed.joinToString(", ")}."
        return AiPlanImport(plan, notes, all.size, days.size)
    }

    private fun exercise(e: AiExercise, id: String, isCardio: (String) -> Boolean, fixed: MutableSet<String>): PlanExercise {
        // os limites do arquivo de plano: um número absurdo da IA daria um plano que nem o backup aceita
        fun fit(v: Double, min: Int, max: Int) = v.coerceIn(min.toDouble(), max.toDouble()).also { if (it != v) fixed += e.name }
        fun fit(v: Int, min: Int, max: Int) = fit(v.toDouble(), min, max).toInt()
        val cardio = e.mode == Mode.CARDIO
        val reps = if (e.mode == Mode.REPS) fit(e.value, 1, 100) else 10
        return PlanExercise(
            id, e.name, if (cardio) 1 else fit(e.sets, 1, 20), reps, fit(e.weight, 0, 999), e.mode, minutes = if (cardio) fit(e.value, 1, 300).toDouble() else 20.0, optional = cardio,
            alternatives = if (e.alternative.isEmpty()) emptyList() else listOf(Alternative(e.alternative, if (isCardio(e.alternative)) Mode.CARDIO else Mode.REPS)),
            seconds = if (e.mode == Mode.TIME) fit(e.value, 5, 600) else null, repMin = e.least?.let { fit(it, 1, 100) }, repMax = reps.takeIf { e.least != null },
        )
    }
}
