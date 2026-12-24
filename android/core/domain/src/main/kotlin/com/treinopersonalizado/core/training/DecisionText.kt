package com.treinopersonalizado.core.training

/** O porquê da sugestão, em português. Só apresenta: nenhuma regra mora aqui. */
object DecisionText {
    fun of(d: Decision): String {
        val f = d.facts
        val held = when {
            f.body -> "Mantém ${f.goal} reps"
            f.held == f.from -> "Mantém ${Load.text(f.exercise, f.from)}"
            else -> "De ${Load.text(f.exercise, f.from)} para ${Load.text(f.exercise, f.held)}, o peso mais perto que existe"
        }
        val did = f.did.joinToString(" · ")
        val reached = "${f.goal} reps ${inSets(f)}"
        return when (d.reason) {
            Reason.FIRST -> ""
            Reason.RETURN_AFTER_PAUSE ->
                "${pause(f.days)}: abre com ${if (f.body) "${f.goal} reps" else Load.text(f.exercise, f.held)}. Confirme ou ajuste ${if (f.body) "as repetições" else "a carga"}."
            Reason.PAUSE_ANSWERED -> "${pause(f.days)}: você escolheu ${Load.text(f.exercise, d.weight)}."
            Reason.OTHER_RANGE -> "$held: a última vez foi em outra faixa de repetições ($did). Confira a carga."
            Reason.OLD_RECORD -> "$held: a última vez é um registro antigo, sem as séries."
            Reason.REACHED_WITH_FAILURE -> "$held: chegou a ${f.goal} reps, mas indo até a falha."
            Reason.REACHED_WITHOUT_RESERVE -> "$held: chegou a ${f.goal} reps, mas sem reserva (RIR 0)."
            Reason.MORE_LOAD -> "+${kg(f.delta)}: $reached${if (f.easy) " e ainda sobravam 3 ou mais (RIR 3+)" else ""}.${missed(f)}"
            Reason.LESS_ASSISTANCE -> "−${kg(-f.delta)} de ajuda: $reached.${missed(f)}"
            Reason.NO_ASSISTANCE -> "Sem ajuda: $reached. Agora é o peso do corpo.${missed(f)}"
            Reason.MORE_REPS -> "+1 rep: ${f.goal} ${inSets(f)}; agora ${d.reps}.${missed(f)}"
            Reason.LAST_STEP -> {
                val what = if (f.dumbbells) "o seu halter mais pesado" else if (Load.isAssisted(f.exercise)) "o último pino da ajuda" else "o último pino da máquina"
                "$held: $reached, e já é $what. Para seguir evoluindo, tente ${Math.max(f.goal, f.did.min()) + 1} reps."
            }
            Reason.TOO_SOON ->
                if (Load.isAssisted(f.exercise)) "$held: ${f.goal} reps em todas, mas essa ajuda é recente (no máximo uma mudança por semana)."
                else "$held: ${f.goal} reps em todas, mas essa carga é de ${if (f.days == 1) "1 dia" else "${f.days} dias"} atrás. Sobe a partir de ${Dates.dayMonth(f.upFrom!!)} (no máximo uma vez por semana)."
            Reason.FEWER_SETS -> "$held: ${f.did.size} de ${f.planned} séries na última vez."
            Reason.AIM_FOR_REPS -> if (f.body) "Busque ${f.goal} reps em todas (última: $did)." else "$held: busque ${f.goal} reps em todas (última: $did)."
            Reason.STALLED -> "−${kg(-f.delta)} (−${decimal(Math.round(-f.delta / f.from * 1000) / 10.0)}%): ${Progression.STALL_SESSIONS} treinos sem evoluir com ${kg(f.from)}."
            Reason.STALLED_AT_MINIMUM -> "$held: ${Progression.STALL_SESSIONS} treinos sem evoluir, mas a carga já é a menor${if (f.stack) " que existe" else " do incremento"}."
            Reason.CYCLE -> cycle(f.cycle!!)
            Reason.CYCLE_WITHOUT_MAX -> "5/3/1 · defina a sua carga máxima de treino (TM) no Plano para abrir com as séries do ciclo"
        }
    }

    fun pause(days: Int) = "$days dias sem este exercício"

    private fun inSets(f: Facts) = if (f.mainSetOnly) "na série principal" else if (f.planned == 1) "na série" else "nas ${f.planned} séries"

    private fun missed(f: Facts) = f.missedTechnique?.let { " ${if (f.missed == 1) "Faltou o" else "Faltaram ${f.missed}"} ${it.label}." } ?: ""

    private fun cycle(c: CycleDay): String {
        val week = Cycle.WEEKS[c.week - 1]
        val sets = week.sets.mapIndexed { i, s -> "${decimal(s.percent)}% × ${s.reps}${if (i == week.sets.lastIndex && !week.deload) "+" else ""}" }.joinToString(", ")
        return "5/3/1 · treino ${c.week} de 4 do ciclo ($sets) · TM ${decimal(c.trainingMax)} kg" +
            (if (c.cycle > 0) " · ciclo ${c.cycle + 1}" else "") + (if (c.skipped) " · semana de deload: não conta para o ciclo" else "")
    }
}
