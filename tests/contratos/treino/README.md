# Contrato do motor de treino

Os mesmos casos, lidos pelo motor em TypeScript (`app/src/domain/contract.test.ts`) e pelo motor em Kotlin (`ContractTest.kt`, em `android/core/domain`). Todos os dados são fictícios e nada daqui entra no APK.

| Arquivo | O que prova |
|---|---|
| `abertura.json` | O que o app sugere ao abrir um exercício: séries, carga, motivo e texto |
| `simulacoes.json` | 8 a 12 semanas seguidas, cada treino feito a partir do que foi sugerido |
| `medidas.json` | Volume, melhor série, 1RM estimado, recordes e seta de tendência |
| `datas.json` | Dia, semana e soma de dias em vários fusos |
| `deload.json` | Quando sugerir a semana leve |
| `saude.json` | Metabolismo, IMC, água, calorias do treino, ritmo do peso e faixa do 1RM |
| `consultas.json` | Recuperação, séries da semana, resumos, recordes, níveis, equilíbrio, meta e retrospectiva |
| `sessao.json` | O treino em andamento: descanso, supersets, aquecimento, trocas, reabrir, repetir e o que vai para o histórico |
| `recompensas.json` | Rotação, remarcação, presença, sequência, XP, água, desafios, conquistas e modo RPG |
| `planos.json` | Montar e editar planos: do zero, de um treino, juntar, trocar exercício, rotação e o que saiu diferente do plano |
| `indice.json` | Todos os ids. Os dois lados falham se algum caso não for lido |
| `gerados/` | Casos sorteados, com a resposta do TypeScript |

**`gerados/` prova igualdade, não acerto.** O resultado sai do próprio TypeScript. Só os arquivos revisados à mão dizem o que é certo.

## Como escrever uma série

`3*12x40 rpe10` são três séries de 12 repetições com 40 kg e RPE 10. Sem o `3*`, é uma. Marcas aceitas: `aq` (aquecimento), `drop`, `pausa` (rest-pause), `backoff`, `falha`, `plano` (até a falha porque o plano pediu), `auto` (preenchida pelo app) e `rpeN`.

## Como escrever um treino em andamento

Em `do`, cada ação é uma lista: `["marcar", 0, 1]` marca a segunda série do primeiro exercício (as posições começam em 0). As ações estão em `app/src/domain/session-compare.ts`. O caso confere só as partes que estiverem em `expected`: `sessao`, `exercicios`, `marcas` (setas e recordes), `respostas` (descanso e o que vem depois) e `treino` (o que vai para o histórico). Numa série, `ok` é feita, `@13:00:00` a hora, `d30` o descanso só dela e o texto entre aspas, a nota.

## Como escrever um caso de recompensas

`state` é o ponto de partida e `do`, o roteiro: `["presenca", "QUA"]`, `["salvar", "w000", true]` (treino da `history`, completo), `["em", "2026-10-14T15:00:00.000Z"]` (muda a hora). `from` tira os treinos e as presenças daquele dia em diante, para o roteiro refazê-los. As ações e as partes de `expected` estão em `app/src/domain/rewards-compare.ts`; `passos` traz o que cada ação avisou, ou `feito`, ou `nada`.

## Como escrever um caso de planos

`plans` são os planos (o primeiro é o ativo) e `about` traz nome, foco, opcional, nota e segundo treino de cada dia. Em `do`, as ações valem para o plano de `open`, o de `["abrir", "p2"]` ou o último criado: `["trocar", "SEG", "a", "Esteira"]`, `["levar", "w000"]`. Num `mudar`, `null` apaga o campo. Exercício novo recebe `n1`, `n2`… As ações estão em `app/src/domain/plan-compare.ts`; `passos` diz `feito` ou `nada`, e `planos` descreve cada plano.

## Mudar uma regra

1. Mude ou crie o caso com o resultado que você espera, conferido à mão, e ponha o id em `indice.json`.
2. Mude os dois motores até os dois testes passarem.
3. Refaça os sorteados, em `app/`: `npx vitest run domain/contract domain/engine-compare -u`. Olhe a diferença: só pode mudar o que a regra nova explica.

Testes do Kotlin, em `android/`: `./gradlew :core:domain:test :core:data:testDebugUnitTest`.
