package com.treinopersonalizado.core.exchange

import com.treinopersonalizado.core.training.Dates
import com.treinopersonalizado.core.training.Weekday
import java.util.TimeZone

sealed interface BackupRead {
    /** `report`: só no backup do app antigo (2.x), o que foi convertido e o que ficou de fora. */
    data class Ready(val data: Tree, val exportedAt: String, val appVersion: String, val report: LegacyReport? = null) : BackupRead
    data object NeedsPassword : BackupRead
    data class Refused(val reason: String) : BackupRead
}

/** O arquivo de backup: montar, conferir e ler. O formato é o de backup.ts. */
class BackupFile(private val zone: TimeZone) {
    companion object {
        const val APP = "treino-personalizado"
        const val VERSION = 3
        private const val LEGACY = 1.0
        /** Teto do conteúdo, em bytes; com senha ele vira base64 e cresce um terço, mais o cabeçalho. */
        const val MAX_BYTES = 15 * 1024 * 1024
        const val MAX_FILE_BYTES = (MAX_BYTES + 2) / 3 * 4 + 4096

        private const val NEWER = "Este backup foi feito por uma versão mais nova do app. Atualize o app para abrir."
        private const val TOO_BIG = "Arquivo grande demais para ser um backup do app."

        fun build(data: Tree, appVersion: String, exportedAt: String): Tree =
            mapOf("app" to APP, "backupVersion" to VERSION, "appVersion" to appVersion, "exportedAt" to exportedAt, "data" to data)

        /** O que o texto ocupa de verdade no arquivo (um "ã" são dois bytes). */
        fun utf8Bytes(text: String): Int {
            var n = 0
            var i = 0
            while (i < text.length) {
                val c = text[i++]
                n += when {
                    c.code < 0x80 -> 1
                    c.code < 0x800 -> 2
                    c.isHighSurrogate() -> { i++; 4 }
                    else -> 3
                }
            }
            return n
        }
    }

    /** `now` só entra em dados antigos, que ainda não tinham carimbo. */
    fun read(text: String, now: Long, password: String? = null): BackupRead {
        val bytes = utf8Bytes(text)
        if (bytes > MAX_FILE_BYTES) return BackupRead.Refused(TOO_BIG)
        val parsed = try { tree(Json.parse(text)) } catch (_: BadJson) {
            return BackupRead.Refused(if (bytes > MAX_BYTES) TOO_BIG else "O arquivo não é um backup do app (JSON inválido).")
        }
        val sealed = BackupSeal.isSealed(parsed)
        if (bytes > MAX_BYTES && !sealed) return BackupRead.Refused(TOO_BIG)
        if (!sealed || parsed?.get("app") != APP || password.isNullOrEmpty()) return open(parsed, now)
        val inner = try { tree(Json.parse(BackupSeal.open(parsed, password))) } catch (_: Exception) { return BackupRead.Refused("Senha incorreta ou arquivo alterado.") }
        return if (BackupSeal.isSealed(inner)) BackupRead.Refused("Backup protegido dentro de outro.") else open(inner, now)
    }

    private fun open(file: Tree?, now: Long): BackupRead {
        if (file == null || file["app"] != APP) return BackupRead.Refused("O arquivo não é um backup do Treino Personalizado.")
        if (BackupSeal.isSealed(file)) return BackupRead.NeedsPassword
        val version = file["backupVersion"] as? Double
        val data = tree(file["data"])
        fun wrong(key: String) = key in file && file[key] !is String
        return when {
            version == VERSION.toDouble() -> {
                if ((data?.get("schemaVersion") as? Double ?: 0.0) > BackupCheck.SCHEMA) return BackupRead.Refused(NEWER)
                BackupCheck.problem(data)?.let { return BackupRead.Refused("O backup está incompleto ou corrompido em: $it. Nada foi alterado.") }
                BackupRead.Ready(complete(data!!, Dates.iso(now)), file["exportedAt"] as? String ?: "", file["appVersion"] as? String ?: "")
            }
            version == LEGACY && data != null && !wrong("exportedAt") && !wrong("appVersion") -> old(file, data, now)
            version != null && version > VERSION -> BackupRead.Refused(NEWER)
            else -> BackupRead.Refused("Versão de backup desconhecida.")
        }
    }

    private fun old(file: Tree, data: Tree, now: Long): BackupRead {
        val values = Legacy.parse(data)
        if (values.kept.isEmpty()) return BackupRead.Refused("O backup antigo não tem dados reconhecíveis.")
        val (moved, report) = Legacy.migrate(values, Dates.keyAt(now, zone), Dates.iso(now))
        BackupCheck.problem(moved)?.let { return BackupRead.Refused("O backup antigo tem dados que o app não consegue usar em: $it. Nada foi alterado.") }
        return BackupRead.Ready(moved, file["exportedAt"] as? String ?: "", file["appVersion"] as? String ?: "", report)
    }

    /** Prontos para o app: plano ativo que existe, ids sem repetição e campos novos preenchidos. */
    private fun complete(data: Tree, now: String): Tree {
        val ids = HashSet<String>()
        val workouts = (data["workouts"] as List<*>).map { item ->
            val w = tree(item)!!
            val id = w["id"] as String
            w + ("id" to (sequenceOf(id) + generateSequence(2) { it + 1 }.map { "$id-$it" }).first(ids::add))
        }
        val plans = tree(data["plans"])!!.mapValues { (_, p) ->
            val plan = tree(p)!!
            recovered(plan).or("description" to "", "trainingTime" to "") + ("days" to tree(plan["days"])!!.mapValues { (_, d) ->
                val day = tree(d)!!
                day.or("focus" to "", "optional" to false) + ("exercises" to (day["exercises"] as List<*>).map { tree(it)!!.or("minutes" to 0.0, "km" to 0.0, "optional" to false, "alternatives" to emptyList<Any>()) })
            })
        }
        val active = data["activePlanId"] as String?
        return Sync.normalize(data + mapOf("plans" to plans, "workouts" to workouts, "activePlanId" to if (!active.isNullOrEmpty() && active !in plans) plans.keys.firstOrNull() else active), now)
    }

    /** Uma volta só de descansos não abre treino nenhum: volta a ser os dias com exercícios. */
    private fun recovered(plan: Tree): Tree {
        val rotation = tree(plan["rotation"]) ?: return plan
        val order = rotation["order"] as List<*>
        if (order.size < PlanFile.MAX_SLOTS || order.take(PlanFile.MAX_SLOTS).any { it != Trees.REST }) return plan
        val days = tree(plan["days"])!!
        val trained = Weekday.entries.map { it.wire }.filter { (tree(days[it])!!["exercises"] as List<*>).isNotEmpty() }
        return plan + ("rotation" to rotation + mapOf("order" to trained, "startIndex" to 0.0))
    }

    private fun Tree.or(vararg defaults: Pair<String, Any?>): Tree = this + defaults.filter { this[it.first] == null }
}
