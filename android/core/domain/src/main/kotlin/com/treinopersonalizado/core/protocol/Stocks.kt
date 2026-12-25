package com.treinopersonalizado.core.protocol

import com.treinopersonalizado.core.training.Dates
import com.treinopersonalizado.core.training.roundKg
import java.util.Locale

/**
 * `applications`: quantas doses previstas ainda cabem. `lastCovered`: a última que o estoque cobre. `shortOn`: a
 * primeira que já não cabe. `enough`: dá até o fim do protocolo.
 */
data class StockLeft(val used: Double, val left: Double, val perDose: Double, val applications: Int, val lastCovered: String?, val shortOn: String?, val enough: Boolean, val low: Boolean)
/** `left` nulo: a unidade ou a concentração mudou depois de informar o frasco, e a conta antiga não vale. */
data class StockView(val stock: Stock, val left: StockLeft?)

/** O frasco em uso: desconta as doses registradas e conta até quando dá. Só conta: não sugere comprar nem mudar dose (protocol-stock.ts). */
object Stocks {
    private const val HORIZON_DAYS = 730
    private const val LOW_APPLICATIONS = 3
    private const val LOW_DAYS = 7

    /** Em ml quando há concentração; sem ela, na unidade da dose. */
    fun unit(i: ProtocolItem): DoseUnit = if (i.unit.byMl && (i.perMl ?: 0.0) > 0) DoseUnit.ML else i.unit

    private fun convert(dose: Double, unit: DoseUnit, item: ProtocolItem, to: DoseUnit): Double? =
        if (unit == to) dose else item.perMl?.takeIf { it > 0 && to == DoseUnit.ML && unit == item.unit && unit.byMl }?.let { dose / it }

    /** Uma dose do item em ml; nula sem concentração. */
    fun inMl(i: ProtocolItem): Double? = convert(i.dose, i.unit, i, DoseUnit.ML)

    fun text(amount: Double, unit: DoseUnit): String = if (unit == DoseUnit.ML) Protocols.volumeText(amount) else Protocols.text(roundKg(amount), unit)

    /** As do item desde que o frasco abriu, e as avulsas com o mesmo nome. */
    private fun used(data: ProtocolData, p: Protocol, item: ProtocolItem, stock: Stock): List<Dose> {
        fun name(text: String) = text.trim().lowercase(Locale.ROOT)
        return Protocols.doses(data).filter { d ->
            (d.date > stock.since || d.date == stock.since && (stock.openedAt == null || d.at > stock.openedAt)) &&
                if (d.protocolId == null) name(d.name) == name(item.name) else d.protocolId == p.id && d.itemId == item.id
        }
    }

    fun view(data: ProtocolData, p: Protocol, item: ProtocolItem, today: String): StockView? {
        val stock = item.stock ?: return null
        val perDose = convert(item.dose, item.unit, item, stock.unit)?.takeIf { it > 0 && stock.unit == unit(item) } ?: return StockView(stock, null)
        val used = used(data, p, item, stock).fold(0.0) { n, d -> n + (convert(d.dose, d.unit, item, stock.unit) ?: 0.0) }
        val left = Math.max(0.0, stock.amount - used)
        val applications = Math.floor((left + 1e-9) / perDose).toInt()

        // as doses de hoje já registradas já saíram do frasco
        val end = Protocols.end(p)
        val from = maxOf(today, p.startDate)
        val until = listOfNotNull(end, Dates.addDays(from, HORIZON_DAYS)).min()
        val ahead = Protocols.due(p, data.doses, Protocols.dates(from, until)).filter { it.item.id == item.id && it.taken == null }.map { it.date }.take(applications + 1).toList()
        val shortOn = ahead.getOrNull(applications)
        val enough = shortOn == null && end != null
        val soon = shortOn != null && Dates.between(today, shortOn) <= LOW_DAYS
        return StockView(stock, StockLeft(used, left, perDose, applications, ahead.take(applications).lastOrNull(), shortOn, enough, !enough && (applications <= LOW_APPLICATIONS || soon)))
    }
}
