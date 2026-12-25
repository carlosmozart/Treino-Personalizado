package com.treinopersonalizado.core.exchange

import com.treinopersonalizado.core.records.ExerciseName
import com.treinopersonalizado.core.training.ActivityLevel
import com.treinopersonalizado.core.training.Challenges
import com.treinopersonalizado.core.training.Dates
import com.treinopersonalizado.core.training.EntryText
import com.treinopersonalizado.core.training.Health
import com.treinopersonalizado.core.training.Metrics
import com.treinopersonalizado.core.training.Mode
import com.treinopersonalizado.core.training.Plan
import com.treinopersonalizado.core.training.PlanExercise
import com.treinopersonalizado.core.training.Profile
import com.treinopersonalizado.core.training.QueryData
import com.treinopersonalizado.core.training.Reports
import com.treinopersonalizado.core.training.Sex
import com.treinopersonalizado.core.training.WeekVolume
import com.treinopersonalizado.core.training.Weekday
import com.treinopersonalizado.core.training.comma
import com.treinopersonalizado.core.training.round1
import java.util.Locale

enum class AiGoal(val wire: String, internal val text: String) {
    MUSCLE("hipertrofia", "ganhar massa muscular (hipertrofia)"),
    WEIGHT_LOSS("emagrecimento", "emagrecer preservando a massa muscular que já tenho"),
    RECOMPOSITION("recomposicao", "perder gordura e ganhar músculo ao mesmo tempo"),
    STRENGTH("forca", "ganhar força nos principais movimentos"),
    CONDITIONING("condicionamento", "melhorar meu condicionamento físico geral"),
}

data class AiRequest(val goal: AiGoal, val days: Int, val minutes: Int, val notes: String = "", val health: Boolean = true, val current: Boolean = true)

/**
 * Os pedidos que a pessoa copia e cola na IA que quiser (ai-prompt.ts e ai-review.ts). O app não fala com
 * IA nenhuma: só junta o que sabe num texto.
 */
object AiTexts {
    private val activity = mapOf(ActivityLevel.SEDENTARY to "sedentário", ActivityLevel.MODERATE to "moderado", ActivityLevel.INTENSE to "intenso")
    private const val REVIEW_SESSIONS = 4
    private const val WEEKS = 4
    private const val NO_BLOCK = "\"NÃO CONSEGUI GERAR BLOCO IMPORTÁVEL: \""

    private fun full(date: String) = "${Dates.dayMonth(date)}/${date.take(4)}"
    private fun days(n: Int) = "$n ${if (n == 1) "dia" else "dias"}"

    /** Só um ponto de partida, pela distância até o peso desejado. */
    fun suggestedGoal(p: Profile): AiGoal {
        val now = p.currentKg ?: return AiGoal.MUSCLE
        val target = p.targetKg?.takeIf { it > 0 } ?: return AiGoal.MUSCLE
        return if (target < now - 1) AiGoal.WEIGHT_LOSS else if (target > now + 1) AiGoal.MUSCLE else AiGoal.RECOMPOSITION
    }

    fun trainingDays(plan: Plan?): Int = Weekday.entries.count { plan?.has(it) == true }.takeIf { it > 0 } ?: 3

    // ---------- plano novo ----------

    fun newPlan(data: QueryData, profile: Profile, ask: AiRequest, today: String): String {
        val days = (ask.days.takeIf { it != 0 } ?: 3).coerceIn(1, 7)
        val minutes = (ask.minutes.takeIf { it != 0 } ?: 60).coerceAtLeast(10)
        val notes = ask.notes.clean()
        val current = if (ask.current) currentPlan(data) else emptyList()
        return buildList {
            add("Quero que você monte um plano de treino de musculação para mim.", "")
            if (ask.health) add("## SOBRE MIM", *about(profile, today).toTypedArray(), "")
            add("## MEU OBJETIVO", "Quero ${ask.goal.text}.", "")
            add("## MINHA DISPONIBILIDADE", "- ${days(days)} de treino por semana", "- Cerca de $minutes minutos por treino", "")
            if (current.isNotEmpty()) {
                add("## O QUE EU TREINO HOJE", *current.toTypedArray(), "")
                add("Onde aparece uma data, essa é a carga que eu realmente usei da última vez. Onde está escrito \"ainda não registrado\", é a carga que está planejada mas que eu ainda não confirmei na prática.", "")
            }
            val volume = if (ask.current) Reports.weeklyVolume(data, today, WEEKS).filter { it.workouts > 0 } else emptyList()
            if (volume.isNotEmpty()) add("## MEU VOLUME DAS ÚLTIMAS SEMANAS", *volume.map(::volumeLine).toTypedArray(), "")
            add("## OBSERVAÇÕES IMPORTANTES")
            // sem observações a IA não sabe de lesão nenhuma: o texto pede o cuidado no lugar da pessoa
            add(notes.ifEmpty { "Não informei limitações físicas. Parta do princípio de que você não sabe nada sobre lesões, dores ou restrições que eu possa ter: para todo exercício que exija mais técnica ou que carregue mais a coluna, o joelho ou o ombro, avise e ofereça uma alternativa mais segura." }, "")
            add("## O QUE EU PRECISO QUE VOCÊ FAÇA", "Monte um plano semanal com ${days(days)} de treino.", "")
            add(
                "Primeiro escreva o plano de forma legível, dia a dia, com:", "- o dia da semana, um nome curto para o treino e o foco muscular",
                "- a lista de exercícios, cada um com o número de séries e de repetições", "- uma frase explicando por que você dividiu a semana desse jeito", "",
            )
            val rules = listOfNotNull(
                "NÃO invente cargas para os exercícios que eu já faço — mantenha as que eu já venho usando.".takeIf { current.isNotEmpty() },
                "Para exercícios novos, não chute um peso: escreva \"definir na prática\" e explique em uma linha como eu encontro a carga certa.",
                "Use UM número de repetições por exercício, nunca uma faixa. Em vez de \"8 a 10 repetições\", escreva 8.",
                "Distribua os exercícios para caberem nos $minutes minutos que eu tenho: cada série consome cerca de 2 minutos entre execução e descanso, e reserve 10 minutos para aquecimento.",
                if (notes.isEmpty()) "Trate as observações acima como parte do pedido: aponte os exercícios mais exigentes e ofereça alternativa para cada um."
                else "Respeite as limitações, lesões e equipamentos que eu citei nas observações.",
                "Use os nomes de exercícios como são conhecidos em academia no Brasil.",
                "Se algum dado meu indicar que eu deveria falar com um médico ou educador físico antes de começar, me diga isso primeiro.",
            )
            add("Siga estas regras:", *rules.mapIndexed { i, r -> "${i + 1}. $r" }.toTypedArray(), "")
            add("Por último, repita o plano inteiro no formato abaixo, DENTRO de um bloco de código (```), para eu conseguir importar no meu app:")
            add("Se você não conseguir seguir esse formato, não invente um bloco incompleto: responda exatamente $NO_BLOCK e explique o motivo em seguida.", "")
            addAll(newExample)
            add("")
            addAll(rules())
        }.joinToString("\n")
    }

    private fun MutableList<String>.add(vararg lines: String) { addAll(lines) }

    private fun about(p: Profile, today: String): List<String> {
        val age = p.age(today)
        val height = p.heightCm?.takeIf { it > 0 }
        val metabolism = p.metabolism(today)
        val bmi = if (height == null) null else p.currentKg?.let { Health.bmi(it, height) }?.takeIf { Health.bmiApplies(age) }
        return listOfNotNull(
            age?.let { "- Idade: $it anos" }, "- Sexo: ${p.sex.wire}".takeIf { p.sex != Sex.UNKNOWN }, height?.let { "- Altura: ${comma(it)} cm" }, p.currentKg?.let { "- Peso atual: ${comma(it)} kg" },
            p.targetKg?.takeIf { it > 0 }?.let { "- Peso que quero atingir: ${comma(it)} kg" }, bmi?.let { "- IMC: ${comma(round1(it))} (${Health.bmiLabel(it).lowercase(Locale.ROOT)})" },
            p.fatPercent?.takeIf { it > 0 }?.let { "- Gordura corporal: ${comma(it)}%" }, "- Nível de atividade no dia a dia: ${activity[p.activity]}",
            metabolism?.let { "- Gasto calórico diário estimado: ${Math.round(Health.dailyBurn(it, p.activity))} kcal (metabolismo basal ${Math.round(it)} kcal)" },
        )
    }

    private fun volumeLine(w: WeekVolume) = "- ${Dates.dayMonth(w.start)} a ${Dates.dayMonth(w.end)}: ${Challenges.thousands(w.volume)} kg levantados em ${w.workouts} ${if (w.workouts == 1) "treino" else "treinos"}"

    /** O plano com as cargas de verdade, do histórico, e não as metas cadastradas. */
    private fun currentPlan(data: QueryData): List<String> {
        val plan = data.training.plans.find { it.id == data.training.activePlanId } ?: return emptyList()
        return Weekday.entries.map(plan::day).zip(Weekday.entries).filter { (d) -> d.exercises.isNotEmpty() }.flatMapIndexed { i, (d, k) ->
            (if (i > 0) listOf("") else emptyList()) + "${d.name.ifEmpty { k.wire }}${if (d.focus.isEmpty()) "" else " — foco: ${d.focus}"}" + d.exercises.filter { it.name.clean().isNotEmpty() }.map { ex ->
                val last = Metrics.sessionsOf(data.workouts, ExerciseName.key(ex.name)).lastOrNull()
                "  - ${ex.name}: ${if (last == null) "${planned(ex)} (ainda não registrado)" else "${EntryText.of(last.entry)} (última vez em ${full(last.workout.date)})"}"
            }
        }
    }

    private fun planned(ex: PlanExercise): String =
        if (ex.mode == Mode.CARDIO) "${comma(ex.minutes)}min${if (ex.km != 0.0) " · ${comma(ex.km)}km" else ""}"
        else "${ex.sets}x${if (ex.mode == Mode.TIME) "${ex.seconds ?: 30}s" else ex.reps}${if (ex.weight != 0.0) " · ${comma(ex.weight)}kg" else ""}"

    // ---------- converter o que já existe ----------

    /** Para quem já tem um treino pronto em algum texto: a IA só o reescreve no formato do bloco. */
    fun convert(pasted: String = ""): String {
        val workout = pasted.clean()
        return buildList {
            add(if (workout.isEmpty()) "Quero importar no meu app de treino o treino que você montou para mim nesta conversa." else "Tenho o treino abaixo e quero importá-lo no meu app de treino.", "")
            if (workout.isNotEmpty()) add("## MEU TREINO", workout, "")
            add(
                "## O QUE EU PRECISO QUE VOCÊ FAÇA",
                "Reescreva esse treino no formato abaixo, DENTRO de um bloco de código (```). Não é para montar um treino novo nem para melhorar o que existe:",
                "1. Mantenha os mesmos exercícios, na mesma ordem, com as mesmas séries, repetições e cargas.",
                "2. Se o treino diz o dia da semana de cada treino, use esse dia.",
                "3. Se ele não diz (Treino A, B, C ou Dia 1, 2, 3), distribua em dias alternados a partir de segunda (SEG, QUA, SEX…) e use o nome original, como \"Treino A\", no nome do treino.",
                "4. Aquecimento, alongamento e dicas de execução ficam de fora; cardio entra como exercício do tipo \"cardio\".",
                "5. Se faltar o número de séries ou de repetições de algum exercício, use 3 séries de 10 e me avise depois do bloco.", "",
                "Se você não encontrar nenhum treino para converter, responda exatamente $NO_BLOCK e explique o motivo em seguida.", "",
            )
            addAll(convertExample)
            add("")
            addAll(rules(
                load = "- A carga vai em kg, só quando o treino informar; senão, fica vazia.", alternative = "- A alternativa só entra se o treino já citar uma para aquele exercício; senão, deixe vazia.",
                extra = listOf("- Em \"forca\", as repetições podem ser um número (10) ou uma faixa com hífen (8-12), como estiver no treino."),
            ))
        }.joinToString("\n")
    }

    // ---------- revisão ----------

    /** O plano no mesmo bloco que a IA devolve. */
    fun block(plan: Plan): List<String> {
        fun safe(text: String) = text.replace('|', '/')
        return listOf("[PLANO]") + Weekday.entries.filter(plan::has).flatMap { k ->
            val d = plan.day(k)
            listOf("DIA | ${k.wire} | ${safe(d.name).ifEmpty { k.full }} | ${safe(d.focus)}") + d.exercises.map { ex ->
                val (type, value) = when (ex.mode) {
                    Mode.CARDIO -> "cardio" to Json.text(ex.minutes)
                    Mode.TIME -> "tempo" to "${ex.seconds ?: 30}"
                    Mode.REPS -> "forca" to AiReview.reps(ex, "-")
                }
                "EX | ${safe(ex.name)} | $type | ${if (ex.mode == Mode.CARDIO) 1 else ex.sets} | $value | ${if (ex.weight != 0.0) comma(ex.weight) else ""} | ${safe(ex.alternatives.firstOrNull()?.name.orEmpty())}"
            }
        } + "[FIM]"
    }

    fun review(data: QueryData, plan: Plan, goal: AiGoal, notes: String, today: String): String = buildList {
        add("Quero que você revise o meu plano de treino atual com base no que eu realmente fiz nas últimas semanas.", "")
        add("## MEU OBJETIVO", "Quero ${goal.text}.", "")
        add("## MEU PLANO ATUAL", "```", *block(plan).toTypedArray(), "```", "")
        add("## O QUE EU FIZ NAS ÚLTIMAS SEMANAS")
        add("- Treinos por semana: ${Reports.weeklyVolume(data, today, WEEKS).joinToString(" · ") { "${Dates.dayMonth(it.start)} a ${Dates.dayMonth(it.end)}: ${it.workouts}" }}")
        for (ex in Weekday.entries.flatMap { plan.days[it].orEmpty() }.distinctBy { ExerciseName.key(it.name) }) {
            val key = ExerciseName.key(ex.name).ifEmpty { continue }
            val last = Metrics.sessionsOf(data.workouts, key).takeLast(REVIEW_SESSIONS)
            add("- ${ex.name}: ${last.joinToString(" | ") { "${Dates.dayMonth(it.workout.date)} ${EntryText.of(it.entry)}" }.ifEmpty { "ainda não registrado" }}")
        }
        add("Cada sessão mostra séries x repetições e a carga usada, só das séries de trabalho (sem aquecimento).", "")
        add("## OBSERVAÇÕES IMPORTANTES", notes.clean().ifEmpty { "Não informei limitações físicas. Se algum exercício exigir mais técnica ou carregar mais a coluna, o joelho ou o ombro, avise." }, "")
        add(
            "## O QUE EU PRECISO QUE VOCÊ FAÇA",
            "1. Primeiro, liste as mudanças que você recomenda, cada uma com o motivo em uma frase, apontando no meu histórico o que levou a ela (carga parada, repetições caindo, exercício que eu não faço, volume demais ou de menos para um grupo).",
            "2. Mude só o que tiver um motivo claro. Se o plano estiver bom, diga isso e mude pouco ou nada.",
            "3. Mantenha os mesmos dias da semana e, de preferência, os mesmos exercícios; troque um exercício só quando houver um bom motivo.",
            "4. Não invente cargas: mantenha as que eu uso. Para um exercício novo, deixe a carga vazia.",
            "5. Use os nomes de exercícios como são conhecidos em academia no Brasil.", "",
            "Por último, repita o plano INTEIRO revisado (inclusive o que não mudou) no formato abaixo, DENTRO de um bloco de código (```), para eu importar no meu app e aprovar cada mudança:",
            "Se você não conseguir seguir esse formato, responda exatamente $NO_BLOCK e explique o motivo.", "",
        )
        addAll(rules(
            fields = "- Campos de EX, nesta ordem: nome | tipo | séries | repetições | carga | alternativa | motivo",
            load = "- A carga vai em kg: repita a que está no plano. Vazia quer dizer \"manter a atual\" (ou \"definir na prática\", num exercício novo).",
            alternative = "- A alternativa repete a que o exercício já tem; deixe vazia quando não houver.",
            extra = listOf(
                "- Em \"forca\", as repetições podem ser um número (10) ou uma faixa com hífen (8-12).",
                "- O motivo é uma frase curta, só nos exercícios que você mudou ou incluiu; nos que ficaram iguais, deixe vazio.",
            ),
            pipe = "dentro dos nomes nem do motivo",
        ))
    }.joinToString("\n")

    // ---------- o formato do bloco ----------

    private val newExample = listOf(
        "[PLANO]", "DIA | SEG | Push A | Peito, Ombros e Tríceps", "EX | Supino Reto com Barra | forca | 4 | 8 | | Supino Reto com Halteres",
        "EX | Elevação Lateral com Halteres | forca | 4 | 12 | |", "EX | Prancha Abdominal | tempo | 3 | 45 | |", "DIA | TER | Pull A | Costas e Bíceps", "EX | Puxada Frontal na Polia | forca | 4 | 8 | |", "[FIM]",
    )
    private val convertExample = listOf(
        "[PLANO]", "DIA | SEG | Treino A | Peito e Tríceps", "EX | Supino Reto com Barra | forca | 4 | 8-12 | 40 |", "EX | Tríceps na Polia | forca | 3 | 12 | |", "EX | Prancha Abdominal | tempo | 3 | 45 | |",
        "EX | Esteira | cardio | 1 | 20 | |", "DIA | QUA | Treino B | Costas e Bíceps", "EX | Puxada Frontal na Polia | forca | 4 | 10 | |", "[FIM]",
    )

    /** As regras do bloco; cada pedido troca as que são dele. */
    private fun rules(
        fields: String = "- Campos de EX, nesta ordem: nome | tipo | séries | repetições | carga | alternativa mais segura",
        load: String = "- A carga vai em kg, ou fica vazia quando for para definir na prática.",
        alternative: String = "- A alternativa mais segura repete, aqui dentro, a mesma que você citou no plano legível; deixe vazia quando não houver.",
        extra: List<String> = emptyList(),
        pipe: String = "dentro dos nomes",
    ): List<String> = listOf(
        "Regras do bloco:", "- Coloque o bloco inteiro dentro de ``` para as quebras de linha não se perderem.", "- Uma linha DIA para cada dia de treino, seguida das linhas EX daquele dia.",
        "- Dias de descanso não entram no bloco.", "- O dia da semana é uma destas siglas: SEG, TER, QUA, QUI, SEX, SAB, DOM.", "- Campos de DIA, nesta ordem: sigla | nome do treino | foco muscular", fields,
        "- O tipo é \"forca\", \"tempo\" (exercícios contados em segundos, como prancha) ou \"cardio\" (contados em minutos).",
        "- Nos tipos \"tempo\" e \"cardio\", o campo de repetições recebe os segundos ou os minutos.",
    ) + extra + listOf(load, alternative, "- Não use o caractere | $pipe, e não escreva mais nada dentro do bloco.")
}
