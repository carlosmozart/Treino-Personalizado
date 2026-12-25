package com.treinopersonalizado.core.data

import android.content.Context
import com.treinopersonalizado.core.bridge.ActiveBase
import com.treinopersonalizado.core.bridge.MigrationState
import com.treinopersonalizado.core.records.BadInput
import com.treinopersonalizado.core.records.DataRepository
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.util.UUID
import org.json.JSONException
import org.json.JSONObject

/** Onde estão os dados que valem, na resposta à página. `reason`: por que não abriram, sem dados da pessoa. */
data class BaseStatus(val base: ActiveBase, val migration: MigrationState, val revision: Long = 0, val reason: String? = null)

/**
 * KT13: decide qual base vale e faz a troca do IndexedDB para o Room. A cópia é a do ensaio (DataCopy), numa
 * pasta definitiva; vale a partir da linha de `activation`, gravada numa transação só. O arquivo estado.json
 * diz, antes e depois dela, em que ponto a troca está, para um banco que não abre nunca passar por instalação nova.
 *
 * Sem estado.json, o Room nunca valeu e o IndexedDB está inteiro. Com ele, só o Room vale: na dúvida ninguém
 * grava e a página oferece a recuperação. Chamar sempre da mesma linha, que não a principal.
 */
class AppBase(
    private val context: Context,
    private val root: File,
    /** Só o APK de teste pode trocar de base, por enquanto. */
    private val maySwitch: Boolean,
    private val makeId: () -> String = { UUID.randomUUID().toString() },
    private val freeBytes: (File) -> Long = { it.usableSpace },
    /** No Android, troca o arquivo de uma vez; os testes no Windows precisam de outro jeito. */
    private val replace: (File, File) -> Boolean = File::renameTo
) {
    private enum class Stage { COPYING, PROMOTING, ACTIVE, LOST }

    private val room = File(root, "room")
    private val note = File(root, "estado.json")
    private var copy = newCopy()
    /** Conferido nesta execução: a base ativa abriu. */
    private var opened = false

    private fun newCopy() = DataCopy(context, room, makeId, freeBytes)

    fun status(): BaseStatus {
        val saved = try { readNote() } catch (e: JSONException) { return failed("o registro da base está ilegível") }
        return when (saved.stage) {
            Stage.COPYING -> BaseStatus(ActiveBase.INDEXED_DB, if (room.exists()) MigrationState.RUNNING else MigrationState.NONE)
            Stage.LOST -> failed("o banco anterior foi separado; falta escolher um backup")
            Stage.PROMOTING, Stage.ACTIVE -> open(saved)
        }
    }

    private fun failed(reason: String) = BaseStatus(ActiveBase.ROOM, MigrationState.FAILED, 0, reason)

    private fun open(saved: Note): BaseStatus {
        val active = try { copy.activation() } catch (e: Exception) {
            copy.close()
            return failed("o banco não abriu (${e.javaClass.simpleName})")
        }
        if (active == saved.generation) {
            if (saved.stage == Stage.PROMOTING) write(saved.copy(stage = Stage.ACTIVE))
            if (!opened) { opened = true; copy.measuring = false; copy.dropLoosePhotos() }
            return BaseStatus(ActiveBase.ROOM, MigrationState.DONE, copy.revision())
        }
        if (saved.stage == Stage.ACTIVE || active != null) return failed("o banco não é o que valia")
        // a transação não aconteceu: vale o que valia antes da tentativa
        if (saved.replacing) write(saved.copy(stage = Stage.LOST)) else if (!note.delete()) throw IOException("o registro da base não saiu")
        return status()
    }

    fun call(method: String, input: JSONObject): Any {
        val now = status()
        if (now.base == ActiveBase.ROOM && now.migration == MigrationState.DONE) {
            val generation = readNote().generation
            return when (method) {
                "begin", "end", "setAside" -> throw BadInput("a base já é esta")
                // a resposta da primeira vez se perdeu
                "promote" -> if (input.optString("generation") == generation) JSONObject() else throw BadInput("a geração não é esta")
                else -> copy.call(method, input.put("generation", generation))
            }
        }
        if (method == "setAside") return setAside()
        val lost = now.migration == MigrationState.FAILED
        // o banco que não abriu direito ainda pode ser lido, para salvar o que der
        if (lost && readStage() != Stage.LOST) return if (method == "page" || method == "draft") copy.call(method, input.put("generation", copy.generation())) else throw BadInput("a base está em recuperação")
        // recuperar uma base que já valia não depende da liberação
        if (!maySwitch && !lost) throw BadInput("a troca não está liberada neste app")
        return if (method == "promote") promote(input.need("generation"), input.need("at"), lost) else copy.call(method, input)
    }

    /** Para as telas em Kotlin (KT16): o mesmo banco que a página usa. Null enquanto a base for outra ou não abrir. */
    fun <T : Any> withData(work: (DataRepository) -> T): T? {
        val now = status()
        return if (now.base == ActiveBase.ROOM && now.migration == MigrationState.DONE) work(copy.repository()) else null
    }

    private fun promote(generation: String, at: String, replacing: Boolean): JSONObject {
        if (generation != copy.generation()) throw BadInput("a geração não é esta")
        copy.assertWhole()
        write(Note(Stage.PROMOTING, generation, replacing))
        copy.activate(ActivationRow(1, generation, at))
        // fechar passa tudo para o arquivo principal, antes de anotar que ele vale
        copy.close()
        val after = status()
        if (after.migration != MigrationState.DONE) throw IOException("a troca não foi confirmada")
        return JSONObject()
    }

    /**
     * A pessoa escolheu recuperar por um backup. Vale também sem anotação nenhuma, quando só a página lembra que o
     * Room já era a base. O banco que não abre fica guardado, e nada volta ao IndexedDB.
     */
    private fun setAside(): JSONObject {
        copy.close()
        if (readStage() != Stage.LOST) {
            write(Note(Stage.LOST, "", true))
            opened = false
        }
        // interrompido aqui, a pasta ainda é a do banco com falha: sai do caminho na próxima vez
        if (room.exists() && copy.wasActive()) {
            val kept = generateSequence(1) { it + 1 }.map { File(root, "separado-$it") }.first { !it.exists() }
            if (!room.renameTo(kept)) throw IOException("o banco anterior não saiu do lugar")
        }
        copy = newCopy()
        return JSONObject()
    }

    fun close() { copy.close(); opened = false }

    private data class Note(val stage: Stage, val generation: String, val replacing: Boolean)

    private fun readNote(): Note {
        if (!note.exists()) return Note(Stage.COPYING, "", false)
        val o = JSONObject(note.readText())
        val stage = Stage.entries.firstOrNull { it.name == o.optString("stage") && it != Stage.COPYING } ?: throw JSONException("ponto desconhecido")
        return Note(stage, o.optString("generation"), o.optBoolean("replacing"))
    }
    private fun readStage(): Stage? = try { readNote().stage } catch (e: JSONException) { null }

    /** Inteiro ou nada, e no disco antes de seguir. */
    private fun write(value: Note) {
        if (!root.isDirectory && !root.mkdirs()) throw IOException("a pasta da base não abriu")
        val draft = File(root, "estado.tmp")
        FileOutputStream(draft).use {
            it.write(JSONObject().put("stage", value.stage.name).put("generation", value.generation).put("replacing", value.replacing).toString().toByteArray())
            it.fd.sync()
        }
        if (!replace(draft, note)) throw IOException("o registro da base não foi gravado")
    }
}
