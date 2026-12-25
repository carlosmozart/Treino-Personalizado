package com.treinopersonalizado.core.watch

import com.treinopersonalizado.core.training.Dates
import com.treinopersonalizado.core.training.Heart
import com.treinopersonalizado.core.training.Mode
import com.treinopersonalizado.core.training.Workout
import com.treinopersonalizado.core.training.comma
import com.treinopersonalizado.core.training.decimal
import com.treinopersonalizado.core.training.roundKg
import com.treinopersonalizado.core.training.Metrics
import java.util.TimeZone

data class Span(val start: Long, val end: Long) { val length get() = end - start }
/** Uma sessão de exercício do Health Connect; `type` é o número dele. */
data class WatchSession(val span: Span, val type: Int, val origin: String, val title: String? = null)
/** Onde procurar os batimentos de um treino. `watchMin`: veio da sessão de musculação do relógio. */
data class HeartTarget(val id: String, val span: Span, val watchMin: Int? = null)
data class WatchActivity(val id: String, val date: String, val kind: String, val minutes: Int, val note: String?, val start: Long)
data class KnownActivity(val id: String, val date: String, val kind: String)
/** O treino como o Health Connect o guarda. */
data class WatchWorkout(val id: String, val start: String, val end: String, val title: String, val notes: String) {
    /** Muda quando o treino muda, para gravar de novo. */
    val signature get() = "$start|$end|$title|$notes"
}
/** `keep`: a assinatura de tudo o que fica gravado, pela id do treino. */
data class WritePlan(val write: List<WatchWorkout>, val remove: List<String>, val keep: Map<String, String>)

/** O que o relógio grava no Health Connect e o que o app grava lá: só as contas, sem tocar no aparelho (watch.ts). */
object Watch {
    private const val MINUTE = 60_000L
    private const val HOUR = 60 * MINUTE
    private const val DAY = 24 * HOUR
    /** Com menos medidas que isso a média não diz nada. */
    private const val MIN_SAMPLES = 3
    /** O relógio sincroniza depois do treino: até quando ainda procurar. */
    const val HEART_DAYS = 7
    private const val LONGEST = 6 * HOUR
    private const val MAX_GAP = 2 * HOUR
    private const val WRITE_DAYS = 30
    private const val ACTIVITY_DAYS = 7
    /** Mais curta que isso é toque sem querer. */
    private const val MIN_ACTIVITY = 5
    private const val MAX_ACTIVITY = 600
    private const val OWN = "com.treinopersonalizado.app"
    /** Treino de força e levantamento de peso. */
    private val strength = setOf(70, 81)

    private fun minutes(ms: Long) = Math.round(ms / MINUTE.toDouble()).toInt()

    // ---------- batimentos ----------

    /** O começo e o fim de um treino; nulo sem hora de começo ou com uma duração impossível. */
    fun span(w: Workout, zone: TimeZone): Span? {
        val start = w.startedAt?.let { Dates.instant(it, zone) } ?: return null
        val end = w.endedAt?.let { Dates.instant(it, zone) } ?: w.durationMin?.takeIf { it != 0.0 }?.let { start + (it * MINUTE).toLong() } ?: return null
        return Span(start, end).takeIf { it.length in 1..LONGEST }
    }

    /** `samples`: instante e batimentos por minuto. */
    fun heart(samples: List<Pair<Long, Double>>, span: Span): Heart? {
        val bpm = samples.filter { (t, b) -> t in span.start..span.end && b > 25 && b < 250 }.map { Math.round(it.second).toInt() }
        return if (bpm.size < MIN_SAMPLES) null else Heart(Math.round(bpm.sum() / bpm.size.toDouble()).toInt(), bpm.max(), bpm.min(), bpm.size)
    }

    /** Pelo total do Health Connect, quando a leitura medida a medida não traz nada. */
    fun heart(count: Int, avg: Double?, max: Double?, min: Double?): Heart? {
        if (count < MIN_SAMPLES || avg == null || max == null || min == null) return null
        return Heart(Math.round(avg).toInt(), Math.round(max).toInt(), Math.round(min).toInt(), count)
    }

    private val origins = mapOf(
        "com.mi.health" to "Mi Fitness", "com.xiaomi.wearable" to "Mi Fitness", "com.xiaomi.hm.health" to "Zepp Life", "com.sec.android.app.shealth" to "Samsung Health",
        "com.google.android.apps.fitness" to "Google Fit", "com.huami.watch.hmwatchmanager" to "Zepp", "com.treinopersonalizado.app" to "este app", "com.treinopersonalizado.app.novo" to "este app",
    )

    /** O app que gravou um dado no Health Connect, pelo nome que a pessoa conhece. */
    fun originName(origin: String): String = origins[origin] ?: if (origin.startsWith("com.android.healthconnect")) "o próprio celular" else origin

    fun text(h: Heart): String = "${h.avg} bpm de média · ${h.max} máx.${h.watchMin?.takeIf { it != 0 }?.let { " · $it min no relógio" }.orEmpty()}"

    /**
     * A sessão de musculação do relógio que é este treino: a que cruza o horário dele ou fica mais perto, até 2 h,
     * no mesmo dia. Quem anota as séries no fim tem no app só alguns minutos; o relógio guarda o treino inteiro.
     */
    fun sessionFor(span: Span, sessions: List<WatchSession>, used: Set<WatchSession>, zone: TimeZone): WatchSession? {
        fun sameDay(a: Long, b: Long) = Dates.keyAt(a, zone) == Dates.keyAt(b, zone)
        fun overlap(s: Span) = Math.min(s.end, span.end) - Math.max(s.start, span.start)
        fun gap(s: Span) = if (overlap(s) > 0) 0 else Math.max(s.start - span.end, span.start - s.end)
        return sessions.filter { it !in used && !own(it) && it.type in strength && it.span.length in 1..LONGEST && (sameDay(it.span.start, span.start) || sameDay(it.span.end, span.end)) && gap(it.span) <= MAX_GAP }
            .minWithOrNull(compareBy({ gap(it.span) }, { -overlap(it.span) }))
    }

    /** Os treinos recentes que ainda esperam os batimentos, e os que os têm só pelo horário do app e agora têm sessão no relógio. */
    fun heartTargets(workouts: List<Workout>, sessions: List<WatchSession>, now: Long, zone: TimeZone): List<HeartTarget> {
        val recent = workouts.filter { it.source == "app" && !it.heartOff }.mapNotNull { w -> span(w, zone)?.let { w to it } }.filter { (_, s) -> s.end in now - HEART_DAYS * DAY..now }.sortedBy { it.second.start }
        val (done, open) = recent.partition { (w) -> (w.heart?.watchMin ?: 0) > 0 }
        val used = HashSet<WatchSession>()
        // a sessão de quem já tem os batimentos do relógio não vai para o outro treino do dia
        for ((_, span) in done) sessionFor(span, sessions, used, zone)?.let(used::add)
        return open.mapNotNull { (w, span) ->
            val s = sessionFor(span, sessions, used, zone)
            if (s != null) { used += s; HeartTarget(w.id, s.span, minutes(s.span.length)) } else if (w.heart == null) HeartTarget(w.id, span) else null
        }
    }

    fun needingHeart(workouts: List<Workout>, now: Long, zone: TimeZone): List<Workout> =
        workouts.filter { w -> w.heart == null && !w.heartOff && w.source == "app" && span(w, zone)?.let { it.end in now - HEART_DAYS * DAY..now } == true }

    /** Os batimentos não são deste treino (`off`), ou a pessoa quer que o app os procure de novo. */
    fun withoutHeart(w: Workout, off: Boolean): Workout = w.copy(heart = null, heartOff = off)

    // ---------- atividades ----------

    private val kinds = mapOf(
        56 to "corrida", 57 to "corrida", 79 to "caminhada", 8 to "bicicleta", 9 to "bicicleta", 64 to "futebol", 73 to "natacao", 74 to "natacao", 16 to "danca", 11 to "luta", 44 to "luta", 83 to "yoga", 71 to "alongamento",
    )
    private val names = mapOf(37 to "Trilha", 48 to "Pilates", 76 to "Tênis", 25 to "Elíptico", 53 to "Remo", 54 to "Remo", 68 to "Escada", 69 to "Escada", 36 to "HIIT", 13 to "Calistenia")
    const val OTHER = "outra"

    private fun own(s: WatchSession) = s.origin.startsWith(OWN)

    /**
     * As atividades do relógio que ainda não estão no app, para registrar com um toque. A id vem da sessão:
     * registrada aqui ou em outro aparelho, dispensada (`hidden`) ou apagada, não volta a ser oferecida.
     */
    fun activities(sessions: List<WatchSession>, known: List<KnownActivity>, hidden: Set<String>, now: Long, zone: TimeZone): List<WatchActivity> {
        val today = Dates.keyAt(now, zone)
        val days = Dates.addDays(today, -(ACTIVITY_DAYS - 1))..today
        return sessions.filter { !own(it) && it.type !in strength }.mapNotNull { s ->
            val kind = kinds[s.type]
            val note = if (kind != null) null else names[s.type] ?: s.title.orEmpty().trim().ifEmpty { "Atividade do relógio" }
            WatchActivity("relogio-${s.span.start}-${s.type}", Dates.keyAt(s.span.start, zone), kind ?: OTHER, minutes(s.span.length), note?.take(80), s.span.start).takeIf { a ->
                a.minutes in MIN_ACTIVITY..MAX_ACTIVITY && a.date in days && a.id !in hidden && known.none { it.id == a.id || kind != null && it.date == a.date && it.kind == kind }
            }
        }.distinctBy { it.id }.sortedByDescending { it.start }
    }

    // ---------- gravar o treino ----------

    /** O treino como sessão de musculação; nulo sem horário ou sem exercício. */
    fun workout(w: Workout, zone: TimeZone): WatchWorkout? {
        val span = span(w, zone)?.takeIf { w.entries.isNotEmpty() } ?: return null
        val notes = w.entries.joinToString("\n") { e ->
            val cardio = e.cardio?.takeIf { e.mode == Mode.CARDIO }
            val sets = Metrics.workSets(e)
            val top = sets.maxByOrNull { it.weight }
            when {
                cardio != null -> "${e.name}: ${comma(cardio.minutes)} min${if (cardio.km != 0.0) " · ${comma(cardio.km)} km" else ""}"
                top == null -> e.name
                else -> "${e.name}: ${sets.size} × ${top.reps}${if (top.weight > 0) " · ${decimal(roundKg(top.weight))} kg" else ""}"
            }
        }
        return WatchWorkout(w.id, Dates.iso(span.start), Dates.iso(span.end), w.dayName.orEmpty().trim().ifEmpty { "Musculação" }.take(100), notes.take(1000))
    }

    /** O que mudou desde a última gravação, e o que foi gravado e não tem mais por que ficar lá. */
    fun writePlan(workouts: List<Workout>, written: Map<String, String>, now: Long, zone: TimeZone): WritePlan {
        val since = Dates.keyAt(now - WRITE_DAYS * DAY, zone)
        val write = mutableListOf<WatchWorkout>()
        val keep = LinkedHashMap<String, String>()
        for (w in workouts) {
            val before = written[w.id]
            if (w.source != "app" || w.date < since) { if (!before.isNullOrEmpty()) keep[w.id] = before; continue }
            val h = workout(w, zone) ?: continue
            keep[w.id] = h.signature
            if (before != h.signature) write += h
        }
        return WritePlan(write, written.keys.filter { it !in keep }, keep)
    }
}
