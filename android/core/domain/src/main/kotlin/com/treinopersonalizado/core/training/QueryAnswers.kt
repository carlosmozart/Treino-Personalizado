package com.treinopersonalizado.core.training

/**
 * As consultas do KT15.1 no formato de query-compare.ts, para comparar com a página: valores simples,
 * listas e mapas. O contrato e o relatório do celular usam este mesmo formato.
 */
object QueryAnswers {
    fun of(data: QueryData, now: Moment): Map<String, Any?> {
        val today = now.today
        val keys = data.workouts.flatMap { w -> w.entries.map { it.key } }.distinct()
        val records = RecordIndex(data.workouts)
        val totals = Reports.totals(data, today)
        val weeks = Reports.weeklySets(data, today)
        val body = data.profileKg ?: 0.0
        val history = History(data.workouts, volume = data.volume, weekStart = data.training.settings.weekStart)
        return mapOf(
            "recuperacao" to Recovery.of(data, now).map { mapOf("group" to it.group, "percent" to it.percent, "status" to it.status.wire, "ready" to it.readyAt?.let { at -> Dates.minuteAt(at, now.zone) }, "last" to it.lastDate) },
            "numeros" to mapOf("workouts" to totals.workouts, "month" to totals.thisMonth, "weight30d" to totals.weight30d),
            "mapa" to Reports.heatmap(data, today).map { week -> "${week[0].date} ${week.joinToString("") { if (it.future) "-" else it.level.toString() }}" },
            "grupos" to Reports.muscleBalance(data, today).map { "${it.group} ${it.sets}" },
            "sem treino" to Reports.untrained(data, today),
            "volume da semana" to Reports.weeklyVolume(data, today).map { mapOf("start" to it.start, "end" to it.end, "volume" to it.volume, "workouts" to it.workouts) },
            "meses" to Reports.byMonth(data.workouts).map { (month, list) -> "$month: ${list.joinToString(" ") { it.id }}" },
            "series da semana" to weeks.map { "${it.group} ${it.sets}/${it.min}-${it.max} ${it.status.text} ${it.missing}" },
            "mais espaco" to Reports.mostRoom(weeks)?.group,
            "resumos" to Reports.recaps(data, today).map {
                mapOf("kind" to if (it.monthly) "mes" else "semana", "from" to it.from, "to" to it.to, "label" to it.label, "workouts" to it.workouts, "days" to it.days, "volume" to it.volume, "records" to it.records, "top" to it.topGroup)
            },
            "retrospectiva" to YearReview.years(data.workouts).map { review(YearReview.of(data, it, now)) },
            "historico" to history.lines(),
            "calendario" to history.calendarLines(today),
            "estatisticas" to Stats(data, now).lines(),
            "recordes" to data.workouts.map { w -> w.entries.joinToString("|") { e -> records.of(e).joinToString("+") { it.wire } } },
            "repeticoes" to keys.map { key -> mapOf("key" to key, "marks" to Strength.repRecords(data.workouts, key).map { mapOf("reps" to it.reps, "weight" to it.weight, "date" to it.date, "estimate" to it.estimate) }) },
            "exercicio" to keys.map { key -> Strength.outlook(data.workouts, key)?.let { outlook(key, it) } },
            "niveis" to Strength.bestLifts(data.workouts, "").map { (lift, kg) ->
                mapOf("lift" to lift.wire, "kg" to kg, "level" to Strength.level(lift, kg, body, data.sex)?.let { listOf(it.level.label, it.ratio, it.nextKg) })
            },
            "equilibrio" to Strength.balance(data.workouts, today).map { mapOf("a" to it.a.wire, "b" to it.b.wire, "aKg" to it.aKg, "bKg" to it.bKg, "weaker" to it.weaker?.wire, "gap" to it.gap, "text" to it.text) },
            "meta" to data.goal?.let { Health.goalProgress(it, body) }?.let { g ->
                mapOf("percent" to g.percent, "maintenance" to g.maintenance, "remaining" to g.remaining, "marks" to g.marks.map { listOf(it.percent, it.weight, it.reached) })
            },
            "ritmo" to Health.weightPace(data.weighIns, today, data.goal)?.let { listOf(it.kgPerWeek, it.percentPerWeek, it.status.text, it.range, it.weighIns) },
            "tendencia do peso" to Health.weightTrend(data.weighIns).map { listOf(it.date, it.trend, it.count) },
            "calorias" to data.workouts.map { w -> Calories.of(w, body, data.restSeconds)?.let { listOf(it.kcal, it.measured, it.strengthMinutes) } },
        )
    }

    private fun set(s: TrainingSet) = listOf(s.reps, s.weight)

    private fun outlook(key: String, o: Outlook) = mapOf(
        "key" to key, "last" to o.lastDate, "set" to set(o.last), "mode" to o.mode.wire, "before" to o.before?.let { listOf(set(it.before!!), it.trend.wire) },
        "label" to o.recordLabel, "recordDate" to o.recordDate, "record" to set(o.record),
    )

    private fun review(r: YearReview) = mapOf(
        "year" to r.year, "workouts" to r.workouts, "days" to r.days, "hours" to r.hours, "tons" to r.tons, "tonsLike" to r.tonsLike,
        "signature" to r.signature?.let { listOf(it.name, it.sessions, it.sets, it.group) }, "records" to r.records,
        "biggestRecord" to r.biggestRecord?.let { listOf(it.name, it.weight, it.reps) }, "weekday" to r.favoriteWeekday, "part" to r.favoritePart,
        "month" to r.bestMonth?.toList(), "weight" to r.weight?.let { listOf(it.from, it.to, it.change) }, "title" to r.personality.title, "text" to r.personality.text,
    )
}
