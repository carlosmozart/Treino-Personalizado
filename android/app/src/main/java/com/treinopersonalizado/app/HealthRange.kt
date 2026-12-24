package com.treinopersonalizado.app

import android.os.Build
import androidx.annotation.RequiresApi
import java.time.Instant
import java.time.format.DateTimeParseException

/** O intervalo pedido pela página, já conferido: o Health Connect fecha a leitura com um erro obscuro se ele vier invertido. */
@RequiresApi(Build.VERSION_CODES.O)
class HealthRange private constructor(val start: Instant, val end: Instant) {
    companion object {
        /** Null se faltar um lado, se não for um instante em UTC ou se o fim não vier depois do começo. */
        fun parse(start: String?, end: String?): HealthRange? = try {
            val from = Instant.parse(start ?: return null)
            val to = Instant.parse(end ?: return null)
            if (to > from) HealthRange(from, to) else null
        } catch (e: DateTimeParseException) {
            null
        }
    }
}
