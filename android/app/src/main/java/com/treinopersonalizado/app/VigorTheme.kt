package com.treinopersonalizado.app

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ProvideTextStyle
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.Density
import com.treinopersonalizado.core.data.ThemeChoice

/** As mesmas cores de app/src/index.css, conferidas por VigorThemeTest. `primary` vem à parte: é a cor que a pessoa escolhe. */
internal data class Palette(
    val page: Color, val surface: Color, val surface2: Color, val line: Color, val ink: Color, val muted: Color, val faint: Color,
    val success: Color, val warning: Color, val danger: Color, val info: Color
)

internal enum class Season(val wire: String) { HALLOWEEN("halloween"), NATAL("natal") }

private fun c(hex: Long) = Color(0xFF000000 or hex)

internal object Palettes {
    private val DARK = Palette(c(0x000000), c(0x111111), c(0x1f1f1f), c(0x262626), c(0xf5f5f5), c(0xa3a3a3), c(0x8c8c8c), c(0x059669), c(0xd97706), c(0xe11d48), c(0x93c5fd))
    private val LIGHT = Palette(c(0xf4f4f5), c(0xffffff), c(0xe9e9ec), c(0xdcdce0), c(0x111111), c(0x52525b), c(0x63636d), c(0x047857), c(0xb45309), c(0xbe123c), c(0x1d4ed8))

    private fun Palette.grounds(page: Long, surface: Long, surface2: Long, line: Long) = copy(page = c(page), surface = c(surface), surface2 = c(surface2), line = c(line))

    fun of(dark: Boolean, season: Season?): Palette = when (season) {
        null -> if (dark) DARK else LIGHT
        Season.HALLOWEEN -> if (dark) DARK.grounds(0x09060d, 0x140e1b, 0x221a2c, 0x2e2439) else LIGHT.grounds(0xf8f3ec, 0xfffdf9, 0xefe5d8, 0xe3d5c3)
        Season.NATAL -> if (dark) DARK.grounds(0x050b08, 0x0d1612, 0x17231d, 0x213128) else LIGHT.grounds(0xf7f5ef, 0xfffefb, 0xece8dc, 0xddd7c6)
    }
}

internal val LocalPalette = staticCompositionLocalOf { Palettes.of(dark = true, season = null) }

/** A aparência que a página usa agora (Look, em native-screens.ts). */
internal data class Look(val theme: ThemeChoice, val season: Season?, val accent: Color, val textPercent: Int)

@Composable
internal fun isDark(theme: ThemeChoice): Boolean = when (theme) {
    ThemeChoice.SYSTEM -> isSystemInDarkTheme()
    ThemeChoice.DARK -> true
    ThemeChoice.LIGHT -> false
}

/** O tamanho do texto do app soma-se ao do Android, como na página. */
@Composable
internal fun VigorTheme(look: Look, dark: Boolean, content: @Composable () -> Unit) {
    val p = Palettes.of(dark, look.season)
    val base = if (dark) darkColorScheme() else lightColorScheme()
    val colors = base.copy(
        primary = look.accent, onPrimary = Color.White, background = p.page, onBackground = p.ink, surface = p.page, onSurface = p.ink,
        surfaceVariant = p.surface2, onSurfaceVariant = p.muted, outline = p.line, outlineVariant = p.line, error = p.danger
    )
    val density = LocalDensity.current
    CompositionLocalProvider(LocalPalette provides p, LocalDensity provides Density(density.density, density.fontScale * look.textPercent / 100f)) {
        // sem o espaço extra entre letras do Material: a página não tem
        MaterialTheme(colorScheme = colors) { ProvideTextStyle(TextStyle.Default, content) }
    }
}
