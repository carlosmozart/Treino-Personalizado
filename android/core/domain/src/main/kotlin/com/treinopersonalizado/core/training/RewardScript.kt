package com.treinopersonalizado.core.training

import java.util.TimeZone

/** `from`: os treinos e as presenças deste dia em diante saem, para serem refeitos com `salvar`. */
data class RewardAsk(val now: Long, val actions: List<Action>, val from: String? = null)

/** Calendário e recompensas como um roteiro de ações, no formato de rewards-compare.ts, só para comparar com a página. */
class RewardScript(private val full: RewardData, private val zone: TimeZone) {
    fun run(ask: RewardAsk): Map<String, List<String>> {
        var now = Moment(ask.now, zone)
        var data = if (ask.from == null) full else full.with(full.workouts.filter { it.date < ask.from }).let { d ->
            d.copy(checkins = d.checkins.filterKeys { it < ask.from }, game = d.game.copy(checkins = d.game.checkins.filterKeys { it < ask.from }))
        }
        val steps = mutableListOf<String>()
        for ((what, args) in ask.actions) {
            fun n(i: Int) = (args[i] as Number).toInt()
            fun text(i: Int) = args[i] as String
            fun day(wire: Any?) = Weekday.entries.firstOrNull { it.wire == wire }
            fun workout() = full.workouts.first { it.id == args[0] }
            fun rotation(edit: (Plan) -> Plan): RewardData = data.plan?.let { plan -> edit(plan).takeIf { it !== plan } }?.let(data::with) ?: data
            val result = when (what) {
                "em" -> { now = Moment(Dates.instant(text(0), zone)!!, zone); continue }
                "salvar" -> Rewards.record(data, workout(), args[1] as Boolean, args.getOrNull(2) == true, now)
                "presenca" -> Rewards.toggleCheckin(data, day(args[0]), now)
                "agua" -> Rewards.addWater(data, n(0), now)
                "abrir" -> Rewards.greet(data, now)
                else -> Outcome(when (what) {
                    "pesar" -> Rewards.weigh(data, (args[0] as Number).toDouble(), text(1), now)
                    "apagar pesagem" -> Rewards.removeWeighIn(data, text(0))
                    "apagar treino" -> Rewards.delete(data, text(0))
                    "devolver treino" -> Rewards.restore(data, workout())
                    "mudar data" -> Rewards.moveDate(data, text(0), text(1), now)
                    "remarcar" -> Schedule.move(data, text(0), text(1), now)
                    "desfazer" -> Schedule.undo(data, text(0), now)
                    "falta" -> Rewards.note(data, text(0), args[1] as String?)
                    "a mais" -> Schedule.setExtras(data, text(0), (args[1] as List<*>).mapNotNull(::day), now)
                    "salto" -> if (data.game.bigJump) data else data.copy(game = data.game.copy(bigJump = true))
                    "plano" -> if (data.training.activePlanId == args[0] || data.training.plans.none { it.id == args[0] }) data else data.copy(training = data.training.copy(activePlanId = text(0)))
                    "rpg" -> Rpg.enable(data, args[0] as Boolean, now.today)
                    "classe" -> Rpg.choose(data, text(0), now.today)
                    "ponto" -> Rpg.allocate(data, text(0), n(1), now.today)
                    "comemorar" -> Rpg.celebrated(data, now.today)
                    "proximo" -> rotation { Rotations.setNext(it, n(0), now.ms) }
                    "recomecar" -> rotation { Rotations.restart(it, now.ms) }
                    "mover lugar" -> rotation { Rotations.move(it, n(0), n(1)) }
                    "por lugar" -> rotation { Rotations.add(it, day(args[0])) }
                    "tirar lugar" -> rotation { Rotations.remove(it, n(0)) }
                    "por semana" -> rotation { Rotations.perWeek(it, n(0)) }
                    else -> error("ação \"$what\"")
                })
            }
            val changed = result.data !== data
            val after = if (changed) Achievements.unlock(result.data, now.today) else Outcome(data)
            data = after.data
            steps += "$what: ${(result.events + after.events).joinToString("; ", transform = ::event).ifEmpty { if (changed) "feito" else "nada" }}"
        }
        val today = now.today
        return mapOf(
            "passos" to steps, "saldo" to balance(data.game), "dados" to stored(data), "inicio" to home(data, today), "rotacao" to data.training.plans.map { rotation(it, data, today) },
            "conquistas" to Achievements.list(data, today).map { "${it.id} ${it.current}/${it.target} ${it.unlockedAt ?: "-"}" },
            "catalogo" to Achievements.list(data, today).map { "${it.name}: ${it.about}" },
            "desafios" to Challenges.of(data, today.take(7)).map { "${it.key} ${it.title}: ${it.goal} ${it.current}/${it.target}${if (it.done) " feito" else ""}" } + "faltam ${Challenges.daysLeft(today)} dias",
            "personagem" to character(Rpg.view(data, today)),
        )
    }

    // ---------- textos ----------

    private fun number(n: Double) = if (n % 1.0 == 0.0) n.toLong().toString() else n.toString()
    private fun line(vararg parts: String?) = parts.filterNotNull().joinToString(" | ")
    private fun list(items: Collection<String>) = items.joinToString(", ").ifEmpty { "-" }
    private fun <T> pairs(map: Map<String, T>, text: (T) -> Any?) = list(map.toSortedMap().map { (k, v) -> "$k ${text(v)}" })

    private fun event(e: RewardEvent): String = when (e) {
        is RewardEvent.Xp -> "xp ${e.amount} ${e.reason}"
        is RewardEvent.XpRemoved -> "xp -${e.amount}"
        is RewardEvent.LevelUp -> "nível ${e.level}"
        is RewardEvent.StreakBonus -> "sequência ${e.streak} +${e.xp}"
        RewardEvent.FreeMeal -> "refeição livre"
        is RewardEvent.WaterGoal -> "água +${e.xp}"
        is RewardEvent.Birthday -> "aniversário ${e.name}"
        is RewardEvent.Record -> "recorde ${e.name} ${e.set.reps}x${number(e.set.weight)} ${e.kinds.joinToString("+") { it.wire }} ${e.oneRepMax?.let(::number) ?: "-"}${if (e.time) " tempo" else ""}"
        is RewardEvent.Achieved -> "conquista ${e.name}"
        is RewardEvent.ChallengeDone -> "desafio ${e.challenge.title}: ${e.challenge.goal} +${Challenges.XP}"
    }

    private fun balance(g: Game) = listOf(
        "xp ${g.total} base ${g.base} maior ${g.longestStreak}${if (g.bigJump) " salto" else ""}", "presença ${pairs(g.checkins) { "${it.amount}${if (it.full) "" else " meio"}" }}", "água ${pairs(g.water) { it }}",
        "sequência ${pairs(g.streaks) { it }}", "desafios ${pairs(g.challenges) { it }}", "refeições ${list(g.freeMeals.sorted())}", "aniversários ${list(g.birthdays.sorted())}", "noites ${list(g.nights.sorted())}",
        "conquistas ${pairs(g.achievements) { it }}",
    )

    private fun stored(d: RewardData) = listOf(
        "treinos ${list(d.workouts.map { "${it.id} ${it.date}${if (it.deload) " leve" else ""}" })}", "inícios ${list(d.workouts.map { it.startedAt ?: "-" })}", "presenças ${pairs(d.checkins) { it?.wire ?: "-" }}",
        "remarcados ${pairs(d.moves) { "${it.plan} ${it.day?.wire ?: "-"} ${it.from ?: it.to ?: "-"}" }}", "faltas ${pairs(d.notes) { it }}", "a mais ${pairs(d.extras) { x -> "${x.plan} ${x.days.joinToString("+") { it.wire }}" }}",
        "água ${pairs(d.water) { it }}", "peso ${d.profileKg?.let(::number) ?: "-"}: ${list(d.weighIns.map { "${it.date} ${number(it.weight)}" })}", "marcos ${pairs(d.goalMarks.mapKeys { it.key.toString() }) { it }}",
    )

    private fun card(c: TodayCard, plan: Plan?): String = when (c) {
        TodayCard.NoPlan -> "no-plan"
        TodayCard.EmptyPlan -> "empty-plan"
        is TodayCard.Training -> line(
            "treino ${c.day.wire} ${c.title}", c.focus.ifEmpty { "-" }, "${c.exercises} exercícios", "opcional".takeIf { c.optional }, "feito".takeIf { c.doneToday },
            c.rotation?.let { "${Rotations.letter(plan!!, c.day)} ${it.done}/${it.total}" }, c.movedFrom?.let { "veio de $it" },
        )
        is TodayCard.Rest -> line("descanso", c.next?.let { "${it.day.wire} ${it.title} em ${it.inDays}" } ?: "-", c.movedTo?.let { "foi para $it" }, "volta ${c.next?.let { Rotations.letter(plan!!, it.day) }}".takeIf { c.rotation })
    }

    private fun home(d: RewardData, today: String): List<String> {
        val streak = Rewards.streak(d, today)
        val target = Rewards.daysPerWeek(d)
        val done = Rewards.weekCheckins(d, today)
        val level = Rewards.level(d.game.total)
        val water = Rewards.waterGoal(d)
        val ml = d.water[today] ?: 0
        val meal = if (Dates.weekStart(today, d.training.settings.weekStart) in d.game.freeMeals) "sim" else maxOf(0, Rewards.freeMealTarget(target) - done).toString()
        return listOf(
            card(Schedule.today(d, today), d.plan), Schedule.after(d, today)?.let { "${it.first}, ${it.second}" } ?: "-",
            "sequência $streak maior ${maxOf(streak, d.game.longestStreak)} semana $done/$target refeição $meal treinos ${d.workouts.size} nível ${level.level} ${level.into}/${level.toNext}",
            if (water == 0) "-" else "água $ml/$water ${minOf(100, Math.round(ml * 1.0 / water * 100).toInt())}%",
        ) + Schedule.week(d, today).map { w ->
            (listOfNotNull(w.date, w.day.wire, "treinou".takeIf { w.trained }, "hoje".takeIf { w.today }, "depois".takeIf { w.future }, "treino".takeIf { w.planned }, w.note?.let { "nota $it" }, w.moved) + w.extras).joinToString(" ")
        } + "remarcar para: ${d.plan?.let { p -> Schedule.targets(d, p, today).joinToString(", ") { t -> t.date.drop(8) + (t.why?.let { " $it" } ?: "") } } ?: "-"}"
    }

    private fun rotation(plan: Plan, d: RewardData, today: String): String {
        val r = Rotations.state(plan, d.workouts, today) ?: return "${plan.id} -"
        return line(
            "${plan.id} ${r.slots.joinToString("") { if (it == null) "·" else Rotations.letter(plan, it) }}", r.order.joinToString(", ") { Rotations.title(plan, it) }, "próximo ${r.next.wire} no lugar ${r.nextIndex}, ${r.done}/${r.total}",
            "último ${r.last?.wire ?: "-"}", "descanso ${r.restDays} até ${r.restUntil ?: "-"}${if (r.restToday) " hoje" else ""}", "folga ${Rotations.longestRest(plan)} meta ${plan.rotation!!.perWeek}",
        )
    }

    private fun character(v: RpgView): List<String> = v.stages.map { s ->
        line(
            "${s.cls.wire} ${s.xp} nível ${s.level.level} ${s.level.into}/${s.level.toNext}${if (s.level.capped) " teto" else ""}", "desde ${s.startedOn ?: "-"}",
            s.mission?.let { "${it.label}: ${it.progress}/${it.goal} ${it.unit}${if (it.done) " feita" else ""}" },
        )
    } + listOf(
        "base ${v.baseLevel} guardado ${v.banked}", "escolhas ${list(v.options.map { "${it.cls.wire} ${Math.round(it.affinity * 10_000)} nível ${it.startLevel}" })}", v.nextHint ?: "-",
        v.stats.joinToString(", ") { "${it.id} ${it.base}+${it.bonus}=${it.total}" }, "pontos ${v.earned} usados ${v.spent} livres ${v.free}",
        "meta ${v.target} dias ${v.trainingDays} semanas boas ${v.goodWeeks}", Rpg.celebration(v)?.let { "comemorar ${it.first} ${it.second}" } ?: "-",
    )
}
