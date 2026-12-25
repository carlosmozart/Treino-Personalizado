package com.treinopersonalizado.app

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.treinopersonalizado.core.training.CalendarDay
import com.treinopersonalizado.core.training.CalendarMonth

private val CELL = RoundedCornerShape(8.dp)
/** Com a letra maior que isto, o nome do treino não cabe no quadradinho: fica só o número, e o resto aparece ao tocar. */
private const val ROOMY = 1.3f

@Composable
internal fun ViewChoice(calendar: Boolean, onChoose: (Boolean) -> Unit) = Row(
    Modifier.fillMaxWidth().padding(top = 8.dp).clip(CONTROL).background(LocalPalette.current.surface2).padding(4.dp).selectableGroup(), horizontalArrangement = Arrangement.spacedBy(4.dp)
) {
    val p = LocalPalette.current
    for (choice in listOf(false, true)) Box(
        Modifier.weight(1f).heightIn(min = TOUCH).clip(CELL).background(if (choice == calendar) p.surface else Color.Transparent).selectable(choice == calendar, role = Role.Tab) { onChoose(choice) },
        contentAlignment = Alignment.Center
    ) { Text(if (choice) "Calendário" else "Lista", color = if (choice == calendar) p.ink else p.muted, fontSize = 14.sp, fontWeight = FontWeight.SemiBold) }
}

/** O mês em dias, como o da página. Tocar num dia mostra os treinos dele embaixo. */
@Composable
internal fun MonthCalendar(c: CalendarMonth, chosen: String?, onMonth: (Int) -> Unit, onDay: (String) -> Unit) {
    val p = LocalPalette.current
    Column(Modifier.fillMaxWidth().clip(CARD).background(p.surface).border(1.dp, p.line, CARD).padding(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Move(R.drawable.ic_anterior, "Mês anterior", c.back) { onMonth(-1) }
            Column(Modifier.weight(1f).semantics(mergeDescendants = true) { heading(); liveRegion = LiveRegionMode.Polite }, horizontalAlignment = Alignment.CenterHorizontally) {
                Text(c.title, color = p.ink, fontSize = 16.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
                Text(c.summary, color = p.muted, fontSize = 12.sp, textAlign = TextAlign.Center)
            }
            Move(R.drawable.ic_proximo, "Próximo mês", c.forward) { onMonth(1) }
        }
        Row(Modifier.clearAndSetSemantics { }, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            for (l in c.letters) Text(l, Modifier.weight(1f), color = p.faint, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center)
        }
        for (week in c.weeks) Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            for (d in week) if (d == null) Spacer(Modifier.weight(1f)) else Day(d, d.date == chosen, Modifier.weight(1f)) { onDay(d.date) }
        }
    }
}

@Composable
private fun Move(icon: Int, label: String, enabled: Boolean, onClick: () -> Unit) =
    IconButton(onClick, Modifier.heightIn(min = TOUCH), enabled = enabled) { Icon(painterResource(icon), label, Modifier.alpha(if (enabled) 1f else 0.3f), tint = LocalPalette.current.muted) }

@Composable
private fun Day(d: CalendarDay, chosen: Boolean, modifier: Modifier, onClick: () -> Unit) {
    val p = LocalPalette.current
    val primary = MaterialTheme.colorScheme.primary
    val trained = d.workouts.isNotEmpty()
    val ground = if (trained) primary.copy(alpha = 0.15f) else if (d.activities.isNotEmpty()) p.surface2 else Color.Transparent
    Box(
        modifier.fillMaxHeight().heightIn(min = 56.dp).alpha(if (d.future) 0.4f else 1f).clip(CELL).background(ground).then(if (chosen) Modifier.border(2.dp, primary, CELL) else Modifier)
            .selectable(chosen, enabled = !d.future, role = Role.Button, onClick = onClick).semantics { contentDescription = d.label }
    ) {
        // o leitor de tela já ouviu tudo na descrição do dia
        Column(Modifier.fillMaxWidth().padding(2.dp).clearAndSetSemantics { }, horizontalAlignment = Alignment.CenterHorizontally) {
            Text("${d.day}", color = if (d.today) primary else if (trained) p.ink else p.muted, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, textDecoration = if (d.today) TextDecoration.Underline else null)
            if (LocalDensity.current.fontScale <= ROOMY) {
                if (d.title.isNotEmpty()) Small(d.title, p.ink, 2, FontWeight.SemiBold)
                if (d.metric.isNotEmpty()) Small(d.metric, p.muted, 1)
                if (d.activity.isNotEmpty()) Small(d.activity, p.muted, 2)
            }
        }
    }
}

@Composable
private fun Small(text: String, color: Color, lines: Int, weight: FontWeight = FontWeight.Normal) =
    Text(text, Modifier.fillMaxWidth(), color = color, fontSize = 10.sp, lineHeight = 12.sp, fontWeight = weight, textAlign = TextAlign.Center, maxLines = lines, overflow = TextOverflow.Ellipsis)
