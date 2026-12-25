package com.treinopersonalizado.core.protocol

import com.treinopersonalizado.core.training.Dates
import com.treinopersonalizado.core.training.Moment

data class DoseReminder(val id: Int, val at: Long, val title: String, val body: String)

/** `details`: o aviso traz o nome e a dose; sem isso o texto é discreto. `examWeeks`: de quanto em quanto refazer os exames. */
data class ReminderSettings(val on: Boolean, val details: Boolean = false, val examWeeks: Int = 0)

/** Um aviso para cada dose com horário dos próximos dias ainda sem registro (protocol-reminders.ts). */
object DoseReminders {
    /** Os de treino usam 4100 a 4113; o do descanso, 4199. */
    const val FIRST_ID = 4300
    /** O Android limita os alarmes por app. */
    const val MAX = 64
    const val EXAM_ID = FIRST_ID + MAX
    private const val DAYS = 7
    private const val EXAM_HOUR = 9
    private const val DISCREET = "Lembrete"

    fun list(data: ProtocolData, settings: ReminderSettings, now: Moment): List<DoseReminder> {
        if (!settings.on) return emptyList()
        val doses = (0 until DAYS).flatMap { Protocols.due(data, Dates.addDays(now.today, it)) }.filter { it.taken == null }.mapNotNull { d ->
            val time = d.item.clock(d.slot) ?: return@mapNotNull null
            val at = Dates.at(d.date, time.hour, now.zone, time.minute)
            if (!settings.details) return@mapNotNull DoseReminder(0, at, DISCREET, "Hora de registrar sua dose. Toque para abrir o app.")
            val volume = d.item.volume?.let { " (${Protocols.volumeText(it)})" }.orEmpty()
            DoseReminder(0, at, "Hora da dose", "${d.item.name}: ${Protocols.text(d.item.dose, d.item.unit)}$volume${if (d.of > 1) ", ${d.label}" else ""}")
        }.filter { it.at > now.ms }.sortedBy { it.at }.take(MAX).mapIndexed { i, r -> r.copy(id = FIRST_ID + i) }
        val exam = HealthLog.examSchedule(data, settings.examWeeks, now.today).due?.let { Dates.at(it, EXAM_HOUR, now.zone) }?.takeIf { it > now.ms }?.let { at ->
            if (settings.details) DoseReminder(EXAM_ID, at, "Exames de sangue", "Faz ${settings.examWeeks} semanas do último exame. Hora de refazer.")
            else DoseReminder(EXAM_ID, at, DISCREET, "Hora de marcar seus exames. Toque para abrir o app.")
        }
        return doses + listOfNotNull(exam)
    }
}
