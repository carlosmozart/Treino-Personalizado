package com.treinopersonalizado.app

import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withLink
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.treinopersonalizado.core.data.ThemeChoice

private val THEMES = listOf(ThemeChoice.SYSTEM to "Sistema", ThemeChoice.LIGHT to "Claro", ThemeChoice.DARK to "Escuro")

@Composable
internal fun AboutScreen(input: AboutInput, theme: ThemeChoice, state: AboutState, onTheme: (ThemeChoice) -> Unit, onBack: () -> Unit, onReport: () -> Unit) {
    val context = LocalContext.current
    var message by rememberSaveable { mutableStateOf("") }
    val open = { url: String -> message = if (openWeb(context, url)) "" else "Nenhum navegador abriu o endereço." }

    ScreenFrame("Sobre", onBack) {
        Column(
            Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            Card("Versão ${input.version}") {
                Body("Ilustrações dos exercícios: Everkinetic (CC BY-SA 4.0), detalhes em Créditos e licenças.")
            }
            Card("Tema") {
                when (state.editable) {
                    null -> Body("Lendo a sua escolha…")
                    false -> Body("Por enquanto o tema muda em Perfil › Aparência. Aqui, só depois de passar para o banco novo.")
                    true -> ThemeRow(theme, onTheme)
                }
                if (state.failed) Notice("Não foi possível gravar o tema. Continua o de antes.")
            }
            Card("Novidades") {
                input.notes.forEachIndexed { i, n ->
                    Expandable("Versão ${n.version}", startOpen = i == 0) { n.items.forEach { Bullet(it) } }
                }
            }
            Card("Créditos e licenças") {
                input.credits.forEach { s -> Expandable(s.title) { s.paragraphs.forEach { Linked(it, open) } } }
            }
            Card("Ajudar a melhorar") {
                Action("Gerar relatório", onReport)
                input.problemUrl?.let { url -> Action("Relatar um problema") { open(url) } }
                input.errors?.let { text -> Action("Copiar registro de erros") { message = if (copy(context, text)) "Registro copiado." else "Não foi possível copiar." } }
                if (message.isNotEmpty()) Notice(message)
            }
        }
    }
}

/** As opções quebram de linha quando o texto é grande, em vez de cortar. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ThemeRow(theme: ThemeChoice, onTheme: (ThemeChoice) -> Unit) {
    val p = LocalPalette.current
    FlowRow(Modifier.fillMaxWidth().clip(CONTROL).background(p.surface2).padding(4.dp).selectableGroup(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        for ((choice, label) in THEMES) {
            val on = theme == choice
            Box(
                Modifier.weight(1f).heightIn(min = TOUCH).clip(RoundedCornerShape(8.dp)).background(if (on) MaterialTheme.colorScheme.primary else Color.Transparent)
                    .selectable(on, role = Role.RadioButton) { onTheme(choice) }.padding(horizontal = 8.dp),
                contentAlignment = Alignment.Center
            ) { Text(label, color = if (on) Color.White else p.muted, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, maxLines = 1) }
        }
    }
}

@Composable
private fun Expandable(title: String, startOpen: Boolean = false, content: @Composable ColumnScope.() -> Unit) {
    val p = LocalPalette.current
    var open by rememberSaveable(title) { mutableStateOf(startOpen) }
    Column(Modifier.fillMaxWidth()) {
        Row(
            Modifier.fillMaxWidth().heightIn(min = TOUCH).clickable(onClickLabel = if (open) "fechar" else "abrir", role = Role.Button) { open = !open }
                .semantics { stateDescription = if (open) "aberto" else "fechado" },
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text(title, Modifier.weight(1f), color = p.ink, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
            Text(if (open) "−" else "+", Modifier.clearAndSetSemantics { }, color = p.muted, fontSize = 20.sp)
        }
        if (open) Column(Modifier.padding(bottom = 8.dp), verticalArrangement = Arrangement.spacedBy(6.dp), content = content)
    }
}

@Composable
private fun Bullet(text: String) = Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
    val p = LocalPalette.current
    Text("•", color = p.faint, fontSize = 14.sp, lineHeight = 20.sp)
    Body(text)
}

@Composable
private fun Linked(parts: List<TextPart>, open: (String) -> Unit) {
    val p = LocalPalette.current
    val style = TextLinkStyles(SpanStyle(color = p.info, fontWeight = FontWeight.SemiBold, textDecoration = TextDecoration.Underline))
    Text(buildAnnotatedString {
        for (t in parts) if (t.href == null) append(t.text) else withLink(LinkAnnotation.Clickable(t.href, style) { open(t.href) }) { append(t.text) }
    }, color = p.muted, fontSize = 14.sp, lineHeight = 20.sp)
}

private fun openWeb(context: Context, url: String): Boolean {
    if (!isWebAddress(url)) return false
    return try { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))); true } catch (e: ActivityNotFoundException) { false }
}

private fun copy(context: Context, text: String): Boolean = try {
    context.getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("Registro de erros", text)); true
} catch (e: RuntimeException) { false }
