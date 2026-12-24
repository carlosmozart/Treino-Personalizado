package com.treinopersonalizado.core.data

import com.treinopersonalizado.core.bridge.ErrorCode
import com.treinopersonalizado.core.bridge.OperationRequest
import com.treinopersonalizado.core.bridge.OperationResult
import com.treinopersonalizado.core.records.BadInput
import com.treinopersonalizado.core.records.ChangeSet
import com.treinopersonalizado.core.records.DataCommand
import com.treinopersonalizado.core.records.DataRepository
import com.treinopersonalizado.core.records.HistoryCursor
import com.treinopersonalizado.core.records.HistoryPage
import org.json.JSONArray
import org.json.JSONObject

/**
 * As chamadas da página (`NativeData`, em room-repository.ts) viram comandos e consultas do contrato. A ponte do
 * Capacitor só repassa o texto. Lança [BadInput] numa leitura fora do combinado; uma
 * gravação sempre responde, com o código do erro.
 */
class DataGateway(private val data: DataRepository) {
    /** A resposta: objeto, ou JSONObject.NULL. */
    fun call(method: String, input: JSONObject): Any = when (method) {
        "send" -> send(input)
        "find" -> data.find(input.need("attemptId"))?.let(::result) ?: JSONObject.NULL
        "stage" -> { data.stage(input.need("batchId"), input.whole("part"), list(input, "changes").toString()); JSONObject() }
        "page" -> data.page(input.textOrNull("cursor"), input.whole("limit")).let { JSONObject().put("revision", it.revision).put("records", recordsJson(it.records)).put("next", it.next ?: JSONObject.NULL) }
        "draft" -> data.draft().let { JSONObject().put("revision", it.revision).put("session", it.json?.let(::jsonValue) ?: JSONObject.NULL) }
        "previous" -> data.previous(input.textOrNull("cursor"))?.let { JSONObject().put("at", it.at).put("records", JSONArray(it.recordsJson)).put("next", it.next ?: JSONObject.NULL) } ?: JSONObject.NULL
        "workouts" -> history(data.workouts(cursor(input), input.whole("limit"))) {
            Whole(null).put("id", it.id).put("date", it.date).put("startedAt", it.startedAt).put("dayName", it.dayName).put("durationMin", it.durationMin).put("exercises", it.exercises).put("sets", it.sets).json
        }
        "exercise" -> history(data.exercise(input.need("key"), cursor(input), input.whole("limit"))) {
            Whole(null).put("workoutId", it.workoutId).put("date", it.date).put("startedAt", it.startedAt).put("name", it.name).put("mode", it.mode).put("sets", JSONArray(it.setsJson)).json
        }
        else -> throw BadInput("chamada desconhecida")
    }

    private fun send(input: JSONObject): JSONObject {
        val request = OperationRequest(input.need("name"), input.whole("version"), input.need("attemptId"), (input.opt("expectedRevision") as? Number)?.toLong() ?: throw BadInput("falta a revisão"))
        val command = try { command(request.name, input.optJSONObject("input") ?: JSONObject()) } catch (e: BadInput) { null }
        return result(data.execute(request, command ?: return refuse(request)))
    }

    /** Pedido repetido com o conteúdo perdido ainda recebe o resultado que teve. */
    private fun refuse(request: OperationRequest): JSONObject = result(
        data.find(request.attemptId) ?: OperationResult.Failed(request.attemptId, ErrorCode.BAD_INPUT, data.draft().revision)
    )

    private fun command(name: String, input: JSONObject): DataCommand = when (name) {
        "data.apply" -> DataCommand.Apply(changes(input))
        // só o null explícito apaga o rascunho: um pedido torto não pode apagar um treino
        "draft.save" -> when (val session = input.opt("session")) {
            JSONObject.NULL -> DataCommand.SaveDraft("", null)
            is JSONObject -> DataCommand.SaveDraft(session.need("id"), session.toString())
            else -> throw BadInput("rascunho fora do formato")
        }
        "workout.finish" -> DataCommand.FinishWorkout(input.need("sessionId"), changes(input))
        "data.replace" -> DataCommand.Replace(input.need("at"), changes(input))
        "previous.drop" -> DataCommand.DropPrevious
        // o contrato responde UNSUPPORTED_VERSION antes de executar qualquer coisa
        else -> DataCommand.Apply(ChangeSet.Inline(emptyList()))
    }

    private fun changes(input: JSONObject): ChangeSet =
        if (input.has("batchId")) ChangeSet.Staged(input.need("batchId"), input.whole("parts")) else ChangeSet.Inline(parseChanges(list(input, "changes")))

    private fun result(r: OperationResult): JSONObject = when (r) {
        is OperationResult.Confirmed -> JSONObject().put("ok", true).put("attemptId", r.attemptId).put("revision", r.revision)
        is OperationResult.Failed -> JSONObject().put("ok", false).put("attemptId", r.attemptId).put("code", r.code.name).put("revision", r.revision)
    }

    private fun <T> history(page: HistoryPage<T>, item: (T) -> JSONObject): JSONObject = JSONObject().put("items", JSONArray(page.items.map(item)))
        .put("next", page.next?.let { JSONObject().put("date", it.date).put("startedAt", it.startedAt).put("id", it.id) } ?: JSONObject.NULL)

    private fun cursor(input: JSONObject): HistoryCursor? =
        input.optJSONObject("before")?.let { HistoryCursor(it.need("date"), it.need("startedAt"), it.need("id")) }

    private fun list(input: JSONObject, key: String) = input.opt(key) as? JSONArray ?: throw BadInput("falta a lista \"$key\"")
    private fun JSONObject.whole(key: String): Int = opt(key) as? Int ?: throw BadInput("falta o número \"$key\"")
    private fun JSONObject.textOrNull(key: String): String? = opt(key) as? String
}
