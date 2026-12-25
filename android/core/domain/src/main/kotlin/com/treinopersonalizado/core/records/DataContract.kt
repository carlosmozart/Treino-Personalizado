package com.treinopersonalizado.core.records

import com.treinopersonalizado.core.bridge.OperationRequest
import com.treinopersonalizado.core.bridge.OperationResult

/**
 * Como a página lê e grava os dados: registros com categoria e id, o que mudou neles e as consultas
 * prontas. As tabelas do Room ficam atrás disto; a página nunca vê SQL nem o formato do banco.
 */
object DataContract {
    /** Categorias de registro, na ordem da exportação. As mesmas de `records.ts`. */
    val CATEGORIES = listOf(
        "root", "profile", "gamification", "settings", "rpg", "sync", "meta",
        PLANS, "checkins", "water", "measurements", "dayNotes", "activities", "protocols", "doses", "healthLog", "moves", "extraDays",
        "gamification.checkinXP", "gamification.waterBonus", "gamification.streakBonuses", "gamification.challengeBonus",
        "gamification.freeMealRewards", "gamification.achievements", "gamification.birthdayGreeted", "gamification.nightCheckins",
        "gamification.activatedPlans", "sync.changed", "sync.deleted", WORKOUTS, "profile.weighIns"
    )

    /** Limites de um envio. Maior que isto, vai em partes guardadas antes (`stage`). */
    const val MAX_CHANGES = 200
    const val MAX_PART_CHARS = 512 * 1024
    const val MAX_PARTS = 2000
    const val MAX_PAGE = 200

    /** Operações de gravação e a versão mais nova de cada uma. */
    val OPERATIONS = mapOf("data.apply" to 1, "draft.save" to 1, "workout.finish" to 1, "data.replace" to 1, "previous.drop" to 1)
}

const val PLANS = "plans"
const val WORKOUTS = "workouts"

/** Onde o registro fica na ordem da categoria. */
sealed interface Place {
    /** O que já existe fica onde está; o novo entra no fim. */
    data object Keep : Place
    data object First : Place
    data class After(val id: String) : Place
}

sealed interface RecordChange {
    val category: String
    val id: String

    /** `json` nulo: só muda de lugar. */
    data class Put(override val category: String, override val id: String, val json: String?, val place: Place) : RecordChange
    data class Delete(override val category: String, override val id: String) : RecordChange
}

/** As mudanças de um pedido: aqui mesmo, ou nas partes já guardadas de `batchId`. */
sealed interface ChangeSet {
    data class Inline(val changes: List<RecordChange>) : ChangeSet
    data class Staged(val batchId: String, val parts: Int) : ChangeSet
}

/** Cada comando vale inteiro ou não vale. */
sealed interface DataCommand {
    data class Apply(val changes: ChangeSet) : DataCommand
    /** `json` nulo apaga o rascunho. */
    data class SaveDraft(val sessionId: String, val json: String?) : DataCommand
    /** Grava os dados com o treino e apaga o rascunho dele. O rascunho de outro treino barra tudo. */
    data class FinishWorkout(val sessionId: String, val changes: ChangeSet) : DataCommand
    /** Troca tudo e guarda os dados de antes. */
    data class Replace(val at: String, val changes: ChangeSet) : DataCommand
    data object DropPrevious : DataCommand
}

data class DataRecord(val category: String, val id: String, val json: String)
data class RecordPage(val revision: Long, val records: List<DataRecord>, val next: String?)
data class PreviousPage(val at: String, val recordsJson: String, val next: String?)
data class Draft(val revision: Long, val json: String?)

/** Do mais novo para o mais antigo: data local, início ("" sem hora) e id. */
data class HistoryCursor(val date: String, val startedAt: String, val id: String)
data class WorkoutSummary(
    val id: String, val date: String, val startedAt: String?, val dayName: String?, val durationMin: Double?, val exercises: Int, val sets: Int
)
data class ExerciseSession(val workoutId: String, val date: String, val startedAt: String?, val name: String, val mode: String, val setsJson: String)
data class HistoryPage<T>(val items: List<T>, val next: HistoryCursor?)

/** Pedido ou registro fora do combinado. */
class BadInput(message: String) : IllegalArgumentException(message)

/** Os dados, para a ponte de hoje e para as telas nativas de amanhã. Chamar fora da linha principal. */
/** Um registro só, com a revisão em que foi lido. `json` null: não existe. */
data class RecordAt(val revision: Long, val json: String?)

interface DataRepository {
    fun execute(request: OperationRequest, command: DataCommand): OperationResult
    /** O que aconteceu com um pedido; null se ele não foi gravado. */
    fun find(attemptId: String): OperationResult?
    fun stage(batchId: String, part: Int, changesJson: String)
    fun page(cursor: String?, limit: Int): RecordPage
    fun record(category: String, id: String): RecordAt
    fun draft(): Draft
    fun previous(cursor: String?): PreviousPage?
    fun workouts(before: HistoryCursor?, limit: Int): HistoryPage<WorkoutSummary>
    /** As vezes em que o exercício foi feito, pela chave normalizada. */
    fun exercise(key: String, before: HistoryCursor?, limit: Int): HistoryPage<ExerciseSession>
}
