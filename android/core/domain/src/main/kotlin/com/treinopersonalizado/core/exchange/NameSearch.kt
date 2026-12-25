package com.treinopersonalizado.core.exchange

import com.treinopersonalizado.core.records.ExerciseName

/** Os nomes que o app conhece: os da biblioteca, os próprios e os do histórico. As outras listas vão pela chave do nome. */
data class NamePool(val names: List<String>, val done: Set<String> = emptySet(), val favorites: Set<String> = emptySet(), val aliases: Map<String, List<String>> = emptyMap())

/** Busca de exercícios que aceita falta de acento, erro de digitação, plural e abreviação (search.ts). */
object NameSearch {
    private val short = mapOf("db" to "halteres", "hbc" to "halteres", "bb" to "barra", "sl" to "stiff", "rdl" to "stiff")
    /** Os muitos nomes de fazer um lado só viram "unilateral", para um achar o outro. */
    private val oneSide = Regex("(?<![a-z0-9])(?:(?:com |de )?(?:um|uma) (?:so )?(?:braco|perna|mao|lado)|unipodal|single(?: arm| leg)?|one(?: arm| leg)|1 (?:braco|perna))(?![a-z0-9])")
    private val other = Regex("[^a-z0-9 ]")
    private val gap = Regex(" +")

    private fun words(text: String) = ExerciseName.key(text).replace(other, " ").replace(gap, " ").replace(oneSide, "unilateral").split(" ").filter { it.isNotEmpty() }

    private fun singular(w: String): String {
        if (w.length <= 3) return w
        val nasal = if (w.endsWith("oes") || w.endsWith("aes")) w.dropLast(3) + "ao" else w
        return nasal.removeSuffix("es").removeSuffix("s")
    }

    private fun distance(a: String, b: String): Int {
        var row = IntArray(b.length + 1) { it }
        for ((i, c) in a.withIndex()) {
            val next = IntArray(b.length + 1)
            next[0] = i + 1
            for (j in 1..b.length) next[j] = minOf(row[j] + 1, next[j - 1] + 1, row[j - 1] + if (c == b[j - 1]) 0 else 1)
            row = next
        }
        return row[b.length]
    }

    /** 0 = igual, maior = pior; nulo = não casa. */
    private fun score(typed: String, word: String): Int? {
        val a = singular(short[typed] ?: typed)
        val b = singular(word)
        if (a == b) return 0
        if (b.startsWith(a)) return 1
        if (a.length < 4) return null
        val d = distance(a, b.take(a.length + 1))
        return if (d <= if (a.length >= 7) 2 else 1) 2 + d else null
    }

    /** Os melhores primeiro; todas as palavras digitadas precisam casar com o nome ou com um dos outros nomes dele. */
    fun find(query: String, pool: NamePool, limit: Int = 6): List<String> {
        val typed = words(query).ifEmpty { return emptyList() }
        val start = ExerciseName.key(query)
        return pool.names.mapIndexedNotNull { i, name ->
            val key = ExerciseName.key(name)
            val own = words(name)
            val match = (listOf(own) + pool.aliases[key].orEmpty().map(::words)).mapNotNull { form ->
                typed.map { q -> form.mapNotNull { score(q, it) }.minOrNull() }.let { found -> if (null in found) null else found.sumOf { it!! } }
            }.minOrNull() ?: return@mapIndexedNotNull null
            // já feitos e favoritos sobem entre os parecidos, mas um erro de digitação não passa um acerto
            val rank = match + (if (key.startsWith(start)) 0.0 else 0.5) - (if (key in pool.done) 0.75 else 0.0) - (if (key in pool.favorites) 0.9 else 0.0)
            name to rank * 100 + own.size + i / 1e4
        }.sortedBy { it.second }.take(limit).map { it.first }
    }

    /** O nome conhecido para o que foi digitado, ou nulo se nenhum serve. */
    fun resolve(typed: String, known: NamePool): String? {
        // o que a pessoa favoritou não muda o que ela escreveu
        val pool = known.copy(favorites = emptySet())
        val key = ExerciseName.key(typed)
        return pool.names.find { ExerciseName.key(it) == key } ?: find(typed, pool, 1).firstOrNull()
    }
}
