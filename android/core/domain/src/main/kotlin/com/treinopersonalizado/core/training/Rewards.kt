package com.treinopersonalizado.core.training

data class CheckinXp(val amount: Int, val full: Boolean)

/** Os registros de recompensa. `total` é sempre a soma deles ([sum]), guardada para leitura rápida. */
data class Game(
    val total: Int = 0, val base: Int = 0, val longestStreak: Int = 0, val checkins: Map<String, CheckinXp> = emptyMap(), val water: Map<String, Int> = emptyMap(),
    val streaks: Map<String, Int> = emptyMap(), val challenges: Map<String, Int> = emptyMap(), val freeMeals: Set<String> = emptySet(), val achievements: Map<String, String> = emptyMap(),
    val birthdays: Set<String> = emptySet(), val nights: Set<String> = emptySet(), val activatedPlans: Set<String> = emptySet(), val bigJump: Boolean = false,
) {
    fun sum(): Int = base + checkins.values.sumOf { it.amount } + water.values.sum() + streaks.values.sum() + challenges.values.sum()
}

/** Treino remarcado: na origem `day` é nulo e `to` diz para onde foi; no destino, `from` diz de onde veio. */
data class DayMove(val plan: String, val day: Weekday?, val from: String? = null, val to: String? = null)
data class DateExtra(val plan: String, val days: List<Weekday>)

/** O que calendário e recompensas leem e mudam (KT15.4). Cada ação devolve outro estado, ou o mesmo se nada mudou. */
data class RewardData(
    val training: TrainingData, val groups: Map<String, String> = emptyMap(), val weighIns: List<WeighIn> = emptyList(), val profileKg: Double? = null, val name: String = "", val birthdate: String = "",
    val sex: Sex = Sex.UNKNOWN, val activity: ActivityLevel = ActivityLevel.MODERATE, val chosenWaterMl: Double? = null, val goal: WeightGoal? = null, val goalMarks: Map<Int, String> = emptyMap(),
    val checkins: Map<String, Weekday?> = emptyMap(), val moves: Map<String, DayMove> = emptyMap(), val notes: Map<String, String> = emptyMap(), val extras: Map<String, DateExtra> = emptyMap(),
    /** Dias com atividade fora da musculação, e se eles seguram a sequência. */
    val activityDays: Set<String> = emptySet(), val activitiesKeepStreak: Boolean = false,
    val water: Map<String, Int> = emptyMap(), val game: Game = Game(), val rpg: RpgState = RpgState(),
) {
    val workouts get() = training.workouts
    val plan: Plan? get() = training.activePlanId?.let { id -> training.plans.firstOrNull { it.id == id } }
    fun with(workouts: List<Workout>) = copy(training = training.copy(workouts = workouts))
    fun with(plan: Plan) = copy(training = training.copy(plans = training.plans.map { if (it.id == plan.id) plan else it }))
}

sealed interface RewardEvent {
    data class Xp(val amount: Int, val reason: String) : RewardEvent
    data class XpRemoved(val amount: Int) : RewardEvent
    data class LevelUp(val level: Int) : RewardEvent
    data class StreakBonus(val streak: Int, val xp: Int) : RewardEvent
    data object FreeMeal : RewardEvent
    data class WaterGoal(val xp: Int) : RewardEvent
    data class Birthday(val name: String) : RewardEvent
    data class Record(val name: String, val set: TrainingSet, val kinds: List<RecordKind>, val oneRepMax: Double?, val time: Boolean) : RewardEvent
    data class Achieved(val name: String) : RewardEvent
    data class ChallengeDone(val challenge: Challenge) : RewardEvent
}

data class Outcome(val data: RewardData, val events: List<RewardEvent> = emptyList())
data class LevelInfo(val level: Int, val into: Int, val toNext: Int)

/** XP, nível, presença, sequência, bônus e refeição livre. O XP sai sempre dos registros: repetir uma ação não o dá em dobro. */
object Rewards {
    private const val MAX_LEVEL = 100
    private const val WEEKLY_POOL = 600
    private const val MAX_WATER_ML = 10_000

    private fun round(n: Double) = Math.round(n).toInt()

    fun level(total: Int): LevelInfo {
        var level = 1
        var start = 0
        while (level < MAX_LEVEL && total - start >= needed(level)) start += needed(level++)
        return LevelInfo(level, total - start, if (level < MAX_LEVEL) needed(level) else 0)
    }

    private fun needed(level: Int) = 100 + (level - 1) * 15

    /** Dias de treino da semana pelo plano ativo; 6 sem plano. */
    fun daysPerWeek(data: RewardData): Int {
        val plan = data.plan ?: return 6
        return plan.rotation?.perWeek ?: Weekday.entries.count { plan.has(it) && it !in plan.optionalDays }.let { if (it == 0) 6 else it }
    }

    private fun orSix(days: Int) = if (days == 0) 6 else days
    fun fullXp(data: RewardData): Int = maxOf(20, round(WEEKLY_POOL.toDouble() / orSix(daysPerWeek(data))))
    private fun bonus(full: Int, part: Double) = maxOf(1, round(full * part))
    fun freeMealTarget(days: Int): Int = Math.ceil(orSix(days) * 0.8).toInt()

    /** Treinos seguidos até hoje. Hoje sem presença não quebra (o dia não acabou), nem descanso, nota ou folga da volta. */
    fun streak(data: RewardData, today: String): Int {
        val plan = data.plan
        val rotation = plan?.rotation
        val gap = rotation?.let { Rotations.maxGap(it.perWeek, Rotations.longestRest(plan)) } ?: 0
        fun checked(day: String) = day in data.checkins
        fun rests(day: String): Boolean {
            if (day in data.notes || (data.activitiesKeepStreak && day in data.activityDays)) return true
            if (plan == null) return false
            if (rotation == null) return Schedule.dayOn(plan, day, data.moves).let { it == null || it in plan.optionalDays }
            // o tamanho da folga em volta deste dia
            var run = 0
            var k = day
            while (!checked(k) && run <= gap) { run++; k = Dates.addDays(k, -1) }
            k = Dates.addDays(day, 1)
            while (k < today && !checked(k) && run <= gap) { run++; k = Dates.addDays(k, 1) }
            return run <= gap
        }
        var streak = 0
        for (back in 0 until 730) {
            val day = Dates.addDays(today, -back)
            if (checked(day)) streak++ else if (back > 0 && !rests(day)) break
        }
        return streak
    }

    fun weekCheckins(data: RewardData, date: String): Int = Dates.weekStart(date, data.training.settings.weekStart).let { start -> (0..6).count { Dates.addDays(start, it) in data.checkins } }

    /** Soma os registros e avisa o ganho. */
    private fun grant(data: RewardData, amount: Int, reason: String, events: MutableList<RewardEvent>): RewardData {
        val before = level(data.game.total).level
        val next = data.copy(game = data.game.copy(total = data.game.sum()))
        if (amount <= 0) return next
        events += RewardEvent.Xp(amount, reason)
        val after = level(next.game.total).level
        if (after > before) events += RewardEvent.LevelUp(after)
        return next
    }

    /** A presença de um dia: XP cheio ou meio (de meio para cheio, só a diferença) e os bônus que ela destrava. */
    private fun checkin(input: RewardData, date: String, full: Boolean, now: Moment, events: MutableList<RewardEvent>): RewardData {
        var data = input
        val all = fullXp(data)
        val had = data.game.checkins[date]
        val got = when {
            had == null -> CheckinXp(if (full) all else round(all / 2.0), full)
            !had.full && full -> CheckinXp(all, true)
            else -> had
        }
        data = data.copy(game = data.game.copy(checkins = data.game.checkins + (date to got)))
        data = grant(data, got.amount - (had?.amount ?: 0), if (had != null) "checkin-upgrade" else if (full) "checkin-full" else "checkin-half", events)
        if (Dates.hourAt(now.ms, now.zone).let { it >= 21 || it < 7 }) data = data.copy(game = data.game.copy(nights = data.game.nights + date))

        val streak = streak(data, now.today)
        data = data.copy(game = data.game.copy(longestStreak = maxOf(streak, data.game.longestStreak)))
        val days = daysPerWeek(data)
        val key = "${data.training.activePlanId ?: "sem-plano"}_${streak / orSix(days)}"
        if (streak >= orSix(days) && key !in data.game.streaks) {
            val xp = bonus(all, 0.3)
            data = grant(data.copy(game = data.game.copy(streaks = data.game.streaks + (key to xp))), xp, "streak", events)
            events += RewardEvent.StreakBonus(streak, xp)
        }
        val week = Dates.weekStart(date, data.training.settings.weekStart)
        if (week !in data.game.freeMeals && weekCheckins(data, date) >= freeMealTarget(days)) {
            data = data.copy(game = data.game.copy(freeMeals = data.game.freeMeals + week))
            events += RewardEvent.FreeMeal
        }
        return data
    }

    private val inOrder = compareBy<Workout>({ it.date }, { it.startedAt ?: "" })

    /** Treino concluído: histórico, recordes, presença e XP. Um treino de dia passado não gera recorde. */
    fun record(data: RewardData, done: Workout, full: Boolean, backdated: Boolean, now: Moment): Outcome {
        val w = if (Deload.isDeloadDate(data.training.settings, done.date)) done.copy(deload = true) else done
        val events = mutableListOf<RewardEvent>()
        val workouts = (data.workouts.filter { it.id != w.id } + w).sortedWith(inOrder)
        if (!backdated) for (e in w.entries) {
            val kinds = Metrics.records(workouts, w, e).ifEmpty { continue }
            val strongest = Metrics.bestOneRepMax(e)
            // a série que conta: a do 1RM quando ele é o recorde; senão, a melhor
            events += RewardEvent.Record(e.name, if (RecordKind.ONE_REP_MAX in kinds && strongest != null) strongest.set else Metrics.bestSet(e)!!, kinds, strongest?.value, e.mode == Mode.TIME)
        }
        // o segundo treino do dia não troca o dia da presença
        val next = data.with(workouts).let { if (it.checkins[w.date] == null) it.copy(checkins = it.checkins + (w.date to w.day)) else it }
        return Outcome(checkin(next, w.date, full, now, events), events)
    }

    /** Presença à mão, só hoje: marcar vale meio XP; desmarcar o devolve, e os bônus ficam. */
    fun toggleCheckin(data: RewardData, day: Weekday?, now: Moment): Outcome {
        val today = now.today
        val events = mutableListOf<RewardEvent>()
        if (today !in data.checkins) return Outcome(checkin(data.copy(checkins = data.checkins + (today to day)), today, false, now, events), events)
        val next = data.copy(checkins = data.checkins - today)
        val had = next.game.checkins[today] ?: return Outcome(next)
        val game = next.game.copy(checkins = next.game.checkins - today)
        return Outcome(next.copy(game = game.copy(total = game.sum())), listOf(RewardEvent.XpRemoved(had.amount)))
    }

    fun waterGoal(data: RewardData): Int = Health.waterGoalMl(data.profileKg, data.activity, data.chosenWaterMl)

    fun addWater(data: RewardData, ml: Int, now: Moment): Outcome {
        val today = now.today
        val before = data.water[today] ?: 0
        val after = (before + ml).coerceIn(0, MAX_WATER_ML)
        if (after == before) return Outcome(data)
        val next = data.copy(water = if (after == 0) data.water - today else data.water + (today to after))
        val target = waterGoal(next)
        if (target <= 0 || after < target || today in next.game.water) return Outcome(next)
        val xp = bonus(fullXp(next), 0.1)
        val events = mutableListOf<RewardEvent>()
        val paid = grant(next.copy(game = next.game.copy(water = next.game.water + (today to xp))), xp, "water", events)
        return Outcome(paid, events + RewardEvent.WaterGoal(xp))
    }

    /** Uma pesagem por dia, nunca no futuro; o peso atual é o da mais recente. */
    fun weigh(data: RewardData, kg: Double, date: String, now: Moment): RewardData {
        if (kg < 20 || kg > 400 || date > now.today) return data
        val list = (data.weighIns.filter { it.date != date } + WeighIn(date, round1(kg))).sortedBy { it.date }
        val last = list.last()
        val reached = data.goal?.let { Health.goalProgress(it, last.weight) }?.marks.orEmpty().filter { it.reached && it.percent !in data.goalMarks }
        return data.copy(weighIns = list, profileKg = last.weight, goalMarks = data.goalMarks + reached.associate { it.percent to last.date })
    }

    fun removeWeighIn(data: RewardData, date: String): RewardData {
        if (data.weighIns.none { it.date == date }) return data
        val list = data.weighIns.filter { it.date != date }
        return data.copy(weighIns = list, profileKg = list.lastOrNull()?.weight ?: data.profileKg)
    }

    /** A presença fica: ela diz que a pessoa foi, não o que fez. */
    fun delete(data: RewardData, id: String): RewardData = if (data.workouts.none { it.id == id }) data else data.with(data.workouts.filter { it.id != id })
    fun restore(data: RewardData, workout: Workout): RewardData = if (data.workouts.any { it.id == workout.id }) data else data.with((data.workouts + workout).sortedWith(inOrder))

    /** Muda o dia de um treino salvo, com a mesma hora. Presença e XP vão junto se o dia antigo ficou vazio e o novo estava livre. */
    fun moveDate(data: RewardData, id: String, date: String, now: Moment): RewardData {
        val w = data.workouts.firstOrNull { it.id == id } ?: return data
        val old = w.date
        if (old == date || date > now.today) return data
        val shift = Dates.at(date, 12, now.zone) - Dates.at(old, 12, now.zone)
        fun moved(text: String?) = text?.let { t -> Dates.instant(t, now.zone)?.let { Dates.iso(it + shift) } }
        val next = data.with(data.workouts.map { if (it.id == id) it.copy(date = date, startedAt = moved(it.startedAt), endedAt = moved(it.endedAt)) else it }.sortedWith(inOrder))
        if (date in next.checkins) return next
        if (old !in next.checkins || next.workouts.any { it.id != id && it.date == old }) return next.copy(checkins = next.checkins + (date to w.day))
        val xp = next.game.checkins[old]
        return next.copy(
            checkins = next.checkins - old + (date to next.checkins[old]),
            game = if (xp == null) next.game else next.game.copy(checkins = next.game.checkins - old + (date to xp)),
        )
    }

    /** O motivo de um dia sem treino; nulo apaga. Dia com presença não leva nota. */
    fun note(data: RewardData, date: String, reason: String?): RewardData = when {
        reason == null -> if (date in data.notes) data.copy(notes = data.notes - date) else data
        date in data.checkins -> data
        else -> data.copy(notes = data.notes + (date to reason))
    }

    /** O parabéns do dia, uma vez por ano. */
    fun greet(data: RewardData, now: Moment): Outcome {
        val today = now.today
        val year = today.take(4)
        if (data.birthdate.length != 10 || data.birthdate.drop(5) != today.drop(5) || year in data.game.birthdays) return Outcome(data)
        return Outcome(data.copy(game = data.game.copy(birthdays = data.game.birthdays + year)), listOf(RewardEvent.Birthday(data.name)))
    }
}
