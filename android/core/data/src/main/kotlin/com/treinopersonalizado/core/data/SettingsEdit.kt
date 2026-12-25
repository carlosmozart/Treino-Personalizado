package com.treinopersonalizado.core.data

import com.treinopersonalizado.core.bridge.ErrorCode
import com.treinopersonalizado.core.bridge.OperationRequest
import com.treinopersonalizado.core.bridge.OperationResult
import com.treinopersonalizado.core.records.ChangeSet
import com.treinopersonalizado.core.records.DataCommand
import com.treinopersonalizado.core.records.DataRepository
import com.treinopersonalizado.core.records.Place
import com.treinopersonalizado.core.records.RecordChange
import java.util.UUID
import org.json.JSONObject

/** A escolha de tema, como fica nos dados. */
enum class ThemeChoice(val wire: String) {
    SYSTEM("system"), LIGHT("light"), DARK("dark");

    companion object { fun of(wire: String?): ThemeChoice = entries.firstOrNull { it.wire == wire } ?: SYSTEM }
}

/**
 * KT16: um ajuste mudado por uma tela em Kotlin, no mesmo banco da página. Lê o registro de agora, troca só o campo e
 * grava pela revisão que leu; se a página gravou no meio, lê de novo. O resto do registro passa intacto.
 */
class SettingsEdit(private val data: DataRepository, private val now: () -> String, private val makeId: () -> String = { UUID.randomUUID().toString() }) {
    fun theme(): ThemeChoice = ThemeChoice.of(data.record("settings", "").json?.let(::JSONObject)?.opt("theme") as? String)

    fun setTheme(choice: ThemeChoice): OperationResult = set("theme", choice.wire)

    private fun set(field: String, value: String): OperationResult {
        var result: OperationResult
        var left = TRIES
        do {
            val read = data.record("settings", "")
            val settings = JSONObject(read.json ?: return OperationResult.Failed("", ErrorCode.UNAVAILABLE, read.revision)).put(field, value)
            // como touch(), em sync.ts: alterado agora, e uma exclusão anterior deixa de valer
            val changes = buildList {
                add(RecordChange.Put("settings", "", settings.toString(), Place.Keep))
                add(RecordChange.Put("sync.changed", "settings", jsonText(now()), Place.Keep))
                if (data.record("sync.deleted", "settings").json != null) add(RecordChange.Delete("sync.deleted", "settings"))
            }
            result = data.execute(OperationRequest("data.apply", 1, makeId(), read.revision), DataCommand.Apply(ChangeSet.Inline(changes)))
        } while (result is OperationResult.Failed && result.code == ErrorCode.CONFLICT && --left > 0)
        return result
    }

    private companion object { const val TRIES = 3 }
}
