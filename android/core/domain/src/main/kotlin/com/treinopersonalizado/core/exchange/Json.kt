package com.treinopersonalizado.core.exchange

/** Um objeto JSON já lido. Campo ausente e campo nulo são coisas diferentes. */
typealias Tree = Map<String, Any?>

class BadJson(message: String) : IllegalArgumentException(message)

/**
 * Leitor e escritor de JSON com as mesmas regras do JavaScript. Os arquivos vêm de fora: o org.json do
 * Android aceita texto sem aspas, vírgula sobrando e lixo no fim, e um backup estragado passaria por bom.
 */
object Json {
    private const val DEPTH = 500
    private val number = Regex("-?(?:0|[1-9][0-9]*)(?:\\.[0-9]+)?(?:[eE][+-]?[0-9]+)?")
    private val index = Regex("0|[1-9][0-9]{0,8}")

    fun parse(text: String): Any? = Reader(text).document()

    /** Como o JavaScript guarda: chaves que são números inteiros vêm antes, em ordem. */
    fun <T> ordered(map: Map<String, T>): Map<String, T> {
        val (whole, rest) = map.keys.partition(index::matches)
        return if (whole.isEmpty()) map else (whole.sortedBy { it.toInt() } + rest).associateWith { map.getValue(it) }
    }

    private class Reader(private val s: String) {
        private var i = 0

        fun document(): Any? {
            val v = value(0)
            space()
            if (i < s.length) fail()
            return v
        }

        private fun fail(): Nothing = throw BadJson("JSON inválido na posição $i")
        private fun space() { while (i < s.length && s[i] in " \t\r\n") i++ }
        private fun take(c: Char): Boolean {
            space()
            if (i >= s.length || s[i] != c) return false
            i++
            return true
        }

        private fun value(depth: Int): Any? {
            if (depth > DEPTH) fail()
            space()
            return when (s.getOrNull(i)) {
                '{' -> obj(depth)
                '[' -> list(depth)
                '"' -> string()
                't' -> word("true", true)
                'f' -> word("false", false)
                'n' -> word("null", null)
                else -> {
                    val m = number.find(s, i)?.takeIf { it.range.first == i } ?: fail()
                    i = m.range.last + 1
                    m.value.toDouble()
                }
            }
        }

        private fun word(text: String, value: Any?): Any? {
            if (!s.startsWith(text, i)) fail()
            i += text.length
            return value
        }

        private fun obj(depth: Int): Tree {
            i++
            val out = LinkedHashMap<String, Any?>()
            if (take('}')) return out
            do {
                space()
                if (s.getOrNull(i) != '"') fail()
                val key = string()
                if (!take(':')) fail()
                out[key] = value(depth + 1)
            } while (take(','))
            if (!take('}')) fail()
            return ordered(out)
        }

        private fun list(depth: Int): List<Any?> {
            i++
            val out = ArrayList<Any?>()
            if (take(']')) return out
            do out += value(depth + 1) while (take(','))
            if (!take(']')) fail()
            return out
        }

        private fun string(): String {
            i++
            val out = StringBuilder()
            while (true) {
                val c = s.getOrNull(i++) ?: fail()
                when {
                    c == '"' -> return out.toString()
                    c < ' ' -> fail()
                    c != '\\' -> out.append(c)
                    else -> when (val e = s.getOrNull(i++)) {
                        '"', '\\', '/' -> out.append(e)
                        'b' -> out.append('\b')
                        'f' -> out.append('\u000C')
                        'n' -> out.append('\n')
                        'r' -> out.append('\r')
                        't' -> out.append('\t')
                        'u' -> {
                            val hex = if (i + 4 <= s.length) s.substring(i, i + 4) else fail()
                            if (!hex.all { it in '0'..'9' || it in 'a'..'f' || it in 'A'..'F' }) fail()
                            out.append(hex.toInt(16).toChar())
                            i += 4
                        }
                        else -> fail()
                    }
                }
            }
        }
    }

    fun write(value: Any?): String = StringBuilder().also { write(value, it) }.toString()

    private fun write(value: Any?, out: StringBuilder) {
        when (value) {
            null -> out.append("null")
            is Boolean -> out.append(value)
            is Number -> out.append(text(value))
            is String -> quote(value, out)
            is Map<*, *> -> value.entries.joinTo(out, ",", "{", "}") { (k, v) -> "${write(k as String)}:${write(v)}" }
            is List<*> -> value.joinTo(out, ",", "[", "]") { write(it) }
            else -> error("sem forma em JSON: ${value::class.java.name}")
        }
    }

    /** O número como o JavaScript escreve: "40", "42.5". */
    fun text(n: Number): String {
        val d = n.toDouble()
        return if (d % 1.0 == 0.0 && Math.abs(d) < 1e15) d.toLong().toString() else d.toString()
    }

    private fun quote(s: String, out: StringBuilder) {
        out.append('"')
        s.forEachIndexed { i, c ->
            when {
                c == '"' || c == '\\' -> out.append('\\').append(c)
                c == '\n' -> out.append("\\n")
                c == '\r' -> out.append("\\r")
                c == '\t' -> out.append("\\t")
                // meio par solto (emoji cortado) estragaria o arquivo ao virar UTF-8
                c < ' ' || c.isHighSurrogate() && s.getOrNull(i + 1)?.isLowSurrogate() != true || c.isLowSurrogate() && s.getOrNull(i - 1)?.isHighSurrogate() != true ->
                    out.append("\\u").append(c.code.toString(16).padStart(4, '0'))
                else -> out.append(c)
            }
        }
        out.append('"')
    }
}
