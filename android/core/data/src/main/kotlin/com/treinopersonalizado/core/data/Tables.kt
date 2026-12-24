package com.treinopersonalizado.core.data

import androidx.room.Embedded
import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.ForeignKey.Companion.CASCADE
import androidx.room.Index
import androidx.room.PrimaryKey

// Regras das tabelas:
// - coluna nula quer dizer "o campo não veio". Um campo de tipo inesperado, um null explícito ou um campo que
//   esta versão não conhece fica inteiro em `extra` (JSON) e volta igual na exportação;
// - carga em gramas inteiras (`...G`). Se a conversão mudaria o número (importado em libras), o valor exato
//   também fica em `extra`, e é ele que sai;
// - `position` é a ordem dentro do pai.

/** A revisão dos dados: sobe a cada gravação confirmada. Uma linha só. */
@Entity(tableName = "state")
data class StateRow(@PrimaryKey val id: Int, val revision: Long)

/** Este banco é a base do app desde `at`. Sem a linha, é só uma cópia. Uma linha só. */
@Entity(tableName = "activation")
data class ActivationRow(@PrimaryKey val id: Int, val generation: String, val at: String)

/** Pedidos já confirmados, para responder de novo sem gravar duas vezes. */
@Entity(tableName = "operation", indices = [Index("revision")])
data class OperationRow(@PrimaryKey val attemptId: String, val revision: Long, val name: String)

/** Partes de um pedido grande, à espera dele. */
@Entity(tableName = "staged_part", primaryKeys = ["batchId", "part"])
data class StagedRow(val batchId: String, val part: Int, val json: String)

/** O treino em andamento. Uma linha só. */
@Entity(tableName = "draft")
data class DraftRow(@PrimaryKey val id: Int, val sessionId: String, val json: String)

/** Os dados de antes da última restauração, em páginas (uma linha grande demais não abre no Android). */
@Entity(tableName = "previous_page")
data class PreviousRow(@PrimaryKey val seq: Int, val at: String, val json: String)

/** Tudo o que não é plano nem treino: perfil, ajustes, pesagens, água, XP, protocolo, carimbos. */
@Entity(tableName = "record", primaryKeys = ["category", "id"], indices = [Index("category", "position"), Index("category", "date")])
data class RecordRow(val category: String, val id: String, val position: Int, val date: String?, val json: String)

/** Um movimento com variação e equipamento, como no nome. `exerciseKey` é o nome normalizado. */
@Entity(tableName = "movement", indices = [Index("exerciseKey", unique = true)])
data class MovementRow(@PrimaryKey val id: String, val exerciseKey: String, val name: String, val assisted: Boolean)

@Entity(tableName = "plan", indices = [Index("position")])
data class PlanRow(
    @PrimaryKey val id: String, val position: Int, val name: String?, val description: String?, val trainingTime: String?,
    val createdAt: String?, val updatedAt: String?, val progression: String?, val extra: String?
)

@Entity(
    tableName = "plan_day", primaryKeys = ["planId", "dayKey"],
    foreignKeys = [ForeignKey(entity = PlanRow::class, parentColumns = ["id"], childColumns = ["planId"], onDelete = CASCADE)]
)
data class PlanDayRow(
    val planId: String, val dayKey: String, val position: Int, val name: String?, val focus: String?, val optional: Boolean?,
    val note: String?, val secondDay: String?, val extra: String?
)

/** `id` sai do plano, do dia e da posição; `exerciseId` é o id que o plano dá e pode se repetir. */
@Entity(
    tableName = "plan_exercise",
    foreignKeys = [ForeignKey(entity = PlanDayRow::class, parentColumns = ["planId", "dayKey"], childColumns = ["planId", "dayKey"], onDelete = CASCADE)],
    indices = [Index("planId", "dayKey", "position"), Index("movementId")]
)
data class PlanExerciseRow(
    @PrimaryKey val id: String, val planId: String, val dayKey: String, val position: Int, val exerciseId: String?, val movementId: String,
    val name: String, val mode: String?, val sets: Long?, val reps: Long?, val repMin: Long?, val repMax: Long?, val seconds: Long?,
    val restSeconds: Long?, val weightG: Long?, val incrementG: Long?, val tmG: Long?, val tmSince: String?, val superset: String?,
    val tip: String?, val optional: Boolean?, val extra: String?
)

@Entity(
    tableName = "plan_alternative", primaryKeys = ["planExerciseId", "position"],
    foreignKeys = [ForeignKey(entity = PlanExerciseRow::class, parentColumns = ["id"], childColumns = ["planExerciseId"], onDelete = CASCADE)],
    indices = [Index("movementId")]
)
data class PlanAlternativeRow(
    val planExerciseId: String, val position: Int, val movementId: String, val name: String, val mode: String?, val extra: String?
)

/** `planId` é só uma referência, sem chave estrangeira: apagar o plano não mexe no histórico. */
@Entity(tableName = "workout", indices = [Index("position"), Index("date", "startedAt", "workoutId"), Index("planId")])
data class WorkoutRow(
    @PrimaryKey val id: String, val workoutId: String, val position: Int, val date: String, val startedAt: String?, val endedAt: String?,
    val durationMin: Double?, val planId: String?, val dayKey: String?, val dayName: String?, val source: String?, val importedFrom: String?,
    val deload: Boolean?, val light: String?, val autoFinished: Boolean?, val heartOff: Boolean?, val extra: String?
)

/** Um exercício feito. `slot`, `slotDay` e `slotPlan`: a posição do plano de onde veio. */
@Entity(
    tableName = "workout_exercise",
    foreignKeys = [ForeignKey(entity = WorkoutRow::class, parentColumns = ["id"], childColumns = ["workoutRow"], onDelete = CASCADE)],
    indices = [Index("workoutRow", "position"), Index("movementId"), Index("slot")]
)
data class WorkoutExerciseRow(
    @PrimaryKey val id: String, val workoutRow: String, val position: Int, val movementId: String, val exerciseKey: String, val name: String,
    val mode: String, val slot: String?, val slotDay: String?, val slotPlan: String?, val added: Boolean?, val aggregated: Boolean?,
    val perSide: Boolean?, val note: String?, val cardioMinutes: Double?, val cardioKm: Double?, val cardioLevel: Double?, val extra: String?
)

/** Uma série. Por tempo, o número fica em `seconds`; nas outras, em `reps`. Nunca nos dois. */
@Entity(
    tableName = "workout_set", primaryKeys = ["workoutExerciseId", "position"],
    foreignKeys = [ForeignKey(entity = WorkoutExerciseRow::class, parentColumns = ["id"], childColumns = ["workoutExerciseId"], onDelete = CASCADE)]
)
data class WorkoutSetRow(
    val workoutExerciseId: String, val position: Int, val reps: Long?, val seconds: Long?, val weightG: Long?, val kind: String?,
    val failure: Boolean?, val amrap: Boolean?, val backoff: Boolean?, val technique: String?, val rpe: Double?, val note: String?,
    val at: String?, val extra: String?
)

/** Uma foto de progresso. As imagens são arquivos ao lado do banco (PhotoFiles); aqui fica o que as confere. */
@Entity(tableName = "photo", indices = [Index("date", "createdAt")])
data class PhotoRow(
    @PrimaryKey val id: String, val date: String?, val pose: String?, val createdAt: String?, val w: Long?, val h: Long?,
    @Embedded(prefix = "full_") val full: ImageFile?, @Embedded(prefix = "thumb_") val thumb: ImageFile?, val extra: String?
)

data class ImageFile(val size: Long, val sha: String, val type: String)
