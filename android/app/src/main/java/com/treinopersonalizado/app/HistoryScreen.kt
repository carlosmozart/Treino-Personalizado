package com.treinopersonalizado.app

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.treinopersonalizado.core.training.EntryLine
import com.treinopersonalizado.core.training.History
import com.treinopersonalizado.core.training.HistoryMonth
import com.treinopersonalizado.core.training.LoggedActivity
import com.treinopersonalizado.core.training.SetLine
import com.treinopersonalizado.core.training.Trend
import com.treinopersonalizado.core.training.Workout

/** KT17: o Histórico do Progresso, em lista, só para ver. */
@Composable
internal fun HistoryScreen(state: HistoryState, onBack: () -> Unit, onRetry: () -> Unit) = ScreenFrame("Histórico", onBack) {
    when (state) {
        HistoryState.Loading -> Message("Lendo os treinos…")
        HistoryState.NotMoved -> Message("Esta tela lê o banco novo. Passe para ele em Perfil › Sobre. Até lá, veja os treinos em Progresso › Histórico.")
        HistoryState.Failed -> Message("Não foi possível ler os treinos. Eles continuam guardados; veja em Progresso › Histórico.") { Action("Tentar de novo", onRetry) }
        is HistoryState.Ready -> if (state.history.months.isEmpty()) Message("Nenhum treino registrado ainda. Os treinos concluídos aparecem aqui.") else Months(state.history)
    }
}

@Composable
private fun Message(text: String, action: @Composable () -> Unit = {}) =
    Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) { Notice(text); action() }

@Composable
private fun Months(history: History) {
    // um aberto por vez, como na página
    var open by rememberSaveable { mutableStateOf<String?>(null) }
    LazyColumn(contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item("aviso") { Body("Só para ver. Para corrigir, repetir ou apagar um treino, volte e use o Histórico de sempre.") }
        for (m in history.months) {
            item("mes ${m.month}") { MonthTitle(m) }
            items(m.workouts, { "treino ${it.id}" }) { w -> WorkoutRow(history, w, open == w.id) { open = if (open == w.id) null else w.id } }
            items(m.activities, { "atividade ${it.id}" }) { ActivityRow(it) }
        }
    }
}

@Composable
private fun MonthTitle(m: HistoryMonth) =
    Text(m.heading, Modifier.padding(top = 12.dp).semantics { heading() }, color = LocalPalette.current.muted, fontSize = 14.sp, fontWeight = FontWeight.Bold)

@Composable
private fun WorkoutRow(history: History, w: Workout, open: Boolean, onToggle: () -> Unit) {
    val p = LocalPalette.current
    val meta = remember(history, w) { history.meta(w) }
    Column(Modifier.fillMaxWidth().clip(CARD).background(p.surface).border(1.dp, p.line, CARD)) {
        Row(
            Modifier.fillMaxWidth().heightIn(min = 56.dp).clickable(onClickLabel = if (open) "fechar" else "abrir", role = Role.Button, onClick = onToggle)
                .semantics { stateDescription = if (open) "aberto" else "fechado" }.padding(horizontal = 16.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Column(Modifier.widthIn(min = 40.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Text("${History.dayOf(w.date)}", color = p.ink, fontSize = 20.sp, fontWeight = FontWeight.Black)
                Text(History.weekday(w.date), color = p.muted, fontSize = 12.sp)
            }
            Column(Modifier.weight(1f)) {
                Text(history.title(w), color = p.ink, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                Body(meta)
            }
            Icon(painterResource(if (open) R.drawable.ic_subir else R.drawable.ic_descer), null, Modifier.size(20.dp), tint = p.faint)
        }
        if (open) {
            // as setas e os recordes olham o histórico todo: só para o treino aberto
            val lines = remember(history, w) { history.entries(w) }
            HorizontalDivider(color = p.line)
            Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                lines.forEach { EntryRow(it) }
                history.heart(w)?.let { Body(it) }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun EntryRow(e: EntryLine) {
    val p = LocalPalette.current
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        // lado a lado quando cabe; senão, o resultado desce
        FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(e.name, Modifier.padding(end = 12.dp), color = p.ink, fontSize = 14.sp, lineHeight = 20.sp)
            Text(e.text, color = p.muted, fontSize = 14.sp, lineHeight = 20.sp)
        }
        if (e.sets.isNotEmpty()) FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) { e.sets.forEach { SetMark(it) } }
        e.notes.forEach { Text("✎ $it", color = p.muted, fontSize = 12.sp, lineHeight = 16.sp, fontStyle = FontStyle.Italic) }
    }
}

@Composable
private fun SetMark(s: SetLine) {
    val p = LocalPalette.current
    val said = listOfNotNull(s.text, if (s.warmup) "aquecimento" else null, s.trend?.let(::spoken), if (s.record.isEmpty()) null else "recorde: ${s.record}").joinToString(", ")
    Row(Modifier.clearAndSetSemantics { contentDescription = said }, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(s.text, color = if (s.warmup) p.faint else p.muted, fontSize = 12.sp, lineHeight = 16.sp)
        when (s.trend) {
            Trend.UP -> Arrow("↑", p.success)
            Trend.SAME -> Arrow("=", p.faint)
            Trend.DOWN -> Arrow("↓", p.warning)
            else -> Unit
        }
        if (s.record.isNotEmpty()) Icon(painterResource(R.drawable.ic_trofeu), null, Modifier.size(14.dp), tint = p.warning)
    }
}

private fun spoken(t: Trend) = when (t) { Trend.UP -> "melhor que da última vez"; Trend.SAME -> "igual à última vez"; Trend.DOWN -> "abaixo da última vez"; Trend.FIRST -> "primeira vez" }

@Composable
private fun Arrow(text: String, color: androidx.compose.ui.graphics.Color) = Text(text, color = color, fontSize = 12.sp, lineHeight = 16.sp, fontWeight = FontWeight.Black)

@Composable
private fun ActivityRow(a: LoggedActivity) {
    val p = LocalPalette.current
    Column(Modifier.fillMaxWidth().clip(CARD).background(p.surface).border(1.dp, p.line, CARD).heightIn(min = TOUCH).padding(horizontal = 16.dp, vertical = 8.dp)) {
        Text(a.title, color = p.ink, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
        Body(a.whenText)
    }
}
