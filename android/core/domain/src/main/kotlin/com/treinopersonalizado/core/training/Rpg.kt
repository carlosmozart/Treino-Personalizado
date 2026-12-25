package com.treinopersonalizado.core.training

/** O que a pessoa escolheu no modo RPG. O resto é calculado do histórico. */
data class RpgState(val enabled: Boolean = false, val path: List<String> = emptyList(), val points: Map<String, Int> = emptyMap(), val celebrated: Pair<String, Int>? = null)

/** Aprendiz, as 6 primeiras classes e as 12 segundas. Os nomes e textos são da tela. */
enum class RpgClass(val wire: String, val tier: Int, val path: String? = null, val parent: String? = null) {
    APPRENTICE("aprendiz", 0),
    SWORDSMAN("espadachim", 1, "forca"), ARCHER("arqueiro", 1, "cardio"), THIEF("gatuno", 1, "intensidade"), ACOLYTE("novico", 1, "constancia"), MAGE("mago", 1, "metodo"), MERCHANT("mercador", 1, "volume"),
    KNIGHT("cavaleiro", 2, "forca", "espadachim"), TEMPLAR("templario", 2, "forca", "espadachim"), HUNTER("cacador", 2, "cardio", "arqueiro"), BARD("menestrel", 2, "cardio", "arqueiro"),
    ASSASSIN("assassino", 2, "intensidade", "gatuno"), ROGUE("arruaceiro", 2, "intensidade", "gatuno"), PRIEST("sacerdote", 2, "constancia", "novico"), MONK("monge", 2, "constancia", "novico"),
    WARLOCK("bruxo", 2, "metodo", "mago"), SAGE("sabio", 2, "metodo", "mago"), BLACKSMITH("ferreiro", 2, "volume", "mercador"), ALCHEMIST("alquimista", 2, "volume", "mercador"),
}

data class ClassLevel(val level: Int, val into: Int, val toNext: Int, val capped: Boolean)
data class Mission(val label: String, val progress: Int, val goal: Int, val unit: String, val done: Boolean)
data class Stage(val cls: RpgClass, val xp: Int, val level: ClassLevel, val startedOn: String?, val mission: Mission?)
data class ClassOption(val cls: RpgClass, val affinity: Double, val startLevel: Int)
data class StatView(val id: String, val base: Int, val bonus: Int, val total: Int)
data class RpgView(
    val state: RpgState, val baseLevel: Int, val stages: List<Stage>, val banked: Int, val options: List<ClassOption>, val nextHint: String?, val stats: List<StatView>,
    val earned: Int, val spent: Int, val target: Int, val trainingDays: Int, val goodWeeks: Int,
) {
    val current get() = stages.last()
    val free get() = maxOf(0, earned - spent)
}

/**
 * Classe, nível, missões e atributos, calculados do histórico. Cada dia de treino (um por dia, até 6 por semana) e cada
 * semana cumprida dão XP. O que passa do teto da etapa espera a próxima classe.
 */
object Rpg {
    private const val DAY_XP = 100
    private const val WEEK_XP = 100
    private const val MAX_DAYS = 6
    private const val STAT_MAX = 99
    private val stats = listOf("for", "agi", "vit", "int", "des", "sor")
    private val weekly = setOf("novico", "sacerdote")
    private val cap = listOf(10, 50, 50)

    private fun needed(tier: Int, level: Int) = when (tier) { 0 -> 100; 1 -> 60 + 3 * level; else -> 150 + 6 * level }
    private fun stageNeed(tier: Int) = (1 until cap[tier]).sumOf { needed(tier, it) }

    fun classLevel(tier: Int, xp: Double): ClassLevel {
        var level = 1
        var left = Math.floor(xp).toInt()
        while (level < cap[tier] && left >= needed(tier, level)) left -= needed(tier, level++)
        return if (level >= cap[tier]) ClassLevel(cap[tier], 0, 0, true) else ClassLevel(level, left, needed(tier, level), false)
    }

    // ---------- fatos do histórico ----------

    private class Facts(
        val date: String, val heavy: Int, val bodyweight: Int, val sets: Int, val records: Int, val ups: Int, val fresh: Int, val cardioMin: Double, val cardio: List<String>,
        val duration: Double?, val fromPlan: Boolean, val volume: Double,
    ) {
        fun within(minutes: Int, sets: Int) = duration != null && duration <= minutes && this.sets >= sets
        val dense = within(45, 8)
    }

    /** O melhor de cada coisa no dia. */
    private class Day(
        val date: String, val records: Int, val heavy: Double, val bodyweight: Double, val ups: Int, val fresh: Int, val cardioMin: Double, val varied: Boolean,
        val dense: Boolean, val semiDense: Boolean, val veryDense: Boolean, val fromPlan: Boolean, val volume: Double, val water: Boolean, val weighed: Boolean,
    )

    private class Week { var days = 0; var good = false; var allFromPlan = true }
    /** Um dia de treino, ou uma semana que cumpriu a meta naquele dia. */
    private class Event(val date: String, val day: Day?, val week: Week?)
    private class History(val facts: List<Facts>, val weeks: Map<String, Week>, val events: List<Event>, val target: Int) {
        val goodWeeks = weeks.values.count { it.good }
    }

    private val utc = java.util.TimeZone.getTimeZone("UTC")

    private fun duration(w: Workout): Double? {
        w.durationMin?.takeIf { it > 0 }?.let { return it }
        val from = w.startedAt?.let { Dates.instant(it, utc) } ?: return null
        val to = w.endedAt?.let { Dates.instant(it, utc) } ?: return null
        return ((to - from) / 60_000.0).takeIf { it > 0 }
    }

    /** Uma passada em ordem de data. Recordes e subidas valem contra os dias anteriores. */
    private fun facts(workouts: List<Workout>): List<Facts> {
        val strongest = HashMap<String, Double>()
        val last = HashMap<String, TrainingSet>()
        val seen = HashSet<String>()
        val days = workouts.sortedWith(compareBy({ it.date }, { it.startedAt ?: "" })).groupBy { it.date }
        return days.entries.withIndex().flatMap { (n, day) ->
            val out = day.value.map { w ->
                var (heavy, bodyweight, sets) = listOf(0, 0, 0)
                var (records, ups, fresh) = listOf(0, 0, 0)
                var minutes = 0.0
                val cardio = mutableListOf<String>()
                for (e in w.entries) {
                    // no primeiro dia tudo seria novo
                    if (n > 0 && e.key !in seen) fresh++
                    if (e.mode == Mode.CARDIO) {
                        minutes += e.cardio?.minutes ?: 0.0
                        cardio += e.key
                        continue
                    }
                    val work = Metrics.workSets(e)
                    sets += work.size
                    if (e.mode == Mode.REPS) heavy += work.count { it.weight > 0 && it.reps in 1..8 }
                    bodyweight += if (e.mode == Mode.TIME) work.size else work.count { it.weight == 0.0 }
                    val before = strongest[e.key] ?: 0.0
                    if (before > 0 && (Metrics.bestOneRepMax(e)?.value ?: 0.0) > before) records++
                    val best = Metrics.bestSet(e)
                    if (best != null && last[e.key]?.let { Load.beats(best, it, e.name, e.mode) } == true) ups++
                }
                Facts(w.date, heavy, bodyweight, sets, records, ups, fresh, minutes, cardio, duration(w), !w.planId.isNullOrEmpty(), Metrics.volume(w))
            }
            for (e in day.value.flatMap { it.entries }) {
                seen += e.key
                if (e.mode == Mode.CARDIO) continue
                Metrics.bestOneRepMax(e)?.let { strongest[e.key] = maxOf(strongest[e.key] ?: 0.0, it.value) }
                Metrics.bestSet(e)?.let { last[e.key] = it }
            }
            out
        }
    }

    private fun history(data: RewardData): History {
        val facts = facts(data.workouts)
        val start = data.training.settings.weekStart
        val target = Rewards.daysPerWeek(data).coerceIn(1, MAX_DAYS)
        val weighed = data.weighIns.map { it.date }.toSet()
        val weeks = LinkedHashMap<String, Week>()
        val events = mutableListOf<Event>()
        val cardio = mutableListOf<Pair<String, String>>()
        for ((date, list) in facts.groupBy { it.date }) {
            val week = weeks.getOrPut(Dates.weekStart(date, start)) { Week() }
            week.allFromPlan = week.allFromPlan && list.all { it.fromPlan }
            list.forEach { f -> f.cardio.forEach { cardio += date to it } }
            if (week.days >= MAX_DAYS) continue
            week.days++
            val since = Dates.addDays(date, -13)
            events += Event(date, Day(
                date, list.maxOf { it.records }, list.maxOf { it.heavy.toDouble() / maxOf(1, it.sets) }, list.maxOf { it.bodyweight.toDouble() / maxOf(1, it.sets) }, list.maxOf { it.ups }, list.maxOf { it.fresh },
                list.maxOf { it.cardioMin }, cardio.filter { it.first >= since }.distinctBy { it.second }.size >= 2, list.any { it.dense }, list.any { it.within(60, 8) }, list.any { it.within(40, 10) },
                list.any { it.fromPlan }, list.maxOf { it.volume }, date in data.game.water, date in weighed,
            ), null)
            if (!week.good && week.days >= target) {
                week.good = true
                events += Event(date, null, week)
            }
        }
        return History(facts, weeks, events, target)
    }

    /** Quanto o dia combina com a classe, de 0 a 1. */
    private fun affinity(cls: RpgClass, d: Day): Double {
        fun half(on: Boolean) = if (on) 0.5 else 0.0
        fun whole(on: Boolean) = if (on) 1.0 else 0.0
        return when (cls) {
            RpgClass.SWORDSMAN, RpgClass.TEMPLAR -> if (d.records > 0) 1.0 else minOf(1.0, d.heavy * 1.5)
            RpgClass.KNIGHT -> if (d.records > 0) 1.0 else minOf(0.5, d.heavy)
            RpgClass.ARCHER -> minOf(1.0, d.cardioMin / 30)
            RpgClass.HUNTER -> minOf(1.0, d.cardioMin / 45)
            RpgClass.BARD -> minOf(1.0, d.cardioMin / 30) * (if (d.varied) 1.0 else 0.5)
            RpgClass.THIEF -> if (d.dense) 1.0 else half(d.semiDense)
            RpgClass.ASSASSIN -> if (d.veryDense) 1.0 else half(d.dense)
            RpgClass.ROGUE -> whole(d.fresh > 0)
            RpgClass.MONK -> minOf(1.0, d.bodyweight * 1.5)
            RpgClass.MAGE -> half(d.fromPlan) + half(d.ups > 0)
            RpgClass.WARLOCK -> whole(d.ups > 0)
            RpgClass.SAGE -> half(d.fromPlan)
            RpgClass.MERCHANT -> minOf(1.0, d.volume / 6000)
            RpgClass.BLACKSMITH -> minOf(1.0, d.volume / 8000)
            RpgClass.ALCHEMIST -> (if (d.water) 0.6 else 0.0) + (if (d.weighed) 0.4 else 0.0)
            // a constância vem da semana cumprida
            RpgClass.APPRENTICE, RpgClass.ACOLYTE, RpgClass.PRIEST -> 0.0
        }
    }

    private fun xp(e: Event, cls: RpgClass?): Double {
        if (e.day != null) return DAY_XP * (1 + 0.5 * (if (cls == null || cls.tier == 0) 0.0 else affinity(cls, e.day)))
        return WEEK_XP * when (cls) {
            RpgClass.ACOLYTE, RpgClass.PRIEST -> 2.0
            RpgClass.MONK, RpgClass.TEMPLAR -> 1.5
            RpgClass.SAGE -> if (e.week!!.allFromPlan) 2.0 else 1.0
            else -> 1.0
        }
    }

    // ---------- missões ----------

    /** As semanas seguidas que cumprem a regra. A semana corrente só soma. */
    private fun bestRun(h: History, from: String, today: String, start: WeekStart, ok: (Week) -> Boolean): Int {
        val last = Dates.weekStart(today, start)
        var week = Dates.weekStart(from, start)
        var best = 0
        var run = 0
        while (week <= last) {
            if (h.weeks[week]?.let(ok) == true) best = maxOf(best, ++run) else if (week != last) run = 0
            week = Dates.addDays(week, 7)
        }
        return best
    }

    private fun mission(cls: RpgClass, h: History, from: String?, today: String, start: WeekStart): Mission? {
        if (cls.tier != 1) return null
        val seen = if (from == null) emptyList() else h.facts.filter { it.date >= from }
        fun sum(of: (Facts) -> Double) = seen.fold(0.0) { n, f -> n + of(f) }
        fun run(ok: (Week) -> Boolean) = if (from == null) 0.0 else bestRun(h, from, today, start, ok).toDouble()
        fun mission(label: String, progress: Double, goal: Int, unit: String) = Mission(label, minOf(goal, Math.floor(progress).toInt()), goal, unit, progress >= goal)
        return when (cls.path) {
            "forca" -> mission("Bater 10 recordes de 1RM estimado", sum { it.records.toDouble() }, 10, "recordes")
            "cardio" -> mission("Somar 300 minutos de cardio", sum { it.cardioMin }, 300, "min")
            "intensidade" -> mission("Fazer 10 treinos de até 45 minutos, com 8 séries ou mais", sum { if (it.dense) 1.0 else 0.0 }, 10, "treinos")
            "constancia" -> mission("Cumprir a meta da semana por 4 semanas seguidas", run { it.good }, 4, "semanas")
            "metodo" -> mission("Seguir o plano por 3 semanas seguidas, cumprindo a meta", run { it.good && it.allFromPlan }, 3, "semanas")
            else -> mission("Levantar 100 toneladas somadas", sum { it.volume } / 1000, 100, "t")
        }
    }

    // ---------- visão ----------

    private fun stats(h: History, data: RewardData): List<StatView> {
        fun total(of: (Facts) -> Double) = h.facts.fold(0.0) { n, f -> n + of(f) }
        fun root(n: Number) = Math.sqrt(n.toDouble())
        val base = mapOf(
            "for" to 1 + 1.2 * root(total { it.heavy.toDouble() }) + 2 * root(total { it.records.toDouble() }),
            "agi" to 1 + 1.5 * root(total { it.cardioMin } / 10) + 2 * root(total { if (it.dense) 1.0 else 0.0 }),
            "vit" to 1 + 4 * root(h.goodWeeks) + root(data.game.longestStreak),
            "int" to 1 + 1.5 * root(total { if (it.fromPlan) 1.0 else 0.0 }) + 1.5 * root(total { it.ups.toDouble() }),
            "des" to 1 + 2 * root(data.workouts.flatMap { w -> w.entries.map { it.key } }.distinct().size) + 0.5 * root(total { it.sets.toDouble() }),
            "sor" to 1 + 3 * root(data.game.achievements.size),
        )
        return stats.map { id ->
            val own = minOf(STAT_MAX, Math.floor(base.getValue(id)).toInt())
            val extra = maxOf(0, data.rpg.points[id] ?: 0)
            StatView(id, own, extra, minOf(STAT_MAX, own + extra))
        }
    }

    /** O caminho gravado, até onde ele faz sentido. */
    private fun chain(path: List<String>): List<RpgClass> {
        val out = mutableListOf(RpgClass.APPRENTICE)
        for (id in path) {
            val cls = RpgClass.entries.firstOrNull { it.wire == id }
            if (cls == null || cls.tier != out.last().tier + 1 || (cls.tier == 2 && cls.parent != out.last().wire)) break
            out += cls
        }
        return out
    }

    fun view(data: RewardData, today: String): RpgView {
        val h = history(data)
        var at = 0
        var part = 1.0
        val stages = chain(data.rpg.path).map { cls ->
            val need = stageNeed(cls.tier).toDouble()
            var xp = 0.0
            var started: String? = null
            while (at < h.events.size && xp < need) {
                val full = xp(h.events[at], cls)
                started = started ?: h.events[at].date
                if (xp + full * part <= need) {
                    xp += full * part
                    at++
                    part = 1.0
                } else {
                    // o evento se divide entre esta etapa e a próxima
                    part -= (need - xp) / full
                    xp = need
                }
            }
            Stage(cls, Math.floor(xp).toInt(), classLevel(cls.tier, xp), started, mission(cls, h, started, today, data.training.settings.weekStart))
        }
        val current = stages.last()
        val left = h.events.drop(at).mapIndexed { i, e -> e to if (i == 0) part else 1.0 }
        fun kept(cls: RpgClass?) = left.fold(0.0) { n, (e, share) -> n + xp(e, cls) * share }

        val open = current.level.capped && current.mission?.done != false
        val choices = RpgClass.entries.filter { it.tier == current.cls.tier + 1 && (it.tier == 1 || it.parent == current.cls.wire) }
        val options = if (!open) emptyList() else choices.map { cls ->
            val days = left.mapNotNull { it.first.day }
            val fit = when {
                cls.wire in weekly -> if (h.weeks.isEmpty()) 0.0 else h.goodWeeks.toDouble() / h.weeks.size
                days.isEmpty() -> 0.0
                else -> days.fold(0.0) { n, d -> n + affinity(cls, d) } / days.size
            }
            ClassOption(cls, fit, classLevel(cls.tier, kept(cls)).level)
        }.sortedWith(compareBy({ -it.affinity }, { -it.startLevel }))
        val hint = when {
            choices.isEmpty() || open -> null
            !current.level.capped -> "Chegue ao nível de classe ${cap[current.cls.tier]} para escolher a próxima classe."
            else -> "Complete a missão para escolher a próxima classe."
        }
        val level = Rewards.level(data.game.total).level
        val stats = stats(h, data)
        return RpgView(data.rpg, level, stages, Math.floor(kept(null)).toInt(), options, hint, stats, (level - 1) / 2, stats.sumOf { it.bonus }, h.target, h.events.count { it.day != null }, h.goodWeeks)
    }

    /** Subida de nível ou troca de classe ainda não comemorada. */
    fun celebration(view: RpgView): Pair<String, Int>? {
        val (cls, level) = view.state.celebrated?.takeIf { view.state.enabled } ?: return null
        val now = view.current.level.level
        return if (cls != view.current.cls.wire) "class" to now else if (now > level) "level" to now else null
    }

    // ---------- ações ----------

    private fun seen(view: RpgView) = view.current.cls.wire to view.current.level.level

    /** Ao ligar, o que o histórico já conquistou não dispara a animação. */
    fun enable(data: RewardData, on: Boolean, today: String): RewardData {
        val next = data.copy(rpg = data.rpg.copy(enabled = on))
        return if (on) next.copy(rpg = next.rpg.copy(celebrated = seen(view(next, today)))) else next
    }

    /** A escolha é definitiva. */
    fun choose(data: RewardData, id: String, today: String): RewardData =
        if (view(data, today).options.none { it.cls.wire == id }) data else data.copy(rpg = data.rpg.copy(path = data.rpg.path + id))

    /** Põe ou tira um ponto de bônus. */
    fun allocate(data: RewardData, stat: String, delta: Int, today: String): RewardData {
        val view = view(data, today)
        val has = data.rpg.points[stat] ?: 0
        if (delta > 0 && (view.free <= 0 || (view.stats.firstOrNull { it.id == stat }?.total ?: STAT_MAX) >= STAT_MAX)) return data
        return if (delta < 0 && has <= 0) data else data.copy(rpg = data.rpg.copy(points = data.rpg.points + (stat to has + delta)))
    }

    fun celebrated(data: RewardData, today: String): RewardData = seen(view(data, today)).let { if (data.rpg.celebrated == it) data else data.copy(rpg = data.rpg.copy(celebrated = it)) }
}
