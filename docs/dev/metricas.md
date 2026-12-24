# Métricas, saúde e velocidade (KT08)

Revisado em 23/12/2026. Tudo aqui é estimativa ou contagem para acompanhar o treino, para adultos. Textos e limites de saúde ainda precisam de revisão profissional.

| Conta | Fórmula e unidade | Hipóteses e limites | Arredondamento | Código |
|---|---|---|---|---|
| 1RM | Epley, `carga × (1 + reps / 30)`, kg; 1 repetição vale a carga feita | De 2 a 12 repetições, sem cardio, tempo, assistido, drop-set nem rest-pause. A diferença entre fórmulas é discordância, não margem de erro | 0,1 kg | `strength.ts` |
| Recordes | 1RM, carga e volume por sessão; carga, reps na mesma carga e 1RM por série | Só contra sessões anteriores do mesmo tipo. Ordem única em `cameBefore`: data e, no mesmo dia, hora de início; sem a hora dos dois, não se comparam | — | `strength.ts`, `set-records.ts` |
| Volume | carga anotada × reps, kg; por lado conta dois lados | Séries de trabalho, com técnicas. Aquecimento e peso do corpo só se ligados no Perfil. Com dois halteres vale o peso anotado. Antes da primeira pesagem usa a primeira, e a tela avisa (`volumeBasis`) | kg inteiro na tela | `workouts.ts` |
| Séries da semana | contagem por grupo principal | Desde o dia em que a semana da pessoa começa; auxiliares não contam | — | `weekly-sets.ts` |
| Recuperação | decaimento linear, 36 a 72 h por grupo | Heurística própria, com auxiliares em fração. Aparece como previsão | 1% | `recovery.ts` |
| Calorias do cardio | `MET × kg × h` | MET do [2024 Adult Compendium](https://pacompendium.com/), conferido em 23/12/2026. Velocidade só na esteira, caminhada e corrida, no plano. Nos aparelhos, os km do painel não entram. Sem intensidade informada, vale o esforço moderado ou geral | 1 kcal | `calories.ts` |
| Calorias da força | MET de 4,2 a 6,0 por carga relativa e densidade | Heurística própria. Duração medida sem pausas; estimada se faltar ou for implausível. Descanso zero é respeitado | 1 kcal | `calories.ts`, `workouts.ts` |
| Metabolismo | Mifflin-St Jeor, Harris-Benedict (1984) ou Katch-McArdle, kcal/dia | Sem o sexo, média das duas constantes, e o Perfil pede o dado. O gasto diário já inclui a atividade: não somar o treino | 1 kcal | `health.ts` |
| IMC | kg/m² | Classificado a partir dos 20 anos, com aviso de que a referência muda dos 60 em diante | 0,1 | `health.ts` |
| Nível de força | 1RM ÷ peso do corpo | Só com o sexo informado: não supõe a referência masculina | 0,01 | `strength-levels.ts` |
| Água | 35 ml/kg mais 350 ou 700 ml pela atividade | Ponto de partida. A meta da pessoa (`profile.waterGoalMl`, 500 a 8.000 ml) vale antes | 50 ml | `health.ts` |
| Ritmo do peso | reta em 21 dias, % do peso por semana | Pelo menos 3 pesagens em 7 dias. Os limites do texto (1% e 0,5%) estão dentro do ritmo | 0,01 | `weight-pace.ts` |

O app não lê nem grava calorias do relógio, então não há soma dupla.

## Velocidade

`recordIndex` acha os recordes do histórico inteiro numa passada, em ordem de data, com a melhor marca acumulada. Nada fica guardado entre chamadas: corrigir um treino antigo nunca deixa resultado velho. Um teste compara a passada única com a conta treino a treino em 25 históricos sorteados.

Retrospectiva de 2026 com o conjunto da auditoria, mediana de 3 em Node nesta máquina:

| Treinos | Antes | Depois |
|---|---|---|
| 100 | 39 ms | 3 ms |
| 300 | 310 ms | 6 ms |
| 1.000 | 1.120 ms | 11 ms |

Falta o tempo num celular. O relatório do app (Perfil › Sobre › Gerar relatório) mede p50 e p95 no aparelho com os dados da pessoa. A memória não é medida.

## Relatório do app

`domain/test-report.ts` monta um texto com a versão, a conferência dos dados, os últimos treinos com a sugestão daquele dia ao lado do que foi feito, os próximos treinos, o diário (`platform/event-log.ts`, 60 registros) e os erros. A pessoa vê tudo antes de salvar, e nada é enviado. Nunca entram nome, peso, saúde, Protocolo, atividades, notas nem fotos. A sugestão é refeita com o plano e os ajustes de agora: se eles mudaram depois do treino, pode diferir da que apareceu.
