package com.treinopersonalizado.core.protocol

import com.treinopersonalizado.core.training.Weekday

enum class ProtocolKind(val wire: String, val label: String) {
    CYCLE("ciclo", "Ciclo"), REPLACEMENT("trt", "Reposição hormonal"), WEIGHT_LOSS("emagrecimento", "Emagrecimento"), TREATMENT("tratamento", "Tratamento"), OTHER("outro", "Outro")
}
enum class Category(val wire: String, val label: String) { HORMONE("hormonio", "Hormônio"), PEPTIDE("peptideo", "Peptídeo"), MEDICINE("medicamento", "Medicamento"), SUPPLEMENT("suplemento", "Suplemento") }
enum class Route(val wire: String, val label: String, val short: String) {
    IM("im", "Intramuscular", "IM"), SC("sc", "Subcutânea", "SC"), ORAL("oral", "Oral", "oral"), TOPICAL("topico", "Tópico (gel, creme)", "tópico"), OTHER("outra", "Outra", "outra");

    val injection get() = this == IM || this == SC
}
/** `byMl`: a concentração por ml faz sentido nesta unidade. */
enum class DoseUnit(val wire: String, val byMl: Boolean = false) { MG("mg", true), MCG("mcg", true), IU("UI", true), ML("ml"), TABLET("comprimido"), DROP("gota") }
enum class Site(val wire: String, val label: String, vararg val routes: Route) {
    GLUTE_L("gluteo-e", "Glúteo esquerdo", Route.IM), GLUTE_R("gluteo-d", "Glúteo direito", Route.IM), THIGH_L("coxa-e", "Coxa esquerda", Route.IM, Route.SC), THIGH_R("coxa-d", "Coxa direita", Route.IM, Route.SC),
    SHOULDER_L("deltoide-e", "Ombro esquerdo", Route.IM), SHOULDER_R("deltoide-d", "Ombro direito", Route.IM), ABDOMEN_L("abdome-e", "Abdome, lado esquerdo", Route.SC), ABDOMEN_R("abdome-d", "Abdome, lado direito", Route.SC),
    OTHER("outro", "Outro local", Route.IM, Route.SC)
}
enum class HealthKind(val wire: String) { SYMPTOMS("sintomas"), PRESSURE("pressao"), EXAM("exame"), NOTE("nota") }

sealed interface DoseSchedule {
    /** A cada N dias, contando do primeiro dia da substância. */
    data class Every(val days: Int) : DoseSchedule
    data class On(val weekdays: List<Weekday>) : DoseSchedule
}

/**
 * O frasco ou a caixa em uso: quanto tinha ao abrir e desde que dia. `openedAt`: foi informado no próprio dia,
 * e as doses registradas antes dessa hora saíram do frasco anterior.
 */
data class Stock(val amount: Double, val unit: DoseUnit, val since: String, val openedAt: String? = null)

data class ProtocolItem(
    val id: String, val name: String, val category: Category, val route: Route, val dose: Double, val unit: DoseUnit, val schedule: DoseSchedule,
    /** Semanas do protocolo em que começa e termina (1 = a primeira); nulas = o protocolo todo. */
    val fromWeek: Int? = null, val toWeek: Int? = null,
    /** Meia-vida informada pela pessoa: o app não tem tabela. */
    val halfLifeHours: Double? = null, val timesPerDay: Int? = null,
    /** O horário de cada dose do dia; vazio = sem horário. */
    val times: List<String>? = null,
    /** Concentração do frasco, na unidade da dose por ml. */
    val perMl: Double? = null, val stock: Stock? = null, val note: String? = null,
) {
    /** Quantas doses no dia previsto. */
    val daily: Int get() = (timesPerDay ?: 1).coerceIn(1, Protocols.MAX_DAILY)

    fun clock(slot: Int): Clock? = times?.getOrNull(slot)?.let(clock::matchEntire)?.destructured?.let { (h, m) -> Clock(h.toInt(), m.toInt()) }?.takeIf { it.hour <= 23 && it.minute <= 59 }

    /** Quantos ml dá uma dose, com a concentração do frasco. */
    val volume: Double? get() = perMl?.takeIf { it > 0 && unit.byMl }?.let { dose / it }

    private companion object { val clock = Regex("([0-9]{2}):([0-9]{2})") }
}

data class Clock(val hour: Int, val minute: Int) { val text get() = "${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}" }

/** Sem `weeks` é contínuo. `endedOn`: encerrado à mão neste dia. */
data class Protocol(val id: String, val name: String, val kind: ProtocolKind, val startDate: String, val items: List<ProtocolItem>, val weeks: Int? = null, val endedOn: String? = null, val note: String? = null)

/** `at`: quando foi registrada. `slot`: qual das doses do dia (0 = a primeira). Sem protocolo é avulsa. */
data class Dose(
    val id: String, val date: String, val at: String, val name: String, val dose: Double, val unit: DoseUnit, val route: Route,
    val protocolId: String? = null, val itemId: String? = null, val site: Site? = null, val note: String? = null, val slot: Int = 0,
)

data class Pressure(val sys: Double, val dia: Double, val pulse: Double? = null) {
    /** A partir de 14 por 9: o app só destaca, sem diagnosticar. */
    val high get() = sys >= 140 || dia >= 90
}
data class ExamValue(val name: String, val value: Double, val unit: String)
data class HealthEntry(val id: String, val date: String, val kind: HealthKind, val symptoms: List<String> = emptyList(), val text: String? = null, val pressure: Pressure? = null, val exam: List<ExamValue> = emptyList())

/** Tudo o que é da seção, sempre só um registro do que a pessoa informa. */
data class ProtocolData(val protocols: Map<String, Protocol> = emptyMap(), val doses: Map<String, Dose> = emptyMap(), val health: Map<String, HealthEntry> = emptyMap())
