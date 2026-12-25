package com.treinopersonalizado.core.exchange

import com.treinopersonalizado.core.training.Dates
import com.treinopersonalizado.core.training.Mode
import com.treinopersonalizado.core.training.SetKind
import com.treinopersonalizado.core.training.Workout
import java.util.TimeZone

/** Planilhas: ler a de outro aplicativo e escrever o histórico, no formato que o Excel em português abre direto. */
object Csv {
    private const val BOM = "\uFEFF"

    /** Aspas, aspas dobradas e quebra de linha dentro delas; o separador é adivinhado pela primeira linha. */
    fun parse(text: String): List<List<String>> {
        val clean = text.removePrefix(BOM)
        val first = clean.substringBefore('\n')
        val separator = if (first.count { it == ';' } > first.count { it == ',' }) ';' else ','
        val rows = mutableListOf<List<String>>()
        var row = mutableListOf<String>()
        val cell = StringBuilder()
        fun endCell() { row += cell.toString(); cell.setLength(0) }
        fun endRow() {
            endCell()
            if (row.any { it.clean().isNotEmpty() }) rows += row
            row = mutableListOf()
        }
        var quoted = false
        var i = 0
        while (i < clean.length) {
            val c = clean[i]
            when {
                c == '"' && quoted && clean.getOrNull(i + 1) == '"' -> { cell.append('"'); i++ }
                c == '"' -> quoted = !quoted
                quoted -> cell.append(c)
                c == separator -> endCell()
                c == '\n' || c == '\r' -> { if (c == '\r' && clean.getOrNull(i + 1) == '\n') i++; endRow() }
                else -> cell.append(c)
            }
            i++
        }
        endRow()
        return rows
    }

    private val header = listOf(
        "Data", "Treino", "Exercício", "Série", "Tipo", "Repetições", "Segundos", "Carga (kg)", "Por lado", "Até a falha", "Minutos", "Km", "Deload", "Nota", "Nota da série", "Nível", "Hora", "Técnica", "RPE",
    )

    /** O histórico, uma linha por série. */
    fun history(workouts: List<Workout>, zone: TimeZone): String {
        val rows = mutableListOf(header)
        for (w in workouts.sortedWith(compareBy({ it.date }, { it.startedAt.orEmpty() }))) {
            val base = listOf(w.date.split("-").reversed().joinToString("/"), w.dayName?.clean()?.ifEmpty { null } ?: "Treino")
            for (e in w.entries) {
                val note = e.note?.clean().orEmpty()
                if (e.mode == Mode.CARDIO) {
                    rows += base + listOf(e.name, "", "Cardio", "", "", "", "", "", number(e.cardio?.minutes), number(e.cardio?.km?.takeIf { it != 0.0 }), yes(w.deload), note, "", number(e.cardio?.level), "", "", "")
                } else e.sets.forEachIndexed { i, s ->
                    rows += base + listOf(
                        e.name, "${i + 1}", if (s.kind == SetKind.WARMUP) "Aquecimento" else "Trabalho", if (e.mode == Mode.REPS) "${s.reps}" else "", if (e.mode == Mode.TIME) "${s.reps}" else "", number(s.weight),
                        yes(e.perSide), yes(s.failure), "", "", yes(w.deload), if (i == 0) note else "", s.note?.clean().orEmpty(), "",
                        s.at?.let { Dates.instant(it, zone) }?.let { Dates.minuteAt(it, zone).takeLast(5) }.orEmpty(), s.technique?.label.orEmpty(), number(s.rpe),
                    )
                }
            }
        }
        return BOM + rows.joinToString("") { row -> row.joinToString(";", postfix = "\r\n", transform = ::cell) }
    }

    private fun number(n: Number?) = if (n == null) "" else Json.text(Math.round(n.toDouble() * 100) / 100.0).replace('.', ',')
    private fun yes(b: Boolean) = if (b) "sim" else ""
    private fun cell(v: String) = if (v.any { it in ";\"\r\n" }) "\"${v.replace("\"", "\"\"")}\"" else v
}
