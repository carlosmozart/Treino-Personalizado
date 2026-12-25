package com.treinopersonalizado.app

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

internal val CARD = RoundedCornerShape(16.dp)
internal val CONTROL = RoundedCornerShape(12.dp)
/** O menor alvo de toque confortável. */
internal val TOUCH = 48.dp

/** O fundo, a seta de voltar e o título das telas em Kotlin. */
@Composable
internal fun ScreenFrame(title: String, onBack: () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    val p = LocalPalette.current
    Column(Modifier.fillMaxSize().background(p.page).safeDrawingPadding(), horizontalAlignment = Alignment.CenterHorizontally) {
        Column(Modifier.widthIn(max = 576.dp).fillMaxSize()) {
            Row(Modifier.fillMaxWidth().padding(4.dp), verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = onBack, Modifier.heightIn(min = TOUCH)) { Icon(painterResource(R.drawable.ic_voltar), "Voltar", tint = p.ink) }
                Text(title, Modifier.semantics { heading() }, color = p.ink, fontSize = 24.sp, fontWeight = FontWeight.Black)
            }
            content()
        }
    }
}

/** Uma tela que só lê o banco novo: esperando, sem banco, com falha ou com o conteúdo. `usual`: onde a página mostra o mesmo. */
@Composable
internal fun <T> ReadFrame(title: String, usual: String, state: ReadState<T>, onBack: () -> Unit, onRetry: () -> Unit, content: @Composable (T) -> Unit) = ScreenFrame(title, onBack) {
    when (state) {
        ReadState.Loading -> Message("Lendo os treinos…")
        ReadState.NotMoved -> Message("Esta tela lê o banco novo. Passe para ele em Perfil › Sobre. Até lá, veja em $usual.")
        ReadState.Failed -> Message("Não foi possível ler os treinos. Eles continuam guardados; veja em $usual.") { Action("Tentar de novo", onRetry) }
        is ReadState.Ready -> content(state.value)
    }
}

@Composable
internal fun Message(text: String, action: @Composable () -> Unit = {}) =
    Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) { Notice(text); action() }

@Composable
internal fun Card(title: String, content: @Composable ColumnScope.() -> Unit) {
    val p = LocalPalette.current
    Column(Modifier.fillMaxWidth().clip(CARD).background(p.surface).border(1.dp, p.line, CARD).padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(title, Modifier.semantics { heading() }, color = p.ink, fontSize = 18.sp, fontWeight = FontWeight.Bold)
        content()
    }
}

@Composable
internal fun Body(text: String) = Text(text, color = LocalPalette.current.muted, fontSize = 14.sp, lineHeight = 20.sp)

/** O leitor de tela fala assim que aparece. */
@Composable
internal fun Notice(text: String) = Text(text, Modifier.semantics { liveRegion = LiveRegionMode.Polite }, color = LocalPalette.current.ink, fontSize = 14.sp, lineHeight = 20.sp)

@Composable
internal fun Action(label: String, onClick: () -> Unit) = Box(
    Modifier.fillMaxWidth().heightIn(min = TOUCH).clip(CONTROL).background(LocalPalette.current.surface2).clickable(role = Role.Button, onClick = onClick).padding(horizontal = 16.dp, vertical = 12.dp),
    contentAlignment = Alignment.CenterStart
) { Text(label, color = LocalPalette.current.ink, fontSize = 16.sp, fontWeight = FontWeight.SemiBold) }
