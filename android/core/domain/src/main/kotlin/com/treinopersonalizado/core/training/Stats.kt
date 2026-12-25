package com.treinopersonalizado.core.training

data class StatsBlock(val label: String, val value: String, val hint: String)
/** Cada semana em sete letras: a intensidade do dia (0 a 3) ou "-" se ainda não chegou. */
data class HeatView(val from: String, val weeks: List<String>, val text: String, val said: String)
data class VolumeBar(val kg: Long, val label: String)
data class VolumeView(val now: String, val before: String, val change: String, val up: Boolean, val weeks: List<VolumeBar>, val said: String, val foot: String)
data class SetsRow(val group: String, val sets: Int, val min: Int, val max: Int, val status: SetStatus, val note: String, val said: String)
data class SetsView(val intro: String, val rows: List<SetsRow>)
data class GroupRow(val group: String, val sets: Int, val said: String)
data class GroupsView(val rows: List<GroupRow>, val untrained: List<String>)
data class RecoveryRow(val group: String, val name: String, val percent: Int, val status: RecoveryStatus, val note: String, val said: String)
data class RecoveryView(val intro: String, val rows: List<RecoveryRow>)
/** `weaker`: "a" ou "b", o lado mais fraco do par; nulo sem nenhum. */
data class BalanceRow(val a: String, val b: String, val weaker: String?, val text: String)

/** KT17: o que as Estatísticas mostram, já em texto, igual ao da página (stats-view.ts). Tudo pronto ao criar: a tela só desenha. */
class Stats(data: QueryData, now: Moment, streak: Int = 0, longestStreak: Int = 0) {
    private val start = data.training.settings.weekStart

    val blocks: List<StatsBlock> = run {
        val t = Reports.totals(data, now.today)
        val lifted = data.workouts.sumOf { Metrics.volume(it, data.volume) }
        listOf(
            StatsBlock("Treinos", "${t.workouts}", ""), StatsBlock("Este mês", "${t.thisMonth}", "dias treinados"), StatsBlock("Sequência", "$streak", "recorde ${maxOf(streak, longestStreak)}"),
            StatsBlock("Peso em 30 dias", t.weight30d?.let { "${if (it > 0) "+" else ""}${History.grouped(it)} kg" } ?: "—", ""),
            StatsBlock("Total levantado", History.tons(lifted), if (lifted == 0.0) "some a carga × repetições de todas as séries" else "em ${History.count(t.workouts, "treino", "treinos")}, desde o primeiro"),
        )
    }

    val heat: HeatView = Reports.heatmap(data, now.today).let { grid ->
        val text = History.count(grid.sumOf { week -> week.count { it.level > 0 } }, "dia treinado", "dias treinados")
        HeatView(grid[0][0].date, grid.map { week -> week.joinToString("") { if (it.future) "-" else "${it.level}" } }, text, "Mapa de treinos: $text nos últimos 6 meses")
    }

    val volume: VolumeView = run {
        val weeks = Reports.weeklyVolume(data, now.today)
        val current = weeks.last().volume
        val previous = weeks[weeks.size - 2].volume
        val change = if (previous == 0L) null else Math.round((current - previous).toDouble() / previous * 100)
        fun kg(n: Long) = "${History.grouped(n.toDouble())} kg"
        VolumeView(
            kg(current), kg(previous), change?.let { "${if (it > 0) "+" else ""}$it%" }.orEmpty(), (change ?: 0) >= 0,
            weeks.mapIndexed { i, w -> VolumeBar(w.volume, if (i % 2 == 1) Dates.dayMonth(w.start) else "") }, "Volume das últimas 8 semanas: ${weeks.joinToString(", ") { kg(it.volume) }}",
            "Semanas de ${SPAN.getValue(start)}; semana sem treino aparece como zero. ${basis(data)}",
        )
    }

    val series = SetsView(
        "Séries diretas de cada grupo desde ${FIRST.getValue(start)}. Drop-set e rest-pause contam; grupos que só ajudam, não. A faixa é uma referência que você pode ajustar.",
        Reports.weeklySets(data, now.today).map { g ->
            val note = if (g.status == SetStatus.MISSING) "faltam ${g.missing}" else g.status.text
            SetsRow(g.group, g.sets, g.min, g.max, g.status, note, "${g.group}: ${g.sets} séries, faixa de ${g.min} a ${g.max}, $note")
        },
    )

    val groups = GroupsView(Reports.muscleBalance(data, now.today).map { GroupRow(it.group, it.sets, "${it.group}: ${History.count(it.sets, "série", "séries")}") }, Reports.untrained(data, now.today))

    val recovery: RecoveryView = Recovery.of(data, now).let { list ->
        RecoveryView(
            if (list.any { it.status != RecoveryStatus.READY }) "Estimativa pelo que você treinou e há quantas horas: grupos grandes e muitas séries levam mais tempo."
            else "Pela estimativa, todos os grupos já descansaram. Se algo ainda dói, vá mais leve.",
            list.map { r ->
                val ready = r.readyAt?.let { readyText(it, now) }.orEmpty()
                val label = r.status.wire.replaceFirstChar { it.uppercase() }
                RecoveryRow(
                    r.group, shortName(r.group), r.percent, r.status, if (ready.isNotEmpty() && r.status != RecoveryStatus.READY) "$label · previsão: $ready" else "",
                    "${r.group}: ${r.percent}%, ${r.status.wire}${if (ready.isEmpty()) "" else ", previsão $ready"}",
                )
            },
        )
    }

    val balance: List<BalanceRow> = Strength.balance(data.workouts, now.today).map { p ->
        fun side(lift: Lift, kg: Double) = "${lift.label} ${History.grouped(Math.round(kg).toDouble())} kg"
        BalanceRow(side(p.a, p.aKg), side(p.b, p.bKg), when (p.weaker) { null -> null; p.a -> "a"; else -> "b" }, p.text)
    }

    /** Uma linha por cartão, para o relatório do aparelho comparar com a página. A sequência já vai nas recompensas. */
    fun lines(): List<String> = listOf(
        blocks.filter { it.label != "Sequência" }.joinToString(" | ") { "${it.label} ${it.value} ${it.hint}".trim() }, heat.said,
        listOf(volume.now, volume.before, volume.change, volume.weeks.joinToString(" ") { it.label }, volume.foot).joinToString(" | "),
        (listOf(series.intro) + series.rows.map { it.said }).joinToString(" | "), (groups.rows.map { it.said } + groups.untrained).joinToString(" | "),
        (listOf(recovery.intro) + recovery.rows.flatMap { listOf(it.said, it.note) }).joinToString(" | "), balance.joinToString(" | ") { "${it.a} ${it.b} ${it.weaker} ${it.text}" },
    )

    private companion object {
        val SPAN = mapOf(WeekStart.MONDAY to "segunda a domingo", WeekStart.SUNDAY to "domingo a sábado", WeekStart.SATURDAY to "sábado a sexta")
        val FIRST = mapOf(WeekStart.MONDAY to "segunda", WeekStart.SUNDAY to "domingo", WeekStart.SATURDAY to "sábado")
        val WEEKDAYS = listOf("segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo")

        /** Nomes curtos para caber na coluna. */
        fun shortName(group: String) = group.removePrefix("Pernas (").removeSuffix(")").replace("Posterior/Glúteo", "Posterior/glúteo")

        /** "hoje às 18h", "amanhã às 7h", "quinta às 9h". */
        fun readyText(ms: Long, now: Moment): String {
            val day = Dates.keyAt(ms, now.zone)
            val name = when (day) { now.today -> "hoje"; Dates.addDays(now.today, 1) -> "amanhã"; else -> WEEKDAYS[Dates.weekday(day)] }
            return "$name às ${Dates.hourAt(ms, now.zone)}h"
        }

        /** O que entra na soma, com o aviso de quando o peso do corpo é suposto. */
        fun basis(data: QueryData): String {
            val body = data.volume?.bodyAt != null
            val base = "Carga anotada × repetições das séries de trabalho${if (data.volume?.warmup == true) " e de aquecimento" else ""}${if (body) ", mais o peso do corpo na barra fixa e nas paralelas" else ""}. " +
                "Por lado conta os dois lados; com dois halteres, vale o peso que você anotou."
            if (!body) return base
            val uses = data.workouts.firstOrNull { w -> w.entries.any { it.mode == Mode.REPS && (Metrics.liftsBodyweight(it.name) || Load.isAssisted(it.name)) } } ?: return base
            val first = data.weighIns.minOfOrNull { it.date }
                ?: return if ((data.profileKg ?: 0.0) != 0.0) "$base Sem pesagens, usa o peso do Perfil em todas as datas." else "$base Falta o seu peso para somar o do corpo."
            return if (uses.date < first) "$base Nos treinos antes da primeira pesagem (${Dates.dayMonth(first)}/${first.take(4)}), usa o peso dela." else base
        }
    }
}
