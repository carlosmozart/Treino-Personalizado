package com.treinopersonalizado.core

import com.treinopersonalizado.core.rest.RestRules
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** O módulo não pode depender do aparelho, da ponte, nem do que falta no Android 7. */
class BoundaryTest {
    private val forbidden = listOf("android/", "androidx/", "com/getcapacitor/", "org/json/", "java/time/", "java/sql/")

    @Test
    fun classesSemDependenciaProibida() {
        val root = File(RestRules::class.java.protectionDomain.codeSource.location.toURI())
        val classes = root.walkTopDown().filter { it.extension == "class" }.toList()
        assertTrue("nenhuma classe em $root", classes.size > 5)
        val found = classes.flatMap { file ->
            val text = file.readBytes().toString(Charsets.ISO_8859_1)
            forbidden.filter { Regex("(^|[^a-z/])L?${Regex.escape(it)}[A-Za-z]").containsMatchIn(text) }.map { "${file.name}: $it" }
        }
        assertEquals(emptyList<String>(), found)
    }
}
