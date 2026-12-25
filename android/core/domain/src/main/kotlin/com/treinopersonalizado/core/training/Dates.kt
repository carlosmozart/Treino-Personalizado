package com.treinopersonalizado.core.training

import java.util.TimeZone

enum class WeekStart(val wire: String, internal val before: Int) { MONDAY("seg", 0), SUNDAY("dom", 1), SATURDAY("sab", 2) }

/**
 * Datas locais "AAAA-MM-DD". Depois de gravada, a data é só o dia do calendário: as contas daqui não
 * passam por fuso nem por horário de verão. O fuso entra uma vez, ao dizer que dia é agora ([keyAt]).
 * Sem java.time, que falta no Android 7.
 */
object Dates {
    private const val DAY_MS = 86_400_000L

    /** Dias desde 01/01/1970. */
    fun toEpochDay(key: String): Long {
        require(key.length == 10 && key[4] == '-' && key[7] == '-') { "data inválida" }
        val y = key.substring(0, 4).toLong()
        val m = key.substring(5, 7).toInt()
        val d = key.substring(8, 10).toInt()
        require(m in 1..12 && d in 1..31) { "data inválida" }
        // calendário gregoriano com o ano começando em março: o dia extra fica no fim
        val shifted = if (m <= 2) y - 1 else y
        val era = Math.floorDiv(shifted, 400L)
        val yearOfEra = shifted - era * 400
        val dayOfYear = (153 * (m + (if (m > 2) -3 else 9)) + 2) / 5 + d - 1
        return era * 146_097 + yearOfEra * 365 + yearOfEra / 4 - yearOfEra / 100 + dayOfYear - 719_468
    }

    fun fromEpochDay(day: Long): String {
        val z = day + 719_468
        val era = Math.floorDiv(z, 146_097L)
        val dayOfEra = z - era * 146_097
        val yearOfEra = (dayOfEra - dayOfEra / 1460 + dayOfEra / 36_524 - dayOfEra / 146_096) / 365
        val dayOfYear = dayOfEra - (365 * yearOfEra + yearOfEra / 4 - yearOfEra / 100)
        val mp = (5 * dayOfYear + 2) / 153
        val d = dayOfYear - (153 * mp + 2) / 5 + 1
        val m = if (mp < 10) mp + 3 else mp - 9
        val y = yearOfEra + era * 400 + (if (m <= 2) 1 else 0)
        return "${y.toString().padStart(4, '0')}-${m.toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}"
    }

    private val iso = Regex("(\\d{4}-\\d{2}-\\d{2})T(\\d{2}):(\\d{2})(?::(\\d{2})(?:\\.(\\d{1,9}))?)?(Z|[+-]\\d{2}:\\d{2})?")

    /** Um instante ISO 8601 em milissegundos; sem fuso escrito, é a hora local. Nulo se não der para ler. */
    fun instant(text: String, zone: TimeZone): Long? {
        val (date, h, m, s, fraction, offset) = iso.matchEntire(text)?.destructured ?: return null
        val day = runCatching { toEpochDay(date) }.getOrNull() ?: return null
        val local = day * DAY_MS + h.toInt() * 3_600_000L + m.toInt() * 60_000L + (s.ifEmpty { "0" }).toInt() * 1000L + fraction.padEnd(3, '0').take(3).toInt()
        return when {
            offset.isEmpty() -> fromLocal(local, zone)
            offset == "Z" -> local
            else -> (offset.substring(1, 3).toInt() * 60 + offset.substring(4, 6).toInt()).let { local - (if (offset[0] == '-') -it else it) * 60_000L }
        }
    }

    /** Na hora que se repete ou que não existe (horário de verão), vale o fuso de antes da mudança, como no JavaScript. */
    private fun fromLocal(local: Long, zone: TimeZone): Long {
        val before = zone.getOffset(local - DAY_MS)
        val after = zone.getOffset(local + DAY_MS)
        return local - if (zone.getOffset(local - before) != before && zone.getOffset(local - after) == after) after else before
    }

    /** O instante de uma hora do dia, no fuso dado. */
    fun at(key: String, hour: Int, zone: TimeZone, minute: Int = 0): Long = fromLocal(toEpochDay(key) * DAY_MS + hour * 3_600_000L + minute * 60_000L, zone)

    /** O dia existe no calendário ("2026-02-30" tem o formato certo e não existe)? */
    fun exists(key: String): Boolean = runCatching { fromEpochDay(toEpochDay(key)) == key }.getOrDefault(false)

    /** "2026-10-15T13:00:00.000Z", como o app grava. */
    fun iso(epochMs: Long): String {
        val ms = Math.floorMod(epochMs, DAY_MS)
        fun two(n: Long) = n.toString().padStart(2, '0')
        return "${fromEpochDay(Math.floorDiv(epochMs, DAY_MS))}T${two(ms / 3_600_000)}:${two(ms / 60_000 % 60)}:${two(ms / 1000 % 60)}.${(ms % 1000).toString().padStart(3, '0')}Z"
    }

    private fun minuteOfDay(epochMs: Long, zone: TimeZone): Int = (Math.floorMod(epochMs + zone.getOffset(epochMs), DAY_MS) / 60_000).toInt()
    fun hourAt(epochMs: Long, zone: TimeZone): Int = minuteOfDay(epochMs, zone) / 60

    /** "AAAA-MM-DD HH:MM" local. */
    fun minuteAt(epochMs: Long, zone: TimeZone): String =
        minuteOfDay(epochMs, zone).let { "${keyAt(epochMs, zone)} ${(it / 60).toString().padStart(2, '0')}:${(it % 60).toString().padStart(2, '0')}" }

    /** O dia local de um instante. */
    fun keyAt(epochMs: Long, zone: TimeZone): String = fromEpochDay(Math.floorDiv(epochMs + zone.getOffset(epochMs), DAY_MS))

    fun addDays(key: String, days: Int): String = fromEpochDay(toEpochDay(key) + days)
    fun between(from: String, to: String): Int = (toEpochDay(to) - toEpochDay(from)).toInt()

    /** 0 = segunda … 6 = domingo (01/01/1970 foi quinta). */
    fun weekday(key: String): Int = Math.floorMod(toEpochDay(key) + 3, 7L).toInt()

    fun weekStart(key: String, start: WeekStart = WeekStart.MONDAY): String =
        addDays(key, -((weekday(key) + start.before) % 7))

    internal fun dayMonth(key: String) = "${key.substring(8, 10)}/${key.substring(5, 7)}"
}
