package com.treinopersonalizado.core.training

import java.util.TimeZone

data class SessionProgress(val exercisesDone: Int, val exercises: Int, val setsDone: Int, val sets: Int, /** Todos os obrigatórios feitos. */ val complete: Boolean)

/** Depois de marcar uma série: quanto descansar e, no meio de um superset, para onde ir. */
data class NextStep(val seconds: Int, val goTo: Int?)
enum class Forgotten(val wire: String) { NO("ok"), ASK("ask"), FINISH("finish") }

/** O andamento do treino: descanso, supersets, pausa, esquecimento e o que vai para o histórico. */
class SessionFlow(private val zone: TimeZone) {
    private fun ms(iso: String) = Dates.instant(iso, zone) ?: 0L

    // ---------- relógio ----------

    fun pause(s: ActiveSession, now: Long) = if (s.pausedAt != null || s.backdatedMin != null) s else s.copy(pausedAt = Dates.iso(now))

    private fun pausedNow(s: ActiveSession, now: Long) = (s.pausedMs ?: 0) + (s.pausedAt?.let { Math.max(0, now - ms(it)) } ?: 0)
    fun resume(s: ActiveSession, now: Long) = if (s.pausedAt == null) s else s.copy(pausedAt = null, pausedMs = pausedNow(s, now), lastActivityAt = Dates.iso(now))

    /** Tempo de treino, sem as pausas. */
    fun activeMs(s: ActiveSession, now: Long): Long = Math.max(0, now - ms(s.startedAt) - pausedNow(s, now))

    fun startFromPreview(s: ActiveSession, now: Long) = if (!s.preview) s else s.copy(preview = false, startedAt = Dates.iso(now), lastActivityAt = Dates.iso(now))

    private fun lastActivity(s: ActiveSession) = ms(s.lastActivityAt ?: s.startedAt)
    private fun touched(ex: SessionExercise) = ex.sets.any { it.done } || ex.cardio?.done == true

    /** Pergunta depois de `minutes` parado e, cinco minutos depois sem resposta, encerra se há o que salvar. */
    fun forgotten(s: ActiveSession, now: Long, minutes: Int): Forgotten {
        if (minutes <= 0 || s.pausedAt != null || s.backdatedMin != null || s.preview) return Forgotten.NO
        val idle = now - lastActivity(s)
        if (idle < minutes * MINUTE) return Forgotten.NO
        return if (idle >= (minutes + 5) * MINUTE && s.exercises.any(::touched)) Forgotten.FINISH else Forgotten.ASK
    }

    /** Quando o esquecido acabou de verdade: a última mexida mais um descanso. */
    fun forgottenEnd(s: ActiveSession, restSeconds: Int, now: Long): Long = Math.min(now, lastActivity(s) + Math.max(0, restSeconds) * 1000L)

    // ---------- histórico ----------

    /** Só o que foi feito; nulo se nada foi marcado. */
    fun toWorkout(s: ActiveSession, now: Long): Workout? {
        val planned = s.planId.isNotEmpty()
        val entries = s.exercises.mapNotNull { ex ->
            val added = planned && ex.slotId.startsWith(SessionStart.EXTRA)
            val linked = planned && ex.slotId.isNotEmpty() && !added
            val base = Entry(
                ex.name, ex.mode, emptyList(), ex.key, note = ex.note.trim().ifEmpty { null }, slot = ex.slotId.takeIf { linked },
                slotDay = ex.fromDay?.takeIf { linked && (it != s.day || ex.fromPlan != null) }, slotPlan = ex.fromPlan?.takeIf { linked && it != s.planId },
            )
            if (ex.mode == Mode.CARDIO) return@mapNotNull ex.cardio?.takeIf { it.done }?.let { base.copy(cardio = Cardio(it.minutes, it.km, it.level)) }
            val sets = ex.sets.filter { it.done }.map { it.copy(done = false, auto = false, rest = null, amrap = it.failure && it.amrap, backoff = it.backoff && it.kind == SetKind.WORK) }
            if (sets.isEmpty()) null else base.copy(sets = sets, perSide = ex.open.perSide, added = added)
        }
        if (entries.isEmpty()) return null
        val minutes = s.backdatedMin?.toLong() ?: Math.round(activeMs(s, now) / MINUTE.toDouble())
        return Workout(
            s.id, s.date, entries, s.startedAt, Dates.iso(if (s.backdatedMin != null) ms(s.startedAt) + minutes * MINUTE else now), s.planId, s.day, light = s.light,
            form = s.form?.takeIf { it != DailyForm() },
            // sessão esquecida aberta não registra uma duração absurda
            durationMin = minutes.takeIf { it in 1..300 }?.toDouble(), dayName = s.dayName, autoFinished = s.autoFinished,
            // o de um dia juntado que ficou sem fazer não vira sobra do próximo treino
            skipped = if (planned) s.exercises.filter { it.fromDay == null && !it.optional && !touched(it) }.map { it.name } else emptyList(),
        )
    }

    companion object {
        private const val MINUTE = 60_000L
        private const val REST_PAUSE_SECONDS = 15

        fun progress(s: ActiveSession): SessionProgress {
            val required = s.exercises.filter { !it.optional }
            return SessionProgress(s.exercises.count { it.done }, s.exercises.size, s.exercises.sumOf { e -> e.sets.count { it.done } }, s.exercises.sumOf { it.sets.size }, required.isNotEmpty() && required.all { it.done })
        }

        /** O próximo por fazer depois de `from`, dando a volta. */
        fun nextOpen(list: List<SessionExercise>, from: Int): Int? = (1 until list.size).map { (from + it) % list.size }.firstOrNull { !list[it].done }

        /** Os seguidos com a mesma marca em volta de `index`. */
        fun superset(marks: List<String?>, index: Int): IntRange? {
            val mark = marks.getOrNull(index)?.ifEmpty { null } ?: return null
            var start = index
            var end = index
            while (start > 0 && marks[start - 1] == mark) start--
            while (end < marks.lastIndex && marks[end + 1] == mark) end++
            return if (end > start) start..end else null
        }

        private fun block(s: ActiveSession, index: Int) = superset(s.exercises.map { it.superset }, index)

        /** O descanso da série, o da técnica que vem a seguir, o do aquecimento ou o do exercício, nesta ordem. */
        private fun restAfter(ex: SessionExercise, set: Int, settings: TrainingSettings): Int {
            ex.sets.getOrNull(set)?.rest?.let { return it }
            ex.sets.getOrNull(set + 1)?.technique?.let { return if (it == Technique.DROP) 0 else REST_PAUSE_SECONDS }
            val normal = ex.restSeconds ?: settings.restSeconds
            return if (ex.sets.getOrNull(set)?.kind == SetKind.WARMUP) settings.warmupRest ?: normal else normal
        }

        fun afterMark(s: ActiveSession, index: Int, set: Int, settings: TrainingSettings): NextStep {
            val ex = s.exercises.getOrNull(index) ?: return NextStep(0, null)
            val block = block(s, index)
            return if (block == null || index == block.last) NextStep(restAfter(ex, set, settings), null) else NextStep(ex.supersetRest ?: 0, index + 1)
        }

        /** Junta ao próximo (e ao bloco dele) ou, já juntos, separa ali. Recebe e devolve as marcas, para servir ao plano e ao treino. */
        fun toggleSuperset(marks: List<String?>, index: Int, fresh: String): List<String?> {
            if (index !in 0 until marks.lastIndex) return marks
            val cur = marks[index]?.ifEmpty { null }
            val next = marks[index + 1]?.ifEmpty { null }
            val out = marks.toMutableList()
            val joined = cur != null && cur == next
            val mark = if (joined) fresh else cur ?: next ?: fresh
            out[index] = if (joined) cur else mark
            var i = index + 1
            while (i <= marks.lastIndex && (i == index + 1 || (next != null && marks[i] == next))) out[i++] = mark
            // sozinho não é superset
            if (joined) for (j in listOf(index, index + 1)) if (superset(out, j) == null) out[j] = null
            return out
        }

        fun toggleSuperset(s: ActiveSession, index: Int, fresh: String): ActiveSession {
            val marks = toggleSuperset(s.exercises.map { it.superset }, index, fresh)
            return s.copy(exercises = s.exercises.mapIndexed { i, ex -> if (ex.superset == marks[i]) ex else ex.copy(superset = marks[i]) })
        }

        private fun describe(ex: SessionExercise): String? {
            if (ex.mode == Mode.CARDIO) return ex.cardio?.takeIf { !it.done }?.let { "${ex.name}, ${decimal(it.minutes)} min" }
            val set = ex.sets.firstOrNull { !it.done } ?: return null
            val what = when {
                ex.mode == Mode.TIME -> "${set.reps} s"
                set.weight > 0 -> "${Load.text(ex.name, set.weight)} × ${set.reps}"
                else -> "${set.reps} ${if (set.reps == 1) "repetição" else "repetições"}"
            }
            return "${ex.name}, $what${if (set.kind == SetKind.WARMUP) " (aquecimento)" else ""}"
        }

        /** A próxima série, a partir do exercício que disparou o descanso; no fim da rodada, do começo do bloco. */
        fun nextSet(s: ActiveSession, from: Int?): String? {
            val n = s.exercises.size
            if (n == 0) return null
            val at = from?.takeIf { it in 0 until n } ?: 0
            val block = block(s, at)
            val start = if (block == null) at else if (at == block.last) block.first else at + 1
            return (0 until n).firstNotNullOfOrNull { describe(s.exercises[(start + it) % n]) }
        }

        /** O texto do aviso de fim do descanso. */
        fun alarmText(s: ActiveSession?, from: Int?): String =
            if (s == null) "Bora para a próxima série!" else nextSet(s, from)?.let { "Próxima: $it" } ?: "Era a última série. Pode concluir o treino!"
    }
}
