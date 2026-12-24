package com.treinopersonalizado.core.records

import java.text.Normalizer
import java.util.Locale

/** A chave de um exercício pelo nome, igual a `normalizeExerciseName` e `isAssisted` do TypeScript. */
object ExerciseName {
    // os espaços que o JavaScript conhece; o \s daqui muda entre o computador e o Android
    private const val SPACE = "[\\t\\n\\u000B\\f\\r \\u00A0\\u1680\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000\\uFEFF]+"
    private val spaces = Regex(SPACE)
    private val edges = Regex("^$SPACE|$SPACE$")
    private val accents = Regex("[\\u0300-\\u036F]")

    /** Sem espaço nas pontas e com um só entre as palavras. */
    fun squeeze(text: String): String = text.replace(edges, "").replace(spaces, " ")

    fun key(name: String): String =
        Normalizer.normalize(name.replace(edges, "").lowercase(Locale.ROOT), Normalizer.Form.NFD).replace(accents, "").replace(spaces, " ")

    /** Barra ou paralela com ajuda: os quilos anotados são assistência, não carga. */
    fun assisted(key: String): Boolean = "assistid" in key || "gravitron" in key

    /** Identidade do movimento. O nome já traz variação e equipamento ("(Máquina)"); nomes diferentes nunca são unidos. */
    fun movementId(key: String): String = "mov:$key"
}
