package com.treinopersonalizado.core.exchange

import java.io.File
import java.util.TimeZone
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Os casos de tests/contratos/trocas em Kotlin. As respostas vieram do exchange.test.ts. */
class ExchangeTest {
    private val folder = File(System.getProperty("training.cases")).resolveSibling("trocas")
    private fun read(name: String) = Json.parse(File(folder, name).readText())
    private val file = BackupFile(TimeZone.getTimeZone("America/Sao_Paulo"))
    private fun trees(v: Any?) = (v as List<*>).map { tree(it)!! }

    /** Com as chaves em ordem e os números iguais aos do JavaScript. */
    private fun show(v: Any?): String = when (v) {
        is Map<*, *> -> v.entries.sortedBy { it.key as String }.joinToString(", ", "{", "}") { "${it.key}: ${show(it.value)}" }
        is List<*> -> v.joinToString(", ", "[", "]") { show(it) }
        is Number -> Json.text(v)
        is String -> Json.write(v)
        else -> v.toString()
    }

    private fun check(cases: List<Tree>, ask: (Tree) -> Tree) {
        val wrong = cases.mapNotNull { c ->
            val zone = TimeZone.getTimeZone(c["timeZone"] as String? ?: "America/Sao_Paulo")
            val got = runCatching { ExchangeScript(zone).run(ask(c)) }.getOrElse { it.toString() }
            val (a, b) = show(c["expected"]) to show(if ("edit" in c && tree(got)?.get("kind") == "ok") mapOf("kind" to "ok") else got)
            if (a == b) null else a.commonPrefixWith(b).length.let { i -> "${c["id"]}\n   era: ${a.drop((i - 60).coerceAtLeast(0)).take(200)}\n   deu: ${b.drop((i - 60).coerceAtLeast(0)).take(200)}" }
        }
        assertTrue("${wrong.size} de ${cases.size} diferentes:\n${wrong.take(12).joinToString("\n")}", wrong.isEmpty())
    }

    @Test
    fun respondeIgualAPagina() {
        val cases = trees(read("casos.json"))
        assertTrue(cases.size > 400)
        check(cases) { tree(it["ask"])!! }
    }

    @Test
    fun arquivoEstragadoRecebeAMesmaResposta() {
        val file = tree(read("estragados.json"))!!
        val bases = tree(file["bases"])!!
        check(trees(file["cases"])) { c ->
            val edit = tree(c["edit"])!!
            val text = Json.write(edited(Json.parse(bases[c["base"]] as String), (edit["at"] as List<*>).map { it as String }, edit))
            if (c["base"] == "backup") mapOf("do" to "backup", "text" to text, "now" to 1_792_069_200_000) else mapOf("do" to "plano entra", "text" to text, "today" to "2026-10-15")
        }
    }

    /** Um valor por linha, como o `flat` da página. */
    private fun flat(v: Any?, at: String = "", out: MutableMap<String, String> = sortedMapOf()): Map<String, String> {
        fun key(k: Any?) = if (at.isEmpty()) "$k" else "$at.$k"
        when {
            v is Map<*, *> && v.isNotEmpty() -> v.forEach { (k, x) -> flat(x, key(k), out) }
            v is List<*> && v.isNotEmpty() -> v.forEachIndexed { i, x -> flat(x, key(i), out) }
            else -> out[at] = v as? String ?: Json.write(v)
        }
        return out
    }

    /** No backup do app 2.x cada assunto é um texto JSON; o caso guarda só o que muda na resposta. */
    @Test
    fun leOBackupDoAppAntigo() {
        val base = Json.parse(tree(tree(read("estragados.json"))!!["bases"])!!["antigo"] as String)
        val plain = tree(base)!!.filterValues { it is String }.keys
        fun answer(values: Any?): Map<String, String> {
            val data = tree(values)!!.mapValues { (k, v) -> if (k in plain) v else Json.write(v) }
            val text = Json.write(mapOf("app" to BackupFile.APP, "backupVersion" to 1, "appVersion" to "2.21.1", "exportedAt" to "2026-10-15T12:00:00.000Z", "data" to data))
            return flat(ExchangeScript(TimeZone.getTimeZone("America/Sao_Paulo")).run(mapOf("do" to "backup", "text" to text, "now" to 1_792_069_200_000)))
        }
        val good = answer(base)
        val cases = trees(read("antigos.json"))
        assertTrue(cases.size > 1000)
        val wrong = cases.mapNotNull { c ->
            val edit = tree(c["edit"])!!
            val got = runCatching { answer(edited(base, (edit["at"] as List<*>).map { it as String }, edit)) }.getOrElse { mapOf("erro" to it.toString()) }
            val lost = "report.rejectedKeys.0.key" in got
            val diff = (good.keys + got.keys).filter { good[it] != got[it] && (!lost || it.startsWith("report")) }.associateWith { got[it] }
            val want = tree(c["expected"])!!
            val off = (want.keys + diff.keys).filter { want[it] != diff[it] || it in want != it in diff }
            if (off.isEmpty()) null else "${c["id"]} ${Json.write(edit["to"])}: " + off.take(3).joinToString { "$it era ${want[it]} deu ${diff[it]}" }.take(300)
        }
        assertTrue("${wrong.size} de ${cases.size} diferentes:\n${wrong.take(15).joinToString("\n")}", wrong.isEmpty())
    }

    private fun edited(v: Any?, at: List<String>, edit: Tree): Any? {
        val key = at.first()
        val inner = { old: Any? -> if (at.size == 1) edit["to"] else edited(old, at.drop(1), edit) }
        val drop = at.size == 1 && "to" !in edit
        return if (v is List<*>) v.toMutableList().also { if (drop) it.removeAt(key.toInt()) else it[key.toInt()] = inner(it[key.toInt()]) }
        else tree(v)!!.let { if (drop) it - key else it + (key to inner(it[key])) }
    }

    @Test
    fun recusaOQueEGrandeDemais() {
        val base = tree(Json.parse(tree(tree(read("estragados.json"))!!["bases"])!!["backup"] as String))!!
        fun kind(sets: Int, pad: Int) = trees(tree(base["data"])!!["workouts"]).first().let { w ->
            val entry = trees(w["entries"]).first()
            val many = List(sets) { mapOf("reps" to 1.0, "weight" to 1.0, "kind" to "work") }
            val data = tree(base["data"])!! + ("workouts" to listOf(w + ("entries" to listOf(entry + ("sets" to many)))))
            file.read(Json.write(base + mapOf("data" to data, "sobra" to "x".repeat(pad))), 0)
        }
        assertTrue(kind(1000, 0) is BackupRead.Ready)
        assertTrue((kind(1001, 0) as BackupRead.Refused).reason.contains("(séries)"))
        assertEquals(BackupRead.Refused("Arquivo grande demais para ser um backup do app."), kind(1, BackupFile.MAX_BYTES))
    }

    // ---------- senha ----------

    private val fixtures = folder.resolve("../../../app/src/domain/fixtures")

    @Test
    fun abreOsBackupsComSenhaJaExportados() {
        val text = File(fixtures, "backup-v3-com-senha.json").readText()
        val open = file.read(File(fixtures, "backup-v3.json").readText(), 0) as BackupRead.Ready
        assertEquals(show(open.data), show((file.read(text, 0, PASSWORD) as BackupRead.Ready).data))
        assertEquals(1, (file.read(File(fixtures, "backup-v2-com-senha.json").readText(), 0, PASSWORD) as BackupRead.Ready).report!!.plans)
        assertEquals(BackupRead.NeedsPassword, file.read(text, 0))
        assertEquals(BackupRead.Refused("Senha incorreta ou arquivo alterado."), file.read(text, 0, "outra"))
        assertEquals(BackupRead.Refused("Senha incorreta ou arquivo alterado."), file.read(text.replace("310000", "99999"), 0, PASSWORD))
    }

    /** A página abre este mesmo arquivo no exchange.test.ts. */
    @Test
    fun fechaComSenhaNoMesmoFormato() {
        val want = tree(read("com-senha.json"))!!
        val salt = ByteArray(16) { (it * 7).toByte() }
        val iv = ByteArray(12) { (it * 11).toByte() }
        val made = BackupSeal.seal(want["content"] as String, want["password"] as String, salt, iv, "3.43.0", "2026-10-15T12:00:00.000Z", 100_000)
        assertEquals(show(want["file"]), show(made))
        assertEquals(want["content"], BackupSeal.open(tree(Json.parse(Json.write(made)))!!, want["password"] as String))
    }

    @Test
    fun base64EPbkdf2() {
        for (n in 0..40) ByteArray(n) { (it * 37).toByte() }.let { bytes ->
            assertEquals(java.util.Base64.getEncoder().encodeToString(bytes), BackupSeal.encode(bytes))
            assertArrayEquals(bytes, BackupSeal.decode(BackupSeal.encode(bytes)))
        }
        // RFC 7914, seção 11
        assertEquals("55ac046e56e3089fec1691c22544b605f94185216dde0465e68b9d57c20dacbc", BackupSeal.key("passwd", "salt".toByteArray(), 1).joinToString("") { "%02x".format(it) })
    }

    private companion object { const val PASSWORD = "coração João 1" }
}
