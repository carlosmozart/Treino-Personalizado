package com.treinopersonalizado.core.training

/**
 * KT14: arredondamentos e textos de número. O meio passo sobe (0,125 → 0,13; −0,5 → 0), como o
 * `Math.round` do JavaScript: `kotlin.math.round` leva ao par e daria outro peso.
 */
internal fun roundKg(n: Double): Double = Math.round(n * 100) / 100.0
internal fun round1(n: Double): Double = Math.round(n * 10) / 10.0

/** O número com vírgula e sem zeros à direita: "40", "42,5", "41,25". */
internal fun decimal(n: Double): String {
    val thousandths = Math.round(n * 1000)
    val abs = Math.abs(thousandths)
    val rest = (abs % 1000).toString().padStart(3, '0').trimEnd('0')
    return (if (thousandths < 0) "-" else "") + abs / 1000 + (if (rest.isEmpty()) "" else ",$rest")
}

/** O número como está, sem arredondar: "33,333". */
internal fun comma(n: Double): String = if (n % 1.0 == 0.0 && Math.abs(n) < 1e15) n.toLong().toString() else n.toString().replace('.', ',')

internal fun kg(n: Double): String = "${decimal(roundKg(n))} kg"
