package com.treinopersonalizado.core.exchange

import com.treinopersonalizado.core.training.Alternative
import com.treinopersonalizado.core.training.Backoff
import com.treinopersonalizado.core.training.FailurePlan
import com.treinopersonalizado.core.training.Finisher
import com.treinopersonalizado.core.training.Load
import com.treinopersonalizado.core.training.Mode
import com.treinopersonalizado.core.training.Plan
import com.treinopersonalizado.core.training.PlanDay
import com.treinopersonalizado.core.training.PlanExercise
import com.treinopersonalizado.core.training.Rotation
import com.treinopersonalizado.core.training.Technique
import com.treinopersonalizado.core.training.Weekday

/** A pilha da máquina de quem mandou: só entra no plano se a pessoa confirmar. */
data class ImportedStack(val exerciseId: String, val name: String, val stack: List<Double>)

sealed interface PlanRead {
    data class Refused(val reason: String) : PlanRead
    /** `notes`: o que mudou ou pede atenção, para mostrar antes de importar. */
    data class Ready(val plan: Plan, val notes: List<String>, val stacks: List<ImportedStack>) : PlanRead
}

/** O arquivo de um plano, para mandar a outra pessoa. O formato é o de plan-share.ts. */
object PlanFile {
    const val KIND = "treino-personalizado/plano"
    const val VERSION = 1
    private const val MAX_EXERCISES = 10
    const val MAX_SLOTS = 14
    private const val MAX_STEP = 50.0
    private const val MAX_STACK = 60

    // ---------- mandar ----------

    /** `ROUTINE` vai sempre; `LOAD`, só com as cargas; `NOTE` é texto escrito à mão, só com as observações. O resto não sai do aparelho. */
    private enum class Share { ROUTINE, LOAD, NOTE }

    private val exercise = fields(
        "name mode sets reps repMin repMax increment perSide sideRestSeconds seconds minutes km restSeconds superset supersetRest optional alternatives finisher wendler toFailure backoff repHold warmupSets stack",
        "weight lockWeight tm", "tip",
    )
    private val day = fields("name focus optional exercises second", "", "note")
    private val plan = fields("name days progression rotation", "", "description")

    private fun fields(routine: String, load: String, note: String) =
        listOf(routine to Share.ROUTINE, load to Share.LOAD, note to Share.NOTE).flatMap { (names, share) -> names.split(" ").map { it to share } }.toMap()

    /** O arquivo. Sem `loads`, nenhuma carga nem carga máxima vai; sem `notes`, nenhum texto livre. */
    fun export(source: Tree, loads: Boolean, notes: Boolean): Tree {
        fun pick(v: Tree, fields: Map<String, Share>) = v.filterKeys { k ->
            when (fields[k]) {
                Share.ROUTINE -> true
                Share.LOAD -> loads
                Share.NOTE -> notes
                null -> false
            }
        }
        val days = Weekday.entries.associate { k ->
            val d = tree(tree(source["days"])!![k.wire])!!
            k.wire to pick(d, day) + ("exercises" to (d["exercises"] as List<*>).map { item ->
                val e = tree(item)!!
                // no assistido os quilos são ajuda: o 5/3/1 não vale e não vai no arquivo
                val assisted = Load.isAssisted(e["name"] as String)
                val follows531 = !assisted && (e["wendler"] == true || (e["tm"] as? Double ?: 0.0) != 0.0)
                mapOf("weight" to 0.0) + pick(if (assisted) e - "tm" - "wendler" else e, exercise) + (if (follows531) mapOf("wendler" to true) else emptyMap())
            })
        }
        // o "recomeçar do A" é da história de quem manda
        val rotation = tree(source["rotation"])?.let { mapOf("rotation" to mapOf("order" to it["order"], "perWeek" to it["perWeek"])) }.orEmpty()
        return mapOf("kind" to KIND, "version" to VERSION, "loads" to loads, "plan" to mapOf("description" to "") + pick(source, plan) + mapOf("days" to days, "trainingTime" to "") + rotation)
    }

    // ---------- receber ----------

    /** Um plano novo, com ids novos e tudo conferido, ou o motivo da recusa. */
    fun read(text: String, today: String, makeId: (String) -> String): PlanRead {
        val raw = try { Json.parse(text) } catch (_: BadJson) { return PlanRead.Refused("O arquivo não é um plano válido.") }
        val file = tree(raw)
        val p = tree(file?.get("plan"))
        val days = tree(p?.get("days"))
        if (file?.get("kind") != KIND || p == null || days == null) return PlanRead.Refused("Este arquivo não é um plano do Treino Personalizado. Para restaurar um backup, use Perfil → Dados e backup.")
        if ((file["version"] as? Double ?: 0.0) > VERSION) return PlanRead.Refused("Este plano foi salvo por uma versão mais nova do app. Atualize o app e importe de novo.")
        return Reader(today, makeId).read(file, p, days)
    }

    private class Reader(private val today: String, private val makeId: (String) -> String) {
        private val fixed = mutableListOf<String>()
        private val needMax = mutableListOf<String>()
        private val stacks = mutableListOf<ImportedStack>()
        private var loaded = false

        private fun within(v: Any?, range: ClosedRange<Double>, default: Double, name: String): Double {
            val n = (v as? Double)?.takeIf { it.isFinite() } ?: return default
            return n.coerceIn(range).also { if (it != n) fixed += name }
        }

        private fun list(d: Tree?) = (d?.get("exercises") as? List<*>).orEmpty().mapNotNull(::tree)

        fun read(file: Tree, p: Tree, source: Tree): PlanRead {
            // até a 3.43, o arquivo "sem cargas" zerava as cargas e deixava a carga máxima de quem mandou
            val withLoads = file["loads"] as? Boolean ?: Weekday.entries.any { k -> list(tree(source[k.wire])).any { (it["weight"] as? Double ?: 0.0) > 0 } }
            var over = 0
            var nameless = 0
            var plan = Plan("", emptyMap())
            for (k in Weekday.entries) {
                val d = tree(source[k.wire]).orEmpty()
                val all = list(d)
                val named = all.filter { text(it["name"], 80).clean().isNotEmpty() }
                nameless += all.size - named.size
                over += (named.size - MAX_EXERCISES).coerceAtLeast(0)
                plan = plan.with(k, PlanDay(
                    text(d["name"], 80), text(d["focus"], 120), d["optional"] == true, named.take(MAX_EXERCISES).map { exercise(it, withLoads) },
                    text(d["note"], 1000).clean().ifEmpty { null }, weekday(d["second"])?.takeIf { it != k },
                ))
            }
            if (plan.days.values.all { it.isEmpty() }) return PlanRead.Refused("O plano do arquivo não tem nenhum exercício.")
            val rotation = rotation(tree(p["rotation"]))
            if (rotation != null && rotation.order.size == MAX_SLOTS && rotation.order.all { it == null }) return PlanRead.Refused("A rotação precisa incluir um treino.")
            val time = text(p["trainingTime"], 5)
            plan = plan.copy(
                id = makeId("plano"), name = text(p["name"], 80).clean().ifEmpty { "Plano compartilhado" }, description = text(p["description"], 500),
                trainingTime = if (clock.matches(time)) time else "", createdAt = today, updatedAt = today, linear = p["progression"] == "linear", rotation = rotation,
            )
            fun some(n: Int, one: String, many: String) = "$n ${if (n == 1) one else many}"
            return PlanRead.Ready(plan, listOfNotNull(
                if (needMax.isEmpty()) null else "5/3/1 em ${names(needMax)}: o arquivo não traz a carga máxima de treino (TM). Diga a sua no Plano; até lá, o treino abre sem as cargas do ciclo.",
                if (loaded) "O arquivo traz as cargas de quem mandou. Confira cada uma antes de treinar." else null,
                if (over > 0) "${some(over, "exercício ficou", "exercícios ficaram")} de fora: passam do limite de $MAX_EXERCISES por dia." else null,
                if (nameless > 0) "${some(nameless, "exercício sem nome ficou", "exercícios sem nome ficaram")} de fora." else null,
                if (fixed.isEmpty()) null else "Números fora do que o app aceita foram acertados em ${names(fixed)}.",
            ), stacks)
        }

        private fun names(list: List<String>) = list.distinct().let { u -> if (u.size > 3) "${u.take(3).joinToString(", ")} e mais ${u.size - 3}" else u.joinToString(", ") }

        private fun rotation(r: Tree?): Rotation? {
            val order = (r?.get("order") as? List<*>)?.filter { it == Trees.REST || weekday(it) != null }?.take(MAX_SLOTS)?.map(::weekday) ?: return null
            val week = (r["perWeek"] as? Double)?.let { Math.round(it.coerceIn(1.0, 7.0)).toInt() }
            return Rotation(order, week ?: order.filterNotNull().distinct().size.coerceAtLeast(1))
        }

        private fun exercise(e: Tree, withLoads: Boolean): PlanExercise {
            val name = text(e["name"], 80).clean()
            fun real(key: String, min: Double, max: Double, default: Double) = within(e[key], min..max, default, name)
            fun whole(v: Any?, min: Int, max: Int, default: Int) = Math.round(within(v, min.toDouble()..max.toDouble(), default.toDouble(), name)).toInt()
            fun given(key: String, min: Int, max: Int, default: Int) = if (e[key] is Double) whole(e[key], min, max, default) else null
            fun above(key: String, least: Double) = (e[key] as? Double ?: 0.0).let { it > 0 && it >= least }

            val mode = modeOf(e["mode"]) ?: Mode.REPS
            val id = makeId("ex")
            val sets = whole(e["sets"], 1, 20, 3)
            val reps = whole(e["reps"], 0, 100, 10)
            var ex = PlanExercise(
                id, name, sets, reps, if (withLoads) real("weight", 0.0, 999.0, 0.0) else 0.0, mode, minutes = real("minutes", 0.0, 300.0, 0.0), km = real("km", 0.0, 200.0, 0.0), optional = e["optional"] == true,
                alternatives = (e["alternatives"] as? List<*>).orEmpty().mapNotNull(::tree).map { Alternative(text(it["name"], 80).clean(), modeOf(it["mode"]) ?: Mode.REPS) }.filter { it.name.isNotEmpty() }.take(5),
                seconds = given("seconds", 5, 600, 30), restSeconds = given("restSeconds", 0, 600, 90), repMin = given("repMin", 1, 100, reps), repMax = given("repMax", 1, 100, reps),
                increment = if (above("increment", 0.0)) real("increment", 0.1, MAX_STEP, 2.5) else null, superset = text(e["superset"], 40).ifEmpty { null },
            )
            val (min, max) = ex.repMin to ex.repMax
            if (min != null && max != null && min > max) {
                ex = ex.copy(repMin = max, repMax = min)
                fixed += name
            }
            if (mode == Mode.REPS) {
                val finisher = tree(e["finisher"])
                val technique = Technique.entries.find { it.wire == finisher?.get("technique") }
                val assisted = Load.isAssisted(name)
                val max531 = !assisted && above("tm", 0.0)
                ex = ex.copy(
                    toFailure = failure(e["toFailure"], sets),
                    backoff = tree(e["backoff"])?.takeIf { it["percent"] is Double && sets > 1 }?.let { b ->
                        Backoff(whole(b["percent"], 50, 95, 85).toDouble(), if (b["reps"] is Double) whole(b["reps"], 1, 100, reps) else null)
                    },
                    repHold = if (above("repHold", 1.0)) whole(e["repHold"], 1, 30, 3) else null,
                    perSide = e["perSide"] == true, sideRestSeconds = if (e["perSide"] == true && above("sideRestSeconds", 0.0)) whole(e["sideRestSeconds"], 1, 300, 15) else null,
                    warmupSets = if (above("warmupSets", 1.0)) whole(e["warmupSets"], 1, 5, 1) else 0,
                    // a primeira série nunca é da técnica
                    finisher = if (technique != null && (finisher!!["sets"] as? Double ?: 0.0) >= 1 && sets > 1) Finisher(technique, whole(finisher["sets"], 1, minOf(3, sets - 1), 1)) else null,
                    follows531 = !assisted && e["wendler"] == true || max531,
                )
                if (withLoads && max531) ex = ex.copy(trainingMax = real("tm", 1.0, 500.0, 0.0), trainingMaxSince = today) else if (ex.follows531) needMax += name
            }
            if (mode != Mode.CARDIO) {
                if (withLoads && e["lockWeight"] == true) ex = ex.copy(lockWeight = true)
                if (ex.weight > 0 || ex.trainingMax != null) loaded = true
                val stack = (e["stack"] as? List<*>).orEmpty().filterIsInstance<Double>().filter { it > 0 && it < 1000 }.distinct().sorted().take(MAX_STACK)
                if (stack.isNotEmpty()) stacks += ImportedStack(id, name, stack)
            }
            return ex.copy(
                supersetRest = if (ex.superset != null && above("supersetRest", 0.0)) whole(e["supersetRest"], 5, 300, 30) else null, tip = text(e["tip"], 300).clean().ifEmpty { null },
            )
        }

        private fun failure(v: Any?, sets: Int): FailurePlan? = when (v) {
            true -> FailurePlan.Last
            "all" -> FailurePlan.All
            is List<*> -> {
                val chosen = v.filterIsInstance<Double>().map { Math.round(it).toInt() }.filter { it in 1..sets }.distinct().sorted()
                when {
                    chosen.isEmpty() -> null
                    chosen.size == sets && sets > 1 -> FailurePlan.All
                    chosen == listOf(sets) -> FailurePlan.Last
                    else -> FailurePlan.Chosen(chosen)
                }
            }
            else -> null
        }
    }

    private val clock = Regex("[0-9]{1,2}:[0-9]{2}")
}
