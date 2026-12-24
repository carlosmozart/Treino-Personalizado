package com.treinopersonalizado.app

import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.annotation.RequiresApi
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.HealthConnectFeatures
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord

/** Relógio, parte 1: o Health Connect existe aqui, e o que a pessoa liberou. Só do Android 9 em diante. */
@RequiresApi(Build.VERSION_CODES.P)
class HealthAccess(private val context: Context) {
    val client by lazy { HealthConnectClient.getOrCreate(context) }

    companion object {
        private val KINDS: Map<String, String> = mapOf(
            "heart" to HealthPermission.getReadPermission(HeartRateRecord::class),
            "sleep" to HealthPermission.getReadPermission(SleepSessionRecord::class),
            "steps" to HealthPermission.getReadPermission(StepsRecord::class),
            "exercise-read" to HealthPermission.getReadPermission(ExerciseSessionRecord::class),
            "exercise-write" to HealthPermission.getWritePermission(ExerciseSessionRecord::class),
            // ler o que foi gravado mais de 30 dias antes da primeira permissão (Health Connect novo)
            "history" to HealthPermission.PERMISSION_READ_HEALTH_DATA_HISTORY,
        )
    }

    /** Se este Health Connect conhece a permissão de histórico (as versões antigas, não). */
    fun historyAvailable(): Boolean = try {
        client.features.getFeatureStatus(HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_HISTORY) ==
            HealthConnectFeatures.FEATURE_STATUS_AVAILABLE
    } catch (x: Exception) {
        false
    }

    fun sdkStatus(): String = when (HealthConnectClient.getSdkStatus(context)) {
        HealthConnectClient.SDK_AVAILABLE -> "available"
        HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "update-required"
        else -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) "unsupported" else "not-installed"
    }

    fun available(): Boolean = HealthConnectClient.getSdkStatus(context) == HealthConnectClient.SDK_AVAILABLE

    /** As partes já liberadas, com os nomes curtos do app. */
    suspend fun granted(): List<String> {
        val perms = client.permissionController.getGrantedPermissions()
        return KINDS.filterValues { it in perms }.keys.toList()
    }

    fun permissionIntent(kinds: List<String>): Intent? {
        val perms = kinds.filter { it != "history" || historyAvailable() }.mapNotNull { KINDS[it] }.toSet()
        if (perms.isEmpty()) return null
        return PermissionController.createRequestPermissionResultContract().createIntent(context, perms)
    }

    fun settingsIntent(): Intent =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) Intent("android.health.connect.action.HEALTH_HOME_SETTINGS")
        else Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS)
}
