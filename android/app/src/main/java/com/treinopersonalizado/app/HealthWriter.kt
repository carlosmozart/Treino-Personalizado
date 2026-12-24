package com.treinopersonalizado.app

import android.os.Build
import androidx.annotation.RequiresApi
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.metadata.Metadata
import java.time.ZoneId

/** Relógio, parte 3: grava e apaga só os treinos deste app, pelo id do treino. */
@RequiresApi(Build.VERSION_CODES.P)
class HealthWriter(private val access: HealthAccess) {
    private val client get() = access.client

    suspend fun writeWorkout(id: String, version: Long, range: HealthRange, title: String, notes: String?) {
        val s = range.start
        val e = range.end
        val rules = ZoneId.systemDefault().rules
        val record = ExerciseSessionRecord(
            startTime = s,
            startZoneOffset = rules.getOffset(s),
            endTime = e,
            endZoneOffset = rules.getOffset(e),
            metadata = Metadata.manualEntry(clientRecordId = id, clientRecordVersion = version),
            exerciseType = ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING,
            title = title.take(100),
            notes = notes?.take(1000),
        )
        client.insertRecords(listOf(record))
    }

    suspend fun deleteWorkouts(ids: List<String>) {
        if (ids.isEmpty()) return
        client.deleteRecords(ExerciseSessionRecord::class, recordIdsList = emptyList(), clientRecordIdsList = ids)
    }
}
