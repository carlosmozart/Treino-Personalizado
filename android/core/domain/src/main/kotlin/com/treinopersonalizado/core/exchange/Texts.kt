package com.treinopersonalizado.core.exchange

import com.treinopersonalizado.core.training.Mode
import com.treinopersonalizado.core.training.Weekday

/** Os espaços que o JavaScript conhece; o `\s` e o `trim` daqui mudam entre o computador e o Android. */
internal const val SPACE = "[\\t\\n\\u000B\\f\\r \\u00A0\\u1680\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000\\uFEFF]"
private val edges = Regex("^$SPACE+|$SPACE+$")

internal fun String.clean(): String = replace(edges, "")

/** Textos livres de um arquivo: no máximo `max` letras; o que não é texto vira "". */
internal fun text(v: Any?, max: Int): String = (v as? String)?.take(max).orEmpty()

@Suppress("UNCHECKED_CAST")
internal fun tree(v: Any?): Tree? = v as? Map<String, Any?>
internal fun weekday(v: Any?): Weekday? = Weekday.entries.find { it.wire == v }
internal fun modeOf(v: Any?): Mode? = Mode.entries.find { it.wire == v }

/** O número escrito como texto ("42,5"); nulo se não for um. */
internal fun numberOf(text: String): Double? = text.clean().replaceFirst(',', '.').let { if (plainNumber.matches(it)) it.toDouble().takeIf { n -> n.isFinite() } else null }

/** O número escrito num arquivo de outro aplicativo; o que não é número vale 0. */
internal fun loose(text: String?): Double = numberOf(text.orEmpty()) ?: 0.0

private val plainNumber = Regex("[+-]?(?:[0-9]+\\.?[0-9]*|\\.[0-9]+)(?:[eE][+-]?[0-9]+)?")

/** Só os campos com valor, na ordem dada. */
internal fun treeOf(vararg fields: Pair<String, Any?>): Tree = fields.filter { it.second != null }.toMap()
