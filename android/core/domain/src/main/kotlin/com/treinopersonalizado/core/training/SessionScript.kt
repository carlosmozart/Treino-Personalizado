package com.treinopersonalizado.core.training

import java.util.TimeZone

/** Um passo do roteiro: a ação e os argumentos (número, texto, sim ou não, mapa ou nulo). */
data class Action(val what: String, val args: List<Any?>)

data class PastDay(val date: String, val time: String, val minutes: Int)
data class SessionAsk(val plan: String, val day: Weekday, val now: Long, val actions: List<Action>, val free: Boolean = false, val past: PastDay? = null, val name: String? = null)

/**
 * O treino em andamento como um roteiro de ações, no formato de session-compare.ts. O contrato e o relatório
 * do celular comparam os textos que saem daqui com os da página.
 */
class SessionScript(private val data: TrainingData, private val zone: TimeZone, isCardio: (String) -> Boolean, private val readSet: (String) -> TrainingSet = { error("sem leitor de séries") }) {
    private val start = SessionStart(data, zone, isCardio)
    private val flow = SessionFlow(zone)
    private val settings = data.settings

    fun run(ask: SessionAsk): Map<String, Any>? {
        var now = ask.now
        val answers = mutableListOf<String>()
        var s = when {
            ask.free -> start.free(now, "s")
            ask.past != null -> start.past(ask.plan, ask.day, ask.past.date, ask.past.time, ask.past.minutes, "s", ask.name)
            else -> start.open(ask.plan, ask.day, now, "s", ask.name)
        } ?: return null
        ask.actions.forEachIndexed { step, (what, args) ->
            fun n(i: Int) = (args[i] as Number).toInt()
            fun kg(i: Int) = (args[i] as Number).toDouble()
            fun text(i: Int) = args[i] as String
            fun rest(i: Int) = (args[i] as Number?)?.toInt()
            val patch = args.lastOrNull() as? Map<*, *> ?: emptyMap<String, Any>()
            fun whole(key: String) = (patch[key] as Number?)?.toInt()
            fun real(key: String) = (patch[key] as Number?)?.toDouble()
            when (what) {
                "esperar" -> now += n(0) * 1000L
                "marcar" -> {
                    s = SessionEdit.toggle(s, n(0), n(1), now)
                    val next = SessionFlow.afterMark(s, n(0), n(1), settings)
                    answers += "${next.seconds} s${next.goTo?.let { " → $it" } ?: ""} · ${SessionFlow.alarmText(s, n(0))}"
                }
                "mudar" -> s = SessionEdit.update(s, n(0), n(1), whole("reps"), real("weight"), patch["kind"]?.let { k -> SetKind.entries.first { it.wire == k } })
                "travar" -> s = SessionEdit.lock(s, n(0), args[1] as Boolean)
                "descanso" -> s = SessionEdit.rest(s, n(0), rest(1))
                "descanso da serie" -> s = SessionEdit.setRest(s, n(0), n(1), rest(2))
                "mais serie" -> s = SessionEdit.add(s, n(0))
                "mais aquecimento" -> s = SessionEdit.addWarmup(s, n(0))
                "menos aquecimento" -> s = SessionEdit.removeWarmup(s, n(0))
                "tirar serie" -> s = SessionEdit.remove(s, n(0), n(1))
                "falha" -> s = SessionEdit.toggleFailure(s, n(0), n(1))
                "tecnica" -> s = SessionEdit.toggleTechnique(s, n(0), n(1), Technique.entries.first { it.wire == text(2) })
                "esforco" -> s = SessionEdit.effort(s, n(0), n(1), (args[2] as Number?)?.toDouble())
                "nota da serie" -> s = SessionEdit.setNote(s, n(0), n(1), text(2))
                "copiar serie" -> s = SessionEdit.duplicate(s, n(0), n(1))
                "devolver serie" -> s = SessionEdit.insert(s, n(0), n(1), readSet(text(2)))
                "concluir" -> s = SessionEdit.complete(s, n(0), args[1] as Boolean, now)
                "cardio" -> s = SessionEdit.cardio(s, n(0), real("minutes"), real("km"), patch["done"] as Boolean?, whole("level"))
                "nota" -> s = SessionEdit.note(s, n(0), text(1))
                "ajustar" -> s = SessionEdit.adjust(s, n(0), kg(1))
                "volta da pausa" -> s = SessionEdit.answerPause(s, n(0), kg(1))
                "trocar" -> s = start.swap(s, n(0), text(1))
                "acrescentar" -> s = start.add(s, text(0))
                "tirar exercicio" -> s = SessionEdit.removeExercise(s, n(0))
                "check-in" -> s = SessionEdit.form(s, DailyForm(whole("sono"), whole("energia"), whole("dor"), whole("estresse")))
                "leve" -> s = SessionEdit.lighten(s, LightKind.entries.first { it.wire == text(0) }, settings)
                "juntar" -> s = start.join(s, Weekday.entries.first { it.wire == text(0) }, args.getOrNull(1) as String? ?: s.planId)
                "sobras" -> s = start.leftovers(s, args.map { it as String })
                "superset" -> s = SessionFlow.toggleSuperset(s, n(0), "novo-$step")
                "pausar" -> s = flow.pause(s, now)
                "continuar" -> s = flow.resume(s, now)
                "previa" -> s = s.copy(preview = true)
                "comecar" -> s = flow.startFromPreview(s, now)
                "mexer" -> s = s.copy(lastActivityAt = Dates.iso(now))
                "esquecido" -> answers += "${flow.forgotten(s, now, n(0)).wire} ${Dates.iso(flow.forgottenEnd(s, settings.restSeconds, now))}"
                "proximo" -> answers += "${SessionFlow.nextOpen(s.exercises, n(0)) ?: "-"} · ${SessionFlow.nextSet(s, n(0)) ?: "-"}"
                "reabrir", "repetir" -> {
                    val w = flow.toWorkout(s, now)
                    now += n(0) * 1000L
                    if (w != null && what == "reabrir") {
                        answers += if (SessionStart.canReopen(w.copy(autoFinished = true), Moment(now, zone))) "dá para reabrir" else "já é histórico"
                        s = start.reopen(w, now) ?: s
                    } else if (w != null) s = start.repeat(w, now, "r") ?: s
                }
                else -> error("ação \"$what\"")
            }
        }
        return mapOf(
            "sessao" to session(s, now), "exercicios" to s.exercises.map(::exercise), "marcas" to s.exercises.map { marks(s, it) },
            "respostas" to answers, "treino" to (flow.toWorkout(s, now)?.let(::workout) ?: emptyList()),
        )
    }

    // ---------- textos ----------

    private fun number(n: Double) = if (n % 1.0 == 0.0) n.toLong().toString() else n.toString()
    private fun line(vararg parts: String?) = parts.filterNotNull().joinToString(" | ")
    private fun cardio(minutes: Double, km: Double, level: Int?) = "${number(minutes)} min ${number(km)} km${level?.let { " nível $it" } ?: ""}"
    private fun form(f: DailyForm) = "sono ${f.sleep ?: "-"} energia ${f.energy ?: "-"} dor ${f.soreness ?: "-"} estresse ${f.stress ?: "-"}"

    private fun session(s: ActiveSession, now: Long): String {
        val p = SessionFlow.progress(s)
        return line(
            "${s.id} ${s.date} ${s.startedAt}", "${s.planId.ifEmpty { "-" }} ${s.day.wire} ${s.dayName}",
            "${p.exercisesDone}/${p.exercises} exercícios ${p.setsDone}/${p.sets} séries${if (p.complete) " completo" else ""}", "${number(flow.activeMs(s, now) / 1000.0)} s",
            s.pausedAt?.let { "pausado $it" }, s.lastActivityAt?.let { "mexeu $it" }, s.light?.let { "leve ${it.wire}" }, s.form?.let(::form), s.joined.ifEmpty { null }?.let { "juntou ${it.joinToString(", ")}" },
        )
    }

    private fun set(s: TrainingSet) = listOfNotNull(write(s), "ok".takeIf { s.done }, s.at?.let { "@${it.substring(11, 19)}" }, s.rest?.let { "d$it" }, s.note?.let { "\"$it\"" }).joinToString(" ")

    private fun exercise(ex: SessionExercise) = line(
        "${ex.name} [${ex.slotId}] ${ex.mode.wire}", ex.sets.joinToString(" · ", transform = ::set), "opcional".takeIf { ex.optional }, ex.seconds?.takeIf { it != 0 }?.let { "$it s" }, ex.repHold?.let { "segura $it" },
        ex.cardio?.let { "${cardio(it.minutes, it.km, it.level)}${if (it.done) " ok" else ""}" }, ex.note.ifEmpty { null }?.let { "nota $it" }, ex.restSeconds?.let { "descanso $it" },
        "por lado".takeIf { ex.open.perSide }, ex.sideRestSeconds?.let { "entre lados $it" }, ex.tip?.let { "dica $it" }, ex.alternatives.ifEmpty { null }?.let { l -> "reservas ${l.joinToString(", ") { "${it.name} ${it.mode.wire}" }}" },
        ex.swappedFrom?.let { "no lugar de $it" }, ex.superset?.let { "superset $it" }, ex.supersetRest?.let { "pausa $it" },
        ex.fromDay?.let { "de ${ex.fromPlan?.let { p -> "$p " } ?: ""}${it.wire}" }, "travado".takeIf { ex.lockWeight }, ex.open.owned?.let { "${if (it.dumbbells) "halteres" else "pilha"} ${it.stack.joinToString(" ", transform = ::number)}" },
        ex.open.warmup?.let { "rampa ${it.bar?.let(::number) ?: "-"} ${number(it.step)}" },
        ex.open.decision?.let { "${it.kind.wire} ${it.reps}x${number(it.weight)}${it.pause?.let { p -> " volta ${p.days}" } ?: ""}: ${DecisionText.of(it)}" },
    )

    private fun workout(w: Workout): List<String> = listOf(
        line(
            "${w.date} ${w.startedAt} ${w.endedAt}", "${w.durationMin?.let(::number) ?: "-"} min", "${w.planId.orEmpty().ifEmpty { "-" }} ${w.day?.wire} ${w.dayName}",
            w.light?.let { "leve ${it.wire}" }, w.form?.let(::form), w.skipped.ifEmpty { null }?.let { "faltou ${it.joinToString(", ")}" },
        ),
    ) + w.entries.map { e ->
        line(
            "${e.name} ${e.mode.wire}", e.sets.joinToString(" · ", transform = ::set), e.cardio?.let { cardio(it.minutes, it.km, it.level) }, e.note?.let { "nota $it" }, "por lado".takeIf { e.perSide },
            "acrescentado".takeIf { e.added }, e.slot?.let { "slot $it" }, e.slotDay?.let { "dia ${it.wire}" }, e.slotPlan?.let { "plano $it" },
        )
    }

    /** Setas, troféus e o que falta para o próximo recorde. */
    private fun marks(s: ActiveSession, ex: SessionExercise): String {
        val now = Workout(s.id, s.date, emptyList(), s.startedAt, light = s.light)
        val trends = SetMarks.trends(SetMarks.previous(data.workouts, ex.key, now, ex.mode), ex.sets, ex.mode, Load.isAssisted(ex.name))
        val (trophies, after) = SetMarks.all(ex.sets, SetMarks.bests(data.workouts, ex.key, now), ex.mode)
        val arrows = trends.mapIndexed { i, t -> (listOf(when (t) { Trend.UP -> "↑"; Trend.DOWN -> "↓"; Trend.SAME -> "="; else -> "-" }) + trophies[i].map { it.wire }).joinToString("+") }
        return "${arrows.joinToString(" ")} | ${ex.sets.firstOrNull { it.kind == SetKind.WORK && !it.done }?.let { SetMarks.hint(it, after, ex.mode) } ?: "-"}"
    }

    companion object {
        /** "10x40 rpe8", igual ao `writeSet` da página. */
        fun write(s: TrainingSet): String {
            fun number(n: Double) = if (n % 1.0 == 0.0) n.toLong().toString() else n.toString()
            return listOfNotNull(
                "${s.reps}x${number(s.weight)}", "aq".takeIf { s.kind == SetKind.WARMUP }, "drop".takeIf { s.technique == Technique.DROP },
                "pausa".takeIf { s.technique == Technique.REST_PAUSE }, "backoff".takeIf { s.backoff },
                if (s.amrap) "plano" else "falha".takeIf { s.failure }, "auto".takeIf { s.auto }, s.rpe?.let { "rpe${number(it)}" },
            ).joinToString(" ")
        }
    }
}
