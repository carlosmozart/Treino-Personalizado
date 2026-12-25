package com.treinopersonalizado.app

import androidx.compose.ui.graphics.toArgb
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Test

/** As cores das telas em Kotlin são as da página, em todos os temas. */
class VigorThemeTest {
    private val css = File("../../app/src/index.css").readText()

    private fun tokens(selector: String): Map<String, String> {
        val start = css.indexOf("$selector {").also { require(it >= 0) { selector } }
        return Regex("--color-([a-z0-9-]+): (#[0-9a-f]{6})").findAll(css.substring(start, css.indexOf("}", start))).associate { it.groupValues[1] to it.groupValues[2] }
    }

    @Test
    fun iguaisAoCssDaPagina() {
        val dark = tokens("@theme")
        val light = dark + tokens(":root[data-theme=\"light\"]")
        for (season in listOf(null) + Season.entries) for (isDark in listOf(true, false)) {
            val seasonal = season?.let { tokens((if (isDark) ":root" else ":root[data-theme=\"light\"]") + "[data-season=\"${it.wire}\"]") }.orEmpty()
            val want = (if (isDark) dark else light) + seasonal - "primary"
            val p = Palettes.of(isDark, season)
            val got = mapOf(
                "page" to p.page, "surface" to p.surface, "surface-2" to p.surface2, "line" to p.line, "ink" to p.ink, "muted" to p.muted,
                "faint" to p.faint, "success" to p.success, "warning" to p.warning, "danger" to p.danger, "info" to p.info
            ).mapValues { "#%06x".format(it.value.toArgb() and 0xffffff) }
            assertEquals("$season escuro=$isDark", want, got)
        }
    }
}
