package com.treinopersonalizado.app

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.treinopersonalizado.core.training.BalanceRow
import com.treinopersonalizado.core.training.GroupsView
import com.treinopersonalizado.core.training.HeatView
import com.treinopersonalizado.core.training.RecoveryRow
import com.treinopersonalizado.core.training.RecoveryStatus
import com.treinopersonalizado.core.training.RecoveryView
import com.treinopersonalizado.core.training.SetStatus
import com.treinopersonalizado.core.training.SetsRow
import com.treinopersonalizado.core.training.SetsView
import com.treinopersonalizado.core.training.Stats
import com.treinopersonalizado.core.training.StatsBlock
import com.treinopersonalizado.core.training.VolumeView
import org.json.JSONArray

/** Os cartões que já existem em Kotlin, com o nome que a página dá (progress-layout.ts). */
internal enum class StatsCard(val wire: String) { HEAT("calor"), VOLUME("volume"), SETS("series"), GROUPS("grupos"), RECOVERY("recuperacao"), BALANCE("equilibrio") }

/** Os escolhidos pela pessoa, na ordem dela. O que ainda só existe na página fica de fora. */
internal fun statsCards(list: JSONArray): List<StatsCard> = List(list.length()) { list.getString(it) }.mapNotNull { id -> StatsCard.entries.firstOrNull { it.wire == id } }

/** KT17: as Estatísticas do Progresso, só para ver. */
@Composable
internal fun StatsScreen(state: ReadState<Stats>, cards: List<StatsCard>, onBack: () -> Unit, onRetry: () -> Unit) =
    ReadFrame("Estatísticas", "Progresso › Estatísticas", state, onBack, onRetry) { s ->
        LazyColumn(contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            item("aviso") { Body("Só para ver. Evolução por exercício, desafios, relógio, retrospectiva e ajustes continuam na tela de sempre.") }
            item("numeros") { Blocks(s.blocks) }
            items(cards, { it.wire }) { card ->
                when (card) {
                    StatsCard.HEAT -> Card("Últimos 6 meses") { Heat(s.heat) }
                    StatsCard.VOLUME -> Card("Volume semanal") { Volume(s.volume) }
                    StatsCard.SETS -> Card("Séries da semana") { Sets(s.series) }
                    StatsCard.GROUPS -> Card("Séries por grupo (30 dias)") { Groups(s.groups) }
                    StatsCard.RECOVERY -> Card("Recuperação por músculo") { Recovered(s.recovery) }
                    StatsCard.BALANCE -> Card("Equilíbrio entre exercícios") { Balance(s.balance) }
                }
            }
        }
    }

/** De dois em dois; o último, que tem o texto mais longo, na largura toda. Com letra grande, um por linha: "Sequência" não cabe em meia tela. */
@Composable
private fun Blocks(blocks: List<StatsBlock>) = Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
    for (pair in blocks.chunked(if (LocalDensity.current.fontScale > 1.3f) 1 else 2)) Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        for (b in pair) Block(b, Modifier.weight(1f).fillMaxHeight())
    }
}

@Composable
private fun Block(b: StatsBlock, modifier: Modifier) {
    val p = LocalPalette.current
    Column(modifier.clip(CARD).background(p.surface).border(1.dp, p.line, CARD).padding(16.dp).semantics(mergeDescendants = true) { }) {
        Body(b.label)
        Text(b.value, color = p.ink, fontSize = 30.sp, lineHeight = 36.sp, fontWeight = FontWeight.Black)
        if (b.hint.isNotEmpty()) Foot(b.hint)
    }
}

@Composable
private fun Foot(text: String) = Text(text, color = LocalPalette.current.faint, fontSize = 12.sp, lineHeight = 16.sp)

@Composable
private fun Heat(h: HeatView) {
    val primary = MaterialTheme.colorScheme.primary
    val colors = mapOf('0' to LocalPalette.current.surface2, '1' to primary.copy(alpha = 0.35f), '2' to primary.copy(alpha = 0.7f), '3' to primary)
    // um desenho só: 182 quadradinhos não precisam ser 182 elementos
    Box(Modifier.fillMaxWidth().aspectRatio(h.weeks.size / 7f).clearAndSetSemantics { contentDescription = h.said }.drawBehind {
        val step = size.width / h.weeks.size
        val gap = 3.dp.toPx()
        h.weeks.forEachIndexed { x, week ->
            week.forEachIndexed { y, level -> colors[level]?.let { drawRoundRect(it, Offset(x * step, y * step), Size(step - gap, step - gap), CornerRadius(3.dp.toPx())) } }
        }
    })
    Foot(h.text)
}

@Composable
private fun Volume(v: VolumeView) {
    val p = LocalPalette.current
    val primary = MaterialTheme.colorScheme.primary
    Body("Esta semana: ${v.now} · semana passada: ${v.before}")
    if (v.change.isNotEmpty()) Text("${v.change} contra a semana passada", color = if (v.up) p.success else p.warning, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
    val max = maxOf(1L, v.weeks.maxOf { it.kg })
    Row(Modifier.fillMaxWidth().clearAndSetSemantics { contentDescription = v.said }, horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.Bottom) {
        // a data de uma semana sim, outra não, usa o espaço das duas
        for ((i, pair) in v.weeks.chunked(2).withIndex()) Column(Modifier.weight(1f), horizontalAlignment = Alignment.End) {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.Bottom) {
                pair.forEachIndexed { j, w ->
                    val current = i * 2 + j == v.weeks.lastIndex
                    Box(Modifier.weight(1f).height((w.kg.toFloat() / max * 80).coerceAtLeast(2f).dp).clip(RoundedCornerShape(topStart = 4.dp, topEnd = 4.dp)).background(if (current) primary else primary.copy(alpha = 0.4f)))
                }
            }
            // a data não cresce além da coluna dela; o leitor de tela já fala os números
            Text(pair.last().label, color = p.faint, fontSize = with(LocalDensity.current) { minOf(12.sp.toPx(), 17.dp.toPx()).toSp() }, letterSpacing = 0.sp, maxLines = 1, softWrap = false)
        }
    }
    Foot(v.foot)
}

/** A barra de uma linha. `from` e `to`: a faixa marcada atrás. */
@Composable
private fun Bar(share: Float, color: Color, from: Float = 0f, to: Float = 0f) {
    val p = LocalPalette.current
    Box(Modifier.fillMaxWidth().height(10.dp).clip(CircleShape).background(p.surface2).drawBehind {
        val round = CornerRadius(size.height / 2)
        if (to > from) drawRoundRect(p.success.copy(alpha = 0.2f), Offset(size.width * from, 0f), Size(size.width * (to - from), size.height), round)
        if (share > 0f) drawRoundRect(color, Offset.Zero, Size(size.width * share.coerceAtMost(1f), size.height), round)
    })
}

/** Uma linha com nome, valor e barra; o leitor de tela fala `said` e mais nada. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Line(said: String, name: String, value: @Composable () -> Unit, bar: @Composable ColumnScope.() -> Unit) =
    Column(Modifier.fillMaxWidth().clearAndSetSemantics { contentDescription = said }, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(name, Modifier.padding(end = 8.dp), color = LocalPalette.current.ink, fontSize = 14.sp, lineHeight = 20.sp, fontWeight = FontWeight.SemiBold)
            value()
        }
        bar()
    }

@Composable
private fun Sets(v: SetsView) {
    val p = LocalPalette.current
    Body(v.intro)
    for (r in v.rows) {
        val scale = maxOf(r.max * 1.25f, r.sets.toFloat(), 1f)
        Line(r.said, r.group, {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("${r.sets} / ${r.min}–${r.max}", color = p.ink, fontSize = 14.sp, lineHeight = 20.sp)
                Text(r.note, color = tone(r, p.muted), fontSize = 12.sp, lineHeight = 16.sp, fontWeight = FontWeight.SemiBold)
            }
        }) { Bar(r.sets / scale, tone(r, MaterialTheme.colorScheme.primary.copy(alpha = 0.6f)), r.min / scale, r.max / scale) }
    }
}

@Composable
private fun tone(r: SetsRow, missing: Color) = when (r.status) { SetStatus.MISSING -> missing; SetStatus.IN_RANGE -> LocalPalette.current.success; SetStatus.ABOVE -> LocalPalette.current.info }

@Composable
private fun Groups(v: GroupsView) {
    if (v.rows.isEmpty()) Body("Sem séries registradas no período.")
    val max = v.rows.firstOrNull()?.sets ?: 1
    for (r in v.rows) Line(r.said, r.group, { Body("${r.sets}") }) { Bar(r.sets.toFloat() / max, MaterialTheme.colorScheme.primary) }
    if (v.untrained.isNotEmpty()) {
        Text("Sem treino no período", color = LocalPalette.current.muted, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
        Body(v.untrained.joinToString(" · "))
    }
}

@Composable
private fun Recovered(v: RecoveryView) {
    Body(v.intro)
    for (r in v.rows) Line(r.said, r.name, { Body("${r.percent}%") }) {
        Bar(maxOf(4, r.percent) / 100f, tone(r))
        if (r.note.isNotEmpty()) Foot(r.note)
    }
}

@Composable
private fun tone(r: RecoveryRow) = LocalPalette.current.let { p -> when (r.status) { RecoveryStatus.READY -> p.success; RecoveryStatus.RECOVERING -> p.warning; RecoveryStatus.TIRED -> p.danger } }

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Balance(rows: List<BalanceRow>) {
    val p = LocalPalette.current
    if (rows.isEmpty()) Body("Compara supino reto com remada curvada, agachamento com terra e supino com desenvolvimento (com barra), pelo 1RM estimado dos últimos 4 meses. Faça os dois de um par para ver.")
    rows.forEachIndexed { i, r ->
        if (i > 0) HorizontalDivider(color = p.line)
        Column(Modifier.fillMaxWidth().semantics(mergeDescendants = true) { }) {
            FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text(r.a, Modifier.padding(end = 8.dp), color = if (r.weaker == "a") p.warning else p.ink, fontSize = 14.sp, lineHeight = 20.sp, fontWeight = FontWeight.SemiBold)
                Text(r.b, color = if (r.weaker == "b") p.warning else p.ink, fontSize = 14.sp, lineHeight = 20.sp, fontWeight = FontWeight.SemiBold)
            }
            Body(r.text)
        }
    }
    Foot("1RM estimado pelas séries de até 12 repetições. Referência geral, só para orientar.")
}
