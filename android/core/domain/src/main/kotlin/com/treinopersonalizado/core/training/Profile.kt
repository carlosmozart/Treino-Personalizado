package com.treinopersonalizado.core.training

enum class BurnFormula(val wire: String) { MIFFLIN("mifflin"), HARRIS("harris"), KATCH("katch") }

data class Profile(
    val birthdate: String = "", val sex: Sex = Sex.UNKNOWN, val activity: ActivityLevel = ActivityLevel.MODERATE, val formula: BurnFormula = BurnFormula.MIFFLIN,
    val heightCm: Double? = null, val weightKg: Double? = null, val fatPercent: Double? = null, val targetKg: Double? = null, val weighIns: List<WeighIn> = emptyList(),
) {
    /** O da última pesagem; sem nenhuma, o do cadastro. */
    val currentKg: Double? get() = (weighIns.lastOrNull()?.weight ?: weightKg)?.takeIf { it > 0 }

    /** Anos completos; nulo sem uma data que sirva. */
    fun age(today: String): Int? {
        if (!Dates.exists(birthdate)) return null
        val years = today.take(4).toInt() - birthdate.take(4).toInt()
        return (if (today.drop(5) < birthdate.drop(5)) years - 1 else years).takeIf { it in 0..129 }
    }

    /** Metabolismo basal, em kcal por dia, pela fórmula escolhida. */
    fun metabolism(today: String): Double? {
        val kg = currentKg ?: return null
        val cm = heightCm?.takeIf { it > 0 } ?: return null
        return when (formula) {
            BurnFormula.MIFFLIN -> Health.mifflin(kg, cm, age(today), sex)
            BurnFormula.HARRIS -> Health.harrisBenedict(kg, cm, age(today), sex)
            BurnFormula.KATCH -> Health.katchMcArdle(kg, fatPercent)
        }
    }
}
