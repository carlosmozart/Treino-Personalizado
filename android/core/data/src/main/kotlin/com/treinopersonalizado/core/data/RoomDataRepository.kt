package com.treinopersonalizado.core.data

import android.database.sqlite.SQLiteCantOpenDatabaseException
import android.database.sqlite.SQLiteDatabaseCorruptException
import android.database.sqlite.SQLiteDiskIOException
import android.database.sqlite.SQLiteFullException
import android.database.sqlite.SQLiteReadOnlyDatabaseException
import android.system.ErrnoException
import android.system.OsConstants
import com.treinopersonalizado.core.bridge.Admission
import com.treinopersonalizado.core.bridge.ErrorCode
import com.treinopersonalizado.core.bridge.OperationRequest
import com.treinopersonalizado.core.bridge.OperationResult
import com.treinopersonalizado.core.bridge.admit
import com.treinopersonalizado.core.records.BadInput
import com.treinopersonalizado.core.records.ChangeSet
import com.treinopersonalizado.core.records.DataCommand
import com.treinopersonalizado.core.records.DataContract
import com.treinopersonalizado.core.records.DataRecord
import com.treinopersonalizado.core.records.DataRepository
import com.treinopersonalizado.core.records.Draft
import com.treinopersonalizado.core.records.ExerciseName
import com.treinopersonalizado.core.records.ExerciseSession
import com.treinopersonalizado.core.records.HistoryCursor
import com.treinopersonalizado.core.records.HistoryPage
import com.treinopersonalizado.core.records.PLANS
import com.treinopersonalizado.core.records.Place
import com.treinopersonalizado.core.records.PreviousPage
import com.treinopersonalizado.core.records.RecordAt
import com.treinopersonalizado.core.records.RecordChange
import com.treinopersonalizado.core.records.RecordPage
import com.treinopersonalizado.core.records.WORKOUTS
import com.treinopersonalizado.core.records.WorkoutSummary
import java.io.IOException
import java.util.concurrent.Callable
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

/** Quantos pedidos confirmados lembrar, para responder a uma repetição. */
private const val KEPT_OPERATIONS = 500
private val DATE = Regex("\\d{4}-\\d{2}-\\d{2}")

class RoomDataRepository(private val db: TrainingDatabase) : DataRepository {
    private val dao = db.dao()

    /** Desfaz a gravação inteira e responde com este código. */
    private class Refused(val code: ErrorCode) : RuntimeException()

    private fun revision() = dao.revision() ?: 0L
    private fun <T> reading(work: () -> T): T = db.runInTransaction(Callable { work() })

    override fun execute(request: OperationRequest, command: DataCommand): OperationResult {
        val code = try {
            return reading { attempt(request, command) }
        } catch (e: Refused) { e.code }
        catch (e: RuntimeException) { errorCodeOf(e) }
        val now = try { revision() } catch (e: RuntimeException) { request.expectedRevision }
        return OperationResult.Failed(request.attemptId, code, now)
    }

    private fun attempt(request: OperationRequest, command: DataCommand): OperationResult {
        val now = revision()
        when (val admission = admit(request, now, DataContract.OPERATIONS, confirmed(request.attemptId))) {
            is Admission.Answer -> return admission.result
            Admission.Execute -> run(command)
        }
        val next = now + 1
        dao.put(StateRow(1, next))
        dao.add(OperationRow(request.attemptId, next, request.name))
        dao.forgetOperations(next - KEPT_OPERATIONS)
        dao.dropStaged("")
        return OperationResult.Confirmed(request.attemptId, next)
    }

    private fun confirmed(attemptId: String) = dao.operation(attemptId)?.let { OperationResult.Confirmed(it.attemptId, it.revision) }
    override fun find(attemptId: String): OperationResult? = confirmed(attemptId)

    private fun run(command: DataCommand) {
        when (command) {
            is DataCommand.Apply -> apply(command.changes)
            is DataCommand.SaveDraft -> command.json.let { if (it == null) dao.dropDraft() else dao.put(DraftRow(1, command.sessionId, it)) }
            is DataCommand.FinishWorkout -> {
                val draft = dao.draft()
                if (draft != null && draft.sessionId != command.sessionId) throw Refused(ErrorCode.DRAFT_CONFLICT)
                apply(command.changes)
                dao.dropDraft()
            }
            is DataCommand.Replace -> {
                keepPrevious(command.at)
                dao.deleteRecords(); dao.deletePlans(); dao.deleteWorkouts()
                apply(command.changes)
            }
            DataCommand.DropPrevious -> dao.dropPrevious()
        }
    }

    private fun keepPrevious(at: String) {
        dao.dropPrevious()
        var cursor: String? = null
        var seq = 0
        do {
            val page = readPage(cursor, DataContract.MAX_PAGE)
            if (page.records.isNotEmpty()) dao.add(PreviousRow(seq++, at, recordsJson(page.records).toString()))
            cursor = page.next
        } while (cursor != null)
    }

    // ---------- gravação ----------

    override fun stage(batchId: String, part: Int, changesJson: String) {
        if (batchId.isEmpty() || part !in 0 until DataContract.MAX_PARTS) throw BadInput("parte fora do limite")
        parseChanges(changesJson)
        reading { dao.dropStaged(batchId); dao.put(StagedRow(batchId, part, changesJson)) }
    }

    private fun apply(set: ChangeSet) {
        var structure = false
        fun each(changes: List<RecordChange>) {
            for (c in changes) { if (c.category == PLANS || c.category == WORKOUTS) structure = true; apply(c) }
        }
        when (set) {
            is ChangeSet.Inline -> each(set.changes)
            is ChangeSet.Staged -> {
                if (set.parts !in 1..DataContract.MAX_PARTS) throw BadInput("número de partes inválido")
                for (part in 0 until set.parts) each(parseChanges((dao.staged(set.batchId, part) ?: throw BadInput("falta a parte $part")).json))
            }
        }
        if (structure) dao.dropUnusedMovements()
    }

    private fun apply(change: RecordChange) {
        val table = tableOf(change.category)
        when (change) {
            is RecordChange.Delete -> if (table.delete(change.id) == 0) throw BadInput("registro a apagar não existe")
            is RecordChange.Put -> {
                val old = table.position(change.id)
                val place = change.place
                val position = when (place) {
                    Place.Keep -> old ?: table.end()
                    Place.First -> 0.also { table.shift(0) }
                    is Place.After -> {
                        val before = if (place.id == change.id) null else table.position(place.id)
                        ((before ?: throw BadInput("registro vizinho não existe")) + 1).also { table.shift(it) }
                    }
                }
                val json = change.json
                if (json != null) table.write(change.id, position, json, old != null)
                else if (old == null) throw BadInput("registro a mover não existe")
                else table.move(change.id, position)
            }
        }
    }

    /** O que muda entre as tabelas de planos, de treinos e a dos outros registros. */
    private interface Table {
        fun position(id: String): Int?
        fun end(): Int
        fun shift(from: Int)
        fun move(id: String, position: Int)
        fun delete(id: String): Int
        fun write(id: String, position: Int, json: String, exists: Boolean)
        fun read(after: Int, limit: Int): List<DataRecord>
    }

    private fun tableOf(category: String): Table = when (category) { PLANS -> plans; WORKOUTS -> workouts; else -> Records(category) }
    private fun objectOf(json: String) = jsonValue(json) as? JSONObject ?: throw BadInput("registro fora do formato")

    private val plans = object : Table {
        override fun position(id: String) = dao.planPosition(id)
        override fun end() = (dao.lastPlan() ?: -1) + 1
        override fun shift(from: Int) = dao.shiftPlans(from)
        override fun move(id: String, position: Int) = dao.movePlan(id, position)
        override fun delete(id: String) = dao.deletePlan(id)
        override fun write(id: String, position: Int, json: String, exists: Boolean) {
            val rows = planRows(id, position, objectOf(json))
            if (exists) dao.deletePlan(id)
            dao.add(rows.movements)
            dao.add(rows.plan)
            dao.addDays(rows.days)
            dao.addPlanExercises(rows.exercises)
            dao.addAlternatives(rows.alternatives)
        }
        override fun read(after: Int, limit: Int) = dao.plans(after, limit).map {
            DataRecord(PLANS, it.id, planJson(it, dao.days(it.id), dao.planExercises(it.id), dao.alternatives(it.id)).toString())
        }
    }

    private val workouts = object : Table {
        override fun position(id: String) = dao.workoutPosition(id)
        override fun end() = (dao.lastWorkout() ?: -1) + 1
        override fun shift(from: Int) = dao.shiftWorkouts(from)
        override fun move(id: String, position: Int) = dao.moveWorkout(id, position)
        override fun delete(id: String) = dao.deleteWorkout(id)
        override fun write(id: String, position: Int, json: String, exists: Boolean) {
            val rows = workoutRows(id, position, objectOf(json))
            if (exists) dao.deleteWorkout(id)
            dao.add(rows.movements)
            dao.add(rows.workout)
            dao.addExercises(rows.exercises)
            dao.addSets(rows.sets)
        }
        override fun read(after: Int, limit: Int): List<DataRecord> {
            val rows = dao.workouts(after, limit)
            val ids = rows.map { it.id }
            val exercises = dao.exercises(ids).groupBy { it.workoutRow }
            val sets = dao.sets(ids).groupBy { it.workoutExerciseId }
            return rows.map { DataRecord(WORKOUTS, it.id, workoutJson(it, exercises[it.id].orEmpty(), sets).toString()) }
        }
    }

    private inner class Records(private val category: String) : Table {
        override fun position(id: String) = dao.recordPosition(category, id)
        override fun end() = (dao.lastRecord(category) ?: -1) + 1
        override fun shift(from: Int) = dao.shiftRecords(category, from)
        override fun move(id: String, position: Int) = dao.moveRecord(category, id, position)
        override fun delete(id: String) = dao.deleteRecord(category, id)
        override fun write(id: String, position: Int, json: String, exists: Boolean) {
            val date = ((jsonValue(json) as? JSONObject)?.opt("date") as? String ?: id).takeIf(DATE::matches)
            dao.put(RecordRow(category, id, position, date, json))
        }
        override fun read(after: Int, limit: Int) = dao.records(category, after, limit).map { DataRecord(category, it.id, it.json) }
    }

    // ---------- leitura ----------

    private fun limitOf(limit: Int) = if (limit in 1..DataContract.MAX_PAGE) limit else throw BadInput("tamanho de página inválido")

    override fun page(cursor: String?, limit: Int): RecordPage = reading { readPage(cursor, limitOf(limit)) }

    /** O cursor é a categoria e o id do último registro lido. */
    private fun readPage(cursor: String?, limit: Int): RecordPage {
        var index = 0
        var after = -1
        if (cursor != null) {
            index = DataContract.CATEGORIES.indexOf(cursor.substringBefore(':'))
            if (index < 0) throw BadInput("cursor inválido")
            after = tableOf(DataContract.CATEGORIES[index]).position(cursor.substringAfter(':')) ?: throw BadInput("cursor inválido")
        }
        val records = mutableListOf<DataRecord>()
        var chars = 0
        while (index < DataContract.CATEGORIES.size) {
            for (r in tableOf(DataContract.CATEGORIES[index]).read(after, limit - records.size)) {
                records += r
                chars += r.json.length
                if (records.size == limit || chars >= DataContract.MAX_PART_CHARS) return RecordPage(revision(), records, "${r.category}:${r.id}")
            }
            index++
            after = -1
        }
        return RecordPage(revision(), records, null)
    }

    override fun record(category: String, id: String): RecordAt = reading {
        if (category !in DataContract.CATEGORIES) throw BadInput("categoria desconhecida")
        val table = tableOf(category)
        RecordAt(revision(), table.position(id)?.let { table.read(it - 1, 1).single().json })
    }

    override fun draft(): Draft = reading { Draft(revision(), dao.draft()?.json) }

    override fun previous(cursor: String?): PreviousPage? = reading {
        val seq = if (cursor == null) 0 else cursor.toIntOrNull() ?: throw BadInput("cursor inválido")
        dao.previous(seq)?.let { PreviousPage(it.at, it.json, if (seq + 1 < dao.previousPages()) "${seq + 1}" else null) }
    }

    override fun workouts(before: HistoryCursor?, limit: Int): HistoryPage<WorkoutSummary> {
        val rows = dao.summaries(before?.date, before?.startedAt.orEmpty(), before?.id.orEmpty(), limitOf(limit))
        val last = rows.lastOrNull()?.takeIf { rows.size == limit }
        return HistoryPage(
            rows.map { WorkoutSummary(it.workoutId, it.date, it.startedAt, it.dayName, it.durationMin, it.exercises, it.sets) },
            last?.let { HistoryCursor(it.date, it.startedAt.orEmpty(), it.workoutId) }
        )
    }

    /** A página conta treinos: as duas vezes do mesmo exercício num treino saem juntas. */
    override fun exercise(key: String, before: HistoryCursor?, limit: Int): HistoryPage<ExerciseSession> = reading {
        val movement = ExerciseName.movementId(key)
        val rows = dao.withMovement(movement, before?.date, before?.startedAt.orEmpty(), before?.id.orEmpty(), limitOf(limit))
        val ids = rows.map { it.id }
        val exercises = dao.exercises(ids).filter { it.movementId == movement }.groupBy { it.workoutRow }
        val sets = dao.sets(ids).groupBy { it.workoutExerciseId }
        val items = rows.flatMap { w ->
            exercises[w.id].orEmpty().map { e ->
                ExerciseSession(w.workoutId, w.date, w.startedAt, e.name, e.mode, JSONArray(sets[e.id].orEmpty().map { setJson(e.mode, it) }).toString())
            }
        }
        val last = rows.lastOrNull()?.takeIf { rows.size == limit }
        HistoryPage(items, last?.let { HistoryCursor(it.date, it.startedAt.orEmpty(), it.workoutId) })
    }
}

/** O código que a página recebe para cada falha. */
fun errorCodeOf(e: Throwable): ErrorCode = when (e) {
    is BadInput -> ErrorCode.BAD_INPUT
    is JSONException -> ErrorCode.BAD_INPUT
    is SQLiteFullException -> ErrorCode.NO_SPACE
    is SQLiteCantOpenDatabaseException, is SQLiteDatabaseCorruptException, is SQLiteDiskIOException, is SQLiteReadOnlyDatabaseException -> ErrorCode.UNAVAILABLE
    is IOException -> if (e is NoSpace || (e.cause as? ErrnoException)?.errno == OsConstants.ENOSPC) ErrorCode.NO_SPACE else ErrorCode.UNAVAILABLE
    else -> ErrorCode.INTERNAL
}

internal fun recordsJson(records: List<DataRecord>): JSONArray =
    JSONArray(records.map { JSONObject().put("c", it.category).put("id", it.id).put("v", jsonValue(it.json)) })
