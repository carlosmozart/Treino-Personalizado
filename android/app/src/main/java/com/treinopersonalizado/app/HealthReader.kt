package com.treinopersonalizado.app

import android.os.Build
import androidx.annotation.RequiresApi
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate
import java.time.Period
import kotlin.reflect.KClass

/** Relógio, parte 2: só leitura. */
@RequiresApi(Build.VERSION_CODES.P)
class HealthReader(private val access: HealthAccess) {
    private val client get() = access.client

    companion object {
        /** Limite de leitura, para uma resposta não crescer sem fim. */
        private const val MAX_PAGES = 20
    }

    private suspend fun <T : Record> readAll(type: KClass<T>, start: Instant, end: Instant): List<T> {
        val out = mutableListOf<T>()
        var token: String? = null
        var pages = 0
        do {
            val response = client.readRecords(
                ReadRecordsRequest(type, TimeRangeFilter.between(start, end), pageSize = 1000, pageToken = token)
            )
            out += response.records
            token = response.pageToken
            pages++
        } while (!token.isNullOrEmpty() && pages < MAX_PAGES)
        return out
    }

    /** Batimentos como pares [ms, bpm], em ordem, e de quais apps vieram. */
    suspend fun heartRate(range: HealthRange): Pair<JSONArray, JSONArray> {
        val records = readAll(HeartRateRecord::class, range.start, range.end)
        val samples = records
            .flatMap { r -> r.samples.map { it.time.toEpochMilli() to it.beatsPerMinute } }
            .sortedBy { it.first }
        val out = JSONArray()
        for ((t, bpm) in samples) out.put(JSONArray().put(t).put(bpm))
        return out to JSONArray(records.map { it.metadata.dataOrigin.packageName }.distinct())
    }

    suspend fun sleep(range: HealthRange): JSONArray {
        val out = JSONArray()
        for (r in readAll(SleepSessionRecord::class, range.start, range.end)) {
            val stages = JSONArray()
            for (s in r.stages) stages.put(JSONArray().put(s.startTime.toEpochMilli()).put(s.endTime.toEpochMilli()).put(s.stage))
            out.put(
                JSONObject()
                    .put("start", r.startTime.toEpochMilli())
                    .put("end", r.endTime.toEpochMilli())
                    .put("origin", r.metadata.dataOrigin.packageName)
                    .put("stages", stages)
            )
        }
        return out
    }

    /** Passos por dia (datas locais, fim exclusivo), já sem contar duas vezes o que veio de dois apps. */
    suspend fun steps(start: String, end: String): JSONArray {
        // datas locais: o Health Connect usa o fuso do aparelho
        val from = LocalDate.parse(start).atStartOfDay()
        val to = LocalDate.parse(end).atStartOfDay()
        val groups = client.aggregateGroupByPeriod(
            AggregateGroupByPeriodRequest(
                metrics = setOf(StepsRecord.COUNT_TOTAL),
                timeRangeFilter = TimeRangeFilter.between(from, to),
                timeRangeSlicer = Period.ofDays(1),
            )
        )
        val out = JSONArray()
        for (g in groups) {
            val count = g.result[StepsRecord.COUNT_TOTAL] ?: continue
            out.put(JSONObject().put("date", g.startTime.toLocalDate().toString()).put("count", count))
        }
        return out
    }

    /** Batimentos pelo total do Health Connect: média, máxima, mínima e quantas medidas, e de quais apps. */
    suspend fun heartTotals(range: HealthRange): JSONObject {
        val r = client.aggregate(
            AggregateRequest(
                metrics = setOf(HeartRateRecord.BPM_AVG, HeartRateRecord.BPM_MAX, HeartRateRecord.BPM_MIN, HeartRateRecord.MEASUREMENTS_COUNT),
                timeRangeFilter = TimeRangeFilter.between(range.start, range.end),
            )
        )
        return JSONObject()
            .put("count", r[HeartRateRecord.MEASUREMENTS_COUNT] ?: 0L)
            .put("avg", r[HeartRateRecord.BPM_AVG] ?: JSONObject.NULL)
            .put("max", r[HeartRateRecord.BPM_MAX] ?: JSONObject.NULL)
            .put("min", r[HeartRateRecord.BPM_MIN] ?: JSONObject.NULL)
            .put("origins", JSONArray(r.dataOrigins.map { it.packageName }))
    }

    /** Minutos de sono pelo total do Health Connect (sem as fases). */
    suspend fun sleepTotals(range: HealthRange): JSONObject {
        val r = client.aggregate(
            AggregateRequest(
                metrics = setOf(SleepSessionRecord.SLEEP_DURATION_TOTAL),
                timeRangeFilter = TimeRangeFilter.between(range.start, range.end),
            )
        )
        return JSONObject()
            .put("minutes", r[SleepSessionRecord.SLEEP_DURATION_TOTAL]?.toMinutes() ?: 0L)
            .put("origins", JSONArray(r.dataOrigins.map { it.packageName }))
    }

    /**
     * Diagnóstico: para cada tipo, quantos registros a leitura um a um devolve (só a primeira página)
     * e o que o total do Health Connect diz, no mesmo intervalo.
     */
    suspend fun probe(range: HealthRange): JSONObject {
        val out = JSONObject()
        suspend fun <T : Record> count(type: KClass<T>): Any = try {
            val r = client.readRecords(ReadRecordsRequest(type, TimeRangeFilter.between(range.start, range.end), pageSize = 1000))
            JSONObject().put("records", r.records.size)
                .put("origins", JSONArray(r.records.map { it.metadata.dataOrigin.packageName }.distinct()))
        } catch (x: Exception) {
            "erro: ${x.javaClass.simpleName}: ${x.message}"
        }
        out.put("heart", count(HeartRateRecord::class))
        out.put("sleep", count(SleepSessionRecord::class))
        out.put("steps", count(StepsRecord::class))
        out.put("exercise", count(ExerciseSessionRecord::class))
        out.put("lastHeart", try { lastHeart() } catch (x: Exception) { "erro: ${x.javaClass.simpleName}: ${x.message}" })
        out.put("history", JSONObject().put("available", access.historyAvailable())
            .put("granted", HealthPermission.PERMISSION_READ_HEALTH_DATA_HISTORY in client.permissionController.getGrantedPermissions()))
        out.put("heartTotals", try { heartTotals(range) } catch (x: Exception) { "erro: ${x.javaClass.simpleName}: ${x.message}" })
        out.put("sleepTotals", try { sleepTotals(range) } catch (x: Exception) { "erro: ${x.javaClass.simpleName}: ${x.message}" })
        return out
    }

    /**
     * O batimento mais novo do último ano, de qualquer app: diz se o app do relógio grava batimentos
     * e de quando é o último. Sem a permissão de histórico, só vem o que o Health Connect deixa ler.
     */
    suspend fun lastHeart(): Any {
        val end = Instant.now().plusSeconds(12 * 3600)
        val start = end.minusSeconds(366L * 24 * 3600)
        val r = client.readRecords(
            ReadRecordsRequest(HeartRateRecord::class, TimeRangeFilter.between(start, end), ascendingOrder = false, pageSize = 5)
        ).records
        val newest = r.flatMap { rec -> rec.samples.map { it to rec.metadata.dataOrigin.packageName } }
            .maxByOrNull { it.first.time } ?: return JSONObject.NULL
        return JSONObject()
            .put("at", newest.first.time.toEpochMilli())
            .put("bpm", newest.first.beatsPerMinute)
            .put("origin", newest.second)
    }

    suspend fun exercises(range: HealthRange): JSONArray {
        val out = JSONArray()
        for (r in readAll(ExerciseSessionRecord::class, range.start, range.end)) {
            out.put(
                JSONObject()
                    .put("start", r.startTime.toEpochMilli())
                    .put("end", r.endTime.toEpochMilli())
                    .put("type", r.exerciseType)
                    .put("title", r.title ?: JSONObject.NULL)
                    .put("origin", r.metadata.dataOrigin.packageName)
                    .put("clientId", r.metadata.clientRecordId ?: JSONObject.NULL)
            )
        }
        return out
    }
}
