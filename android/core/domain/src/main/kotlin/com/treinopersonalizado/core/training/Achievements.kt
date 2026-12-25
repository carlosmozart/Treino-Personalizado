package com.treinopersonalizado.core.training

private fun interface Need { fun of(data: RewardData, today: String): Int }
private fun need(of: (RewardData) -> Int) = Need { data, _ -> of(data) }
private fun flag(on: Boolean) = if (on) 1 else 0

private class Achievement(val id: String, val name: String, val about: String, val target: Int, val need: Need, val rpg: Boolean = false)

data class AchievementView(val id: String, val name: String, val about: String, val target: Int, val current: Int, val unlockedAt: String?)

/** Conquistas: o mesmo catálogo de achievements.ts, com os mesmos ids. */
object Achievements {
    private val checkins = need { it.checkins.size }
    private val longest = need { it.game.longestStreak }
    private val level = need { Rewards.level(it.game.total).level }
    private val water = need { it.game.water.size }
    private val volume = need { d -> d.workouts.fold(0.0) { n, w -> n + Metrics.volume(w) }.toInt() }

    private val all = listOf(
        Achievement("primeiro_checkin", "Primeiro Passo", "Complete seu primeiro check-in.", 1, checkins),
        Achievement("checkins_10", "Ganhando Ritmo", "Complete 10 check-ins no total.", 10, checkins),
        Achievement("checkins_30", "A Vontade do Fogo", "Alcance 30 check-ins no total.", 30, checkins),
        Achievement("checkins_50", "50 Treinos", "Complete 50 check-ins no total.", 50, checkins),
        Achievement("checkins_100", "Centurião", "Complete 100 check-ins no total.", 100, checkins),
        Achievement("streak_7", "Uma Semana de Foco", "7 treinos seguidos sem falhar (descanso não conta).", 7, longest),
        Achievement("streak_14", "Chama Acesa", "14 treinos seguidos sem falhar (descanso não conta).", 14, longest),
        Achievement("streak_30", "Inabalável", "30 treinos seguidos sem falhar (descanso não conta).", 30, longest),
        Achievement("streak_100", "One For All: 100%", "100 treinos seguidos sem falhar (descanso não conta).", 100, longest),
        Achievement("xp_8000", "É de mais de 8000!", "Acumule 8.000 XP.", 8000, need { d -> d.game.total }),
        Achievement("level_10", "Posso Fazer Isso o Dia Todo", "Alcance o nível 10.", 10, level),
        Achievement("level_25", "Vá Além... Plus Ultra!", "Alcance o nível 25.", 25, level),
        Achievement("level_50", "Bankai!", "Alcance o nível 50.", 50, level),
        Achievement("level_90", "Kurohitsugi", "Alcance o nível 90.", 90, level),
        Achievement("level_100", "Uma Repetição Para Todos Governar", "Alcance o nível máximo: 100.", 100, level),
        Achievement("water_hidratado", "Hidratado(a)", "Bata a meta de água pela primeira vez.", 1, water),
        Achievement("water_30", "Hábito Líquido", "Bata a meta de água em 30 dias (não precisam ser seguidos).", 30, water),
        Achievement("perfis_2", "Com Grandes Poderes...", "Ative um segundo plano de treino.", 2, need { d -> d.game.activatedPlans.size }),
        Achievement("peso_5x", "Compromisso de Peso", "Registre seu peso 5 vezes.", 5, need { d -> d.weighIns.size }),
        Achievement("refeicao_livre", "Refeição Conquistada", "Desbloqueie sua primeira refeição livre.", 1, need { d -> d.game.freeMeals.size }),
        Achievement("aniversario", "Mais um Ano de Treino", "Faça aniversário usando o app.", 1, need { d -> d.game.birthdays.size }),
        Achievement("star_wars_day", "Que a Força Esteja Com Você", "Faça check-in no dia 4 de maio.", 1, need { d -> flag(d.checkins.keys.any { it.drop(5) == "05-04" }) }),
        Achievement("night_checkin", "Eu Sou a Noite", "Faça check-in entre 21h e 7h.", 1, need { d -> flag(d.game.nights.isNotEmpty()) }),
        Achievement("rock_lee_weights", "Os Pesos de Rock Lee", "Aumente a carga de um exercício em 10 kg ou mais de uma vez.", 1, need { d -> flag(d.game.bigJump) }),
        Achievement("volume_10k", "Kaioken", "Acumule 10.000 kg de volume levantado.", 10_000, volume),
        Achievement("volume_30k", "Kaioken x3", "Acumule 30.000 kg de volume levantado.", 30_000, volume),
        Achievement("volume_100k", "Kaioken x10", "Acumule 100.000 kg de volume levantado.", 100_000, volume),
        Achievement("volume_1m", "Super Saiyajin", "Acumule 1.000.000 kg de volume levantado.", 1_000_000, volume),
        Achievement("desafio_1", "Desafio Aceito", "Cumpra um desafio do mês.", 1, need { d -> d.game.challenges.size }),
        Achievement("desafio_mes", "Mês Perfeito", "Cumpra os três desafios de um mês.", 1, need { d -> Challenges.perfectMonths(d.game.challenges) }),
        Achievement("rpg_primeira_classe", "Escolha do Caminho", "Modo RPG: escolha sua primeira classe.", 1, need { d -> flag(d.rpg.path.isNotEmpty()) }, rpg = true),
        Achievement("rpg_missao", "Missão Cumprida", "Modo RPG: cumpra a missão de troca de classe.", 1, Need { d, today -> flag(Rpg.view(d, today).stages.any { it.mission?.done == true }) }, rpg = true),
        Achievement("rpg_classe_50", "No Topo da Classe", "Modo RPG: chegue ao nível 50 numa classe.", 1, Need { d, today -> flag(Rpg.view(d, today).stages.any { it.cls.tier > 0 && it.level.capped }) }, rpg = true),
        Achievement("rpg_especializacao", "Especialista", "Modo RPG: escolha sua segunda classe.", 1, need { d -> flag(d.rpg.path.size >= 2) }, rpg = true),
    )

    /** As do modo RPG só aparecem com ele ligado, ou se já foram ganhas. */
    fun list(data: RewardData, today: String): List<AchievementView> = all.filter { !it.rpg || data.rpg.enabled || it.id in data.game.achievements }
        .map { AchievementView(it.id, it.name, it.about, it.target, minOf(it.target, it.need.of(data, today)), data.game.achievements[it.id]) }

    /** Dá os desafios cumpridos e desbloqueia o que foi atingido. Chamado depois de cada ação. */
    fun unlock(input: RewardData, today: String): Outcome {
        val (data, done) = Challenges.award(input, today)
        val events: MutableList<RewardEvent> = done.map(RewardEvent::ChallengeDone).toMutableList()
        val level = Rewards.level(data.game.total).level
        if (done.isNotEmpty() && level > Rewards.level(input.game.total).level) events += RewardEvent.LevelUp(level)
        val reached = all.filter { it.id !in data.game.achievements && (!it.rpg || data.rpg.enabled) && it.need.of(data, today) >= it.target }
        if (reached.isEmpty()) return Outcome(data, events)
        return Outcome(data.copy(game = data.game.copy(achievements = data.game.achievements + reached.associate { it.id to today })), events + reached.map { RewardEvent.Achieved(it.name) })
    }
}
