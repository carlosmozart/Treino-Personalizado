# Continuidade para Claude após a revisão de 8d201d8

O objetivo imediato é comprovar que uma atualização preserva o histórico, as fotos e o treino aberto. Consulte [dados](dados.md), [motor](motor.md) e [Android](android.md). Esta revisão cobre seis falhas reproduzidas. A validação física continua pendente.

## O que preservar

| Frente | Falha reproduzida e comportamento exigido | Teste |
|---|---|---|
| KT11 e KT13 | O Android grava a conclusão ou a restauração e a ponte perde a resposta e a primeira consulta. Se a consulta seguinte confirmar a operação, bloquear gravações antigas até reler a base. Registrar água jamais pode excluir o treino. | [room-repository.test.ts](../../../app/src/storage/room-repository.test.ts) |
| KT03, KT07 e KT15.4 | Quatorze descansos ocupavam todos os lugares. O plano compartilhado é recusado, o backup recompõe os dias com exercícios e os dois motores limitam a busca a uma volta. | [migration-regression.test.ts](../../../app/src/domain/migration-regression.test.ts) |
| KT05 e KT07 | No Gravitron e nas paralelas assistidas, quilos significam ajuda. O 5/3/1 convencional fica indisponível. Ignorar TM antiga ao abrir, retirar o método ao compartilhar e ignorá-lo na importação. | [MigrationRegressionTest.kt](../../../android/core/domain/src/test/kotlin/com/treinopersonalizado/core/training/MigrationRegressionTest.kt) e teste TypeScript acima |
| KT06 | Após 73 dias sem repetições, uma isometria de mesmo nome há três dias não permite passar de 40 para 45 kg automaticamente. Dia leve por repetições continua contando como prática. | Mesmos testes de domínio |
| KT01 | Se 10 repetições virarem 7 durante a conclusão, consultar o banco imediatamente após `saved`. Deve haver 7, um único treino e nenhum rascunho. Um `flush` extra antes da leitura mascara a falha. | [app-store.test.ts](../../../app/src/store/app-store.test.ts) |
| KT01 | Conferir o ID esperado no IndexedDB dentro da mesma transação de edição ou descarte. Se outra janela gravou outro treino, preservar o rascunho dela mesmo quando há edição local pendente. | Mesmo teste da store |

## Próximas ações em ordem

1. Atualize a referência com `git fetch origin` após consultar `git status -sb`. Com árvore limpa, use `git pull --ff-only` e confirme a relação com a branch remota. Preserve qualquer trabalho local.
2. Repita KT12 no APK de teste com dados sintéticos, fotos e treino parcialmente marcado. Registre SHA, aparelho, Android, duração, contagem de treinos, séries, fotos e divergências antes e depois de encerrar o processo e reabrir. Confira também imagens completas, miniaturas e conteúdo do rascunho.
3. No piloto KT13, simule interrupção antes e depois da promoção. Confirme qual base o Android reconhece ao reabrir. Se a base é desconhecida ou o Room falha, preserve os dados e siga a recuperação documentada. Voltar silenciosamente ao IndexedDB pode reintroduzir dados antigos.
4. Em ambiente de teste, perca a resposta depois do commit de `workout.finish` e de `data.replace`. Faça a primeira consulta por ID falhar. Tente registrar água, reabra, verifique o histórico, o XP e a cópia anterior à restauração. A ação bloqueada fica pendente em memória. Confira o saldo antes de repeti-la. Uma melhoria futura é reconciliar essas edições na tela com confirmação explícita. Evite reaplicar um documento inteiro desatualizado.
5. Compare as decisões do KT15 com o motor atual. Investigue diferenças por exercício, modalidade, posição, data local e equipamento. Continue a parte pendente dos planos e do editor. Consulte as dependências no [plano](README.md) antes de ativar regras ou avançar para Compose.
6. Registre o que foi validado e as pendências no plano. Inclua testes de fonte ampliada, TalkBack, relógio, alarmes, backup automático, atualização sobre versão anterior e salto de versões nas respectivas etapas. Use o ensaio de release sem publicação.

## Erros a evitar na próxima implementação

- **Confundir equivalência com correção.** Os dois motores podem reproduzir a mesma inversão de carga. Escreva primeiro uma expectativa independente e verifique o sentido da ajuda, os segundos, as séries de trabalho e a presença de falha ou RPE alto.
- **Atualizar snapshots em massa para obter verde.** Nesta revisão mudaram somente as saídas de 3 aberturas e 10 sessões com assistidos. Compare entradas e saídas uma a uma. Execute novamente sem atualização e rode o consumidor Kotlin.
- **Tratar resposta perdida como operação desfeita.** Consulte o ID da tentativa. Preserve a revisão e o rascunho. Teste também a segunda gravação e a reabertura. Nunca remova a proteção por revisão para fazer um teste passar.
- **Validar só o caminho do editor.** Cubra também plano recebido, backup, sessão antiga, repetição e comparação nativa. Ao portar regras, confira se limites e filtros são aplicados na mesma ordem.
- **Marcar como concluído sem a evidência correspondente.** O simulador em memória e a compilação debug não demonstram recuperação em aparelho. Mantenha dados pessoais, backups, fotos e chaves fora do Git.

## Verificação antes do push

Na raiz com o Node indicado em `.nvmrc`, execute `npm test`, `npm --prefix app run lint`, `npm --prefix app run verify` e `npm --prefix app run test:e2e` com Chromium. Com JDK 21 e o Android sincronizado conforme o [workflow](../../../.github/workflows/ci.yml), execute em `android/` o comando abaixo (no Windows use `gradlew.bat`).

```sh
./gradlew :core:domain:test :core:data:testDebugUnitTest :app:testDebugUnitTest :app:assembleDebug
```

Revise `git diff --check` e os arquivos preparados. Depois do push confira o SHA da execução no GitHub Actions. Separe no relatório testes locais, CI e provas físicas.
