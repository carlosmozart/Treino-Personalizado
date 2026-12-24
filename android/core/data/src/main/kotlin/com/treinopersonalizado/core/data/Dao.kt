package com.treinopersonalizado.core.data

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy.Companion.IGNORE
import androidx.room.OnConflictStrategy.Companion.REPLACE
import androidx.room.Query

data class SummaryRow(
    val workoutId: String, val date: String, val startedAt: String?, val dayName: String?, val durationMin: Double?, val exercises: Int, val sets: Int
)

@Dao
internal interface TrainingDao {
    // ---------- estado e pedidos ----------
    @Query("SELECT revision FROM state WHERE id = 1") fun revision(): Long?
    @Insert(onConflict = REPLACE) fun put(row: StateRow)
    @Query("SELECT * FROM operation WHERE attemptId = :attemptId") fun operation(attemptId: String): OperationRow?
    @Insert fun add(row: OperationRow)
    @Query("DELETE FROM operation WHERE revision <= :revision") fun forgetOperations(revision: Long)
    @Insert(onConflict = REPLACE) fun put(row: StagedRow)
    @Query("SELECT * FROM staged_part WHERE batchId = :batchId AND part = :part") fun staged(batchId: String, part: Int): StagedRow?
    @Query("SELECT part FROM staged_part WHERE batchId = :batchId ORDER BY part") fun stagedParts(batchId: String): List<Int>
    @Insert(onConflict = REPLACE) fun put(row: PhotoRow)
    @Query("SELECT * FROM photo ORDER BY id") fun photos(): List<PhotoRow>
    @Query("SELECT * FROM photo WHERE id = :id") fun photo(id: String): PhotoRow?
    @Query("DELETE FROM photo WHERE id = :id") fun deletePhoto(id: String): Int
    @Insert(onConflict = REPLACE) fun put(row: ActivationRow)
    @Query("SELECT * FROM activation WHERE id = 1") fun activation(): ActivationRow?
    @Query("DELETE FROM staged_part WHERE batchId <> :except") fun dropStaged(except: String)
    @Query("SELECT * FROM draft WHERE id = 1") fun draft(): DraftRow?
    @Insert(onConflict = REPLACE) fun put(row: DraftRow)
    @Query("DELETE FROM draft") fun dropDraft()
    @Insert fun add(row: PreviousRow)
    @Query("SELECT * FROM previous_page WHERE seq = :seq") fun previous(seq: Int): PreviousRow?
    @Query("SELECT COUNT(*) FROM previous_page") fun previousPages(): Int
    @Query("DELETE FROM previous_page") fun dropPrevious()

    // ---------- registros ----------
    @Insert(onConflict = REPLACE) fun put(row: RecordRow)
    @Query("SELECT * FROM record WHERE category = :category AND position > :after ORDER BY position LIMIT :limit")
    fun records(category: String, after: Int, limit: Int): List<RecordRow>
    @Query("SELECT position FROM record WHERE category = :category AND id = :id") fun recordPosition(category: String, id: String): Int?
    @Query("SELECT MAX(position) FROM record WHERE category = :category") fun lastRecord(category: String): Int?
    @Query("UPDATE record SET position = position + 1 WHERE category = :category AND position >= :from") fun shiftRecords(category: String, from: Int)
    @Query("UPDATE record SET position = :position WHERE category = :category AND id = :id") fun moveRecord(category: String, id: String, position: Int)
    @Query("DELETE FROM record WHERE category = :category AND id = :id") fun deleteRecord(category: String, id: String): Int
    @Query("DELETE FROM record") fun deleteRecords()

    // ---------- movimentos ----------
    @Insert(onConflict = IGNORE) fun add(rows: List<MovementRow>)
    @Query("SELECT * FROM movement ORDER BY id") fun movements(): List<MovementRow>
    @Query(
        """DELETE FROM movement WHERE NOT EXISTS (SELECT 1 FROM workout_exercise e WHERE e.movementId = movement.id)
        AND NOT EXISTS (SELECT 1 FROM plan_exercise p WHERE p.movementId = movement.id)
        AND NOT EXISTS (SELECT 1 FROM plan_alternative a WHERE a.movementId = movement.id)"""
    )
    fun dropUnusedMovements()

    // ---------- planos ----------
    @Insert fun add(row: PlanRow)
    @Insert fun addDays(rows: List<PlanDayRow>)
    @Insert fun addPlanExercises(rows: List<PlanExerciseRow>)
    @Insert fun addAlternatives(rows: List<PlanAlternativeRow>)
    @Query("SELECT * FROM plan WHERE position > :after ORDER BY position LIMIT :limit") fun plans(after: Int, limit: Int): List<PlanRow>
    @Query("SELECT * FROM plan_day WHERE planId = :planId ORDER BY position") fun days(planId: String): List<PlanDayRow>
    @Query("SELECT * FROM plan_exercise WHERE planId = :planId ORDER BY dayKey, position") fun planExercises(planId: String): List<PlanExerciseRow>
    @Query("SELECT a.* FROM plan_alternative a JOIN plan_exercise e ON e.id = a.planExerciseId WHERE e.planId = :planId ORDER BY a.planExerciseId, a.position")
    fun alternatives(planId: String): List<PlanAlternativeRow>
    @Query("SELECT position FROM plan WHERE id = :id") fun planPosition(id: String): Int?
    @Query("SELECT MAX(position) FROM plan") fun lastPlan(): Int?
    @Query("UPDATE plan SET position = position + 1 WHERE position >= :from") fun shiftPlans(from: Int)
    @Query("UPDATE plan SET position = :position WHERE id = :id") fun movePlan(id: String, position: Int)
    @Query("DELETE FROM plan WHERE id = :id") fun deletePlan(id: String): Int
    @Query("DELETE FROM plan") fun deletePlans()

    // ---------- treinos ----------
    @Insert fun add(row: WorkoutRow)
    @Insert fun addExercises(rows: List<WorkoutExerciseRow>)
    @Insert fun addSets(rows: List<WorkoutSetRow>)
    @Query("SELECT * FROM workout WHERE position > :after ORDER BY position LIMIT :limit") fun workouts(after: Int, limit: Int): List<WorkoutRow>
    @Query("SELECT * FROM workout_exercise WHERE workoutRow IN (:rows) ORDER BY workoutRow, position") fun exercises(rows: List<String>): List<WorkoutExerciseRow>
    @Query("SELECT s.* FROM workout_set s JOIN workout_exercise e ON e.id = s.workoutExerciseId WHERE e.workoutRow IN (:rows) ORDER BY s.workoutExerciseId, s.position")
    fun sets(rows: List<String>): List<WorkoutSetRow>
    @Query("SELECT position FROM workout WHERE id = :id") fun workoutPosition(id: String): Int?
    @Query("SELECT MAX(position) FROM workout") fun lastWorkout(): Int?
    @Query("UPDATE workout SET position = position + 1 WHERE position >= :from") fun shiftWorkouts(from: Int)
    @Query("UPDATE workout SET position = :position WHERE id = :id") fun moveWorkout(id: String, position: Int)
    @Query("DELETE FROM workout WHERE id = :id") fun deleteWorkout(id: String): Int
    @Query("DELETE FROM workout") fun deleteWorkouts()

    // ---------- histórico, do mais novo para o mais antigo ----------
    // `date` nula: do começo
    @Query(
        """SELECT w.workoutId, w.date, w.startedAt, w.dayName, w.durationMin,
        (SELECT COUNT(*) FROM workout_exercise e WHERE e.workoutRow = w.id) AS exercises,
        (SELECT COUNT(*) FROM workout_set s JOIN workout_exercise e ON e.id = s.workoutExerciseId WHERE e.workoutRow = w.id) AS sets
        FROM workout w WHERE :date IS NULL OR w.date < :date OR (w.date = :date AND (COALESCE(w.startedAt, '') < :startedAt
        OR (COALESCE(w.startedAt, '') = :startedAt AND w.workoutId < :id)))
        ORDER BY w.date DESC, COALESCE(w.startedAt, '') DESC, w.workoutId DESC LIMIT :limit"""
    )
    fun summaries(date: String?, startedAt: String, id: String, limit: Int): List<SummaryRow>

    @Query(
        """SELECT * FROM workout w WHERE EXISTS (SELECT 1 FROM workout_exercise e WHERE e.workoutRow = w.id AND e.movementId = :movementId)
        AND (:date IS NULL OR w.date < :date OR (w.date = :date AND (COALESCE(w.startedAt, '') < :startedAt
        OR (COALESCE(w.startedAt, '') = :startedAt AND w.workoutId < :id))))
        ORDER BY w.date DESC, COALESCE(w.startedAt, '') DESC, w.workoutId DESC LIMIT :limit"""
    )
    fun withMovement(movementId: String, date: String?, startedAt: String, id: String, limit: Int): List<WorkoutRow>
}
