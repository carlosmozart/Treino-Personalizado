# Migração gradual para Kotlin no Android

Plano de execução · base 3.43.0 (`c857b0e`) · 22/12/2026

**Antes do piloto, leia [Continuidade para Claude e regressões da revisão](continuidade.md).** A revisão de `8d201d8` corrigiu seis cenários em KT01, KT03, KT05–07, KT11 e KT15. Ainda falta repetir a migração com fotos e treino aberto e exercitar a recuperação em aparelho. O Room continua restrito ao piloto e o motor Kotlin continua em comparação.

**Próxima entrega — piloto do KT13 num celular, com a comparação do KT15.** Os dois estão no APK de teste: a troca para o banco novo e o motor em Kotlin respondendo ao lado do atual, sem decidir nada. O APK leva também três telas em Compose: Sobre (KT16), Histórico e Estatísticas (KT17), as duas últimas só para ver. KT14 foi concluído em 24/12/2026. KT01, KT04, KT05, KT06 e KT07 foram concluídos em 22/12/2026, e KT11 em 23/12/2026. KT08 está pronto no código e aberto até medir a velocidade num celular, pelo relatório do app. KT09 está pronto no código e aberto até conferir num celular a fonte ampliada do Android e o TalkBack. KT10 está pronto no código e aberto até testar num celular os avisos, o alarme e o relógio. KT12 passou no primeiro celular em 24/12/2026, sem diferenças; falta repetir com foto e treino aberto. KT02 e KT03 estão prontos no código e abertos por falta de prova externa: ensaiar o workflow de release sem publicar, atualizar por cima da versão oficial num aparelho, e conferir a cópia automática num celular. Os itens abaixo representam trabalho planejado. A auditoria, o plugin Kotlin do Health Connect e a compilação de referência já existem. Em Compose existem a tela Sobre e o Histórico, este só para leitura, no APK de teste.

[Dados e recuperação](dados.md) · [Motor e critérios numéricos](motor.md) · [Android, telas e publicação](android.md) · [Auditoria](../../auditoria-3.43.0/README.md) · [Histórico do projeto](../../../TODO.txt)

## Decisão de arquitetura

O destino é um app Android offline, com Kotlin, Jetpack Compose e Room. Manter o mesmo pacote `com.treinopersonalizado.app` e a continuidade de atualização dos usuários. Não há frente de iOS ou KMP planejada. Continuar entregando APK pelo GitHub com o atualizador atual até a transição para a Play Store. A troca de canal independe da conclusão da migração visual.

Corrigir primeiro os comportamentos que já afetam quem usa a versão 3.x. As correções de dados e fórmulas entram em TypeScript com testes antes de virar referência para o Kotlin. A implementação nativa pode ser habilitada por função, com comparação de resultados e um único responsável pela gravação. Cada entrega deve deixar o app utilizável.

| Momento no Android | Interface | Quem calcula | Quem grava dados do usuário |
|---|---|---|---|
| Hoje e estabilização | React no Capacitor | TypeScript | IndexedDB do WebView |
| Preparação e ensaio do Room | React | TypeScript | IndexedDB. Room recebe apenas importação de ensaio descartável |
| Após a troca da base | React com adaptador | TypeScript sobre uma projeção dos dados | Room, via comandos transacionais |
| Migração das regras | React | Um motor ativo por operação. O segundo, se habilitado, só compara | Room |
| Migração das telas | React ou Compose por rota | Kotlin para cada fluxo convertido | O mesmo repositório Room para ambas as interfaces |
| Destino | Compose | Kotlin | Room e arquivos privados para imagens |

**Web pública.** Manter a PWA em manutenção durante a transição. Preservar o motor TS necessário a ela, com correções críticas e exportação compatível. Não prometer recursos nativos no navegador. Decidir o futuro da publicação em KT20, separadamente do arquivamento da interface 2.x. Nunca tratar o banco da PWA como se fosse o banco Android.

## Fila de implementação

Usar esta lista como fonte do andamento. Cada linha é uma entrega verificável, que pode ser dividida em vários PRs. Os detalhes dos trabalhos estão nos três guias acima. Em caso de ajuste, atualizar primeiro a linha e a nota correspondente. As dependências indicam o mínimo para iniciar. A ordem numérica é a sequência sugerida para uma pessoa trabalhando aos poucos.

### Etapa 1 — proteger a versão em uso

- [x] **KT01 · P0** Tornar a conclusão manual e automática transacional, com recuperação após erro e reinício. [Dados](dados.md#kt01--conclusão-atômica-no-indexeddb)
- [ ] **KT02 · P0** Unificar a origem do APK, do AAB e da CI em `app/dist`. Preservar a atualização pelo GitHub. Antes do próximo pacote distribuído. [Build](android.md#kt02--um-build-da-versão-certa)
- [ ] **KT03 · P0** Validar restauração, proteger cópias automáticas e preparar retorno seguro. Depende de KT01. [Backup](dados.md#kt03--backup-e-restauração)
- [x] **KT04 · P0** Remover cargas pessoais de modelos e arquivos compartilhados. Validar importação de planos. Pode avançar junto de KT03. [Planos](motor.md#kt04--cargas-iniciais-e-compartilhamento)

**Saída.** Uma atualização pelo GitHub sobre uma instalação com dados mantém o histórico, o treino aberto e as opções do usuário. Uma falha de gravação é recuperável. A primeira série não herda a carga de outra pessoa. Publicar correções prontas em lotes pequenos.

### Etapa 2 — corrigir as decisões do treino e a interface atual

- [x] **KT05 · P0** Corrigir assistência, modo leve, último pino, comparação, recordes e deload. Cobrir A1–A5. [Equipamentos](motor.md#kt05--direção-da-carga-e-equipamento)
- [x] **KT06 · P0** Unificar histórico elegível, esforço, técnicas, unidades, retorno e séries reduzidas. Cobrir B1–B6. Depende de KT05. [Progressão](motor.md#kt06--histórico-esforço-e-unidades)
- [x] **KT07 · P1** Ajustar frequência fixa, rotação e ciclo 5/3/1. Cobrir C1 e C3. Depende de KT04 e KT06. [Planejamento](motor.md#kt07--frequência-rotação-e-ciclos)
- [ ] **KT08 · P1** Corrigir métricas, revisar premissas e melhorar desempenho dos cálculos históricos. Depende de KT06. [Métricas](motor.md#kt08--métricas-saúde-e-desempenho)
- [ ] **KT09 · P1** Resolver cortes, áreas de toque e hierarquia das telas React. Pode iniciar após KT02. [Interface](android.md#kt09--usabilidade-ainda-em-react)

**Saída.** Os 15 casos A1–C4 têm testes de regressão. Uma sessão é rastreável da sugestão ao resumo, gráfico e próximo treino. A pessoa consegue registrar e corrigir uma série com a fonte ampliada. Não esperar pelo Compose para corrigir o que já causa erro.

### Etapa 3 — preparar o Android para receber o domínio

- [ ] **KT10** Criar limites de módulos, contratos da ponte e testes dos serviços nativos. Depende de KT02. [Kotlin e plugins](android.md#kt10--estrutura-kotlin-e-serviços-nativos)
- [x] **KT11** Definir modelo Room, identidade estável e repositório compatível com ambas as interfaces. Depende de KT01, KT03, KT06 e KT10. [Modelo](dados.md#kt11--contratos-e-modelo-room)
- [ ] **KT12** Importar uma cópia de ensaio e provar equivalência inclusive de fotos, rascunho e dados antigos. Depende de KT11. [Ensaio](dados.md#kt12--ensaio-de-importação)
- [ ] **KT13** Ativar Room para um grupo pequeno, testar interrupções, recuperação e atualizações que pulam versões. Depende de KT12. [Troca de base](dados.md#kt13--troca-da-base-e-recuperação)

**Saída.** No Android migrado, o React usa Room sem escritor paralelo no IndexedDB. Só migrar a próxima instalação depois de explicar e corrigir qualquer diferença de dados. Manter um caminho de recuperação para quem ainda está na 2.x ou 3.x.

### Etapa 4 — transferir as regras para Kotlin

- [x] **KT14** Executar os mesmos cenários corrigidos em Vitest e Kotlin/JVM, incluindo os cálculos de força, volume, saúde e datas. Depende de KT05–KT08 e KT10. [Paridade](motor.md#kt14--contrato-executável-entre-typescript-e-kotlin)
- [ ] **KT15** Ativar o motor nativo por conjunto de regras, completar sessões, calendário, recompensas e demais funções usadas pelas telas. Depende de KT13 e KT14. [Ativação](motor.md#kt15--ativação-do-motor-nativo)

**Saída.** O resultado usado para preencher uma série é o mesmo que explica, compara e registra o desempenho. Cada regra tem implementação ativa identificável e testes. A UI React pode continuar aberta no Android.

### Etapa 5 — entregar telas completas em Compose

- [ ] **KT16** Validar navegação híbrida em Sobre e configurações. Depende de KT10 e KT13. [Piloto](android.md#kt16--primeira-tela-compose)
- [ ] **KT17** Migrar perfil, medidas, histórico, progresso e recursos opcionais, uma rota por vez. Depende de KT15 e KT16. [Telas](android.md#kt17--perfil-histórico-e-progresso)
- [ ] **KT18** Migrar biblioteca, criação e edição de planos, início e treino em andamento, nessa ordem. Depende de KT17. [Sessão nativa](android.md#kt18--plano-início-e-treino)
- [ ] **KT19** Retirar Capacitor do fluxo normal Android, preservando a leitura dos dados de quem pulou versões. Depende de KT18 e da prova de migração tardia de KT13. [Retirada](android.md#kt19--retirada-do-capacitor)

**Saída.** Instalação nova opera offline sem a aplicação React. A atualização direta a partir de uma base antiga importa os registros ou oferece recuperação antes de criar um perfil vazio. Remover a última dependência de WebView somente quando esse caminho continuar funcionando.

### Etapa 6 — decidir canais e operação comercial

- [ ] **KT20** Revisar a manutenção da PWA, pré-requisitos comerciais e ensaio de distribuição. Iniciar preparação após KT02. Exigir KT01–KT10 para o piloto comercial proposto e validar todas as etapas já ativadas. [Canais](android.md#kt20--produto-web-e-piloto-comercial)
- [ ] **KT21** Quando for decidido entrar na Play Store, retirar o atualizador do canal Play, confirmar assinatura e testar a atualização sobre o APK distribuído. Depende de KT20. [Transição](android.md#kt21--passagem-do-github-para-a-play-store)

**Saída.** O app entregue pela loja usa o canal de atualização da loja. A distribuição atual pelo GitHub permanece até essa transição. A implantação do Room, a troca do motor e a mudança de canal devem ocorrer em entregas distintas para facilitar diagnóstico e recuperação.

## Como implementar em pequenas entregas

1. Conferir a referência remota conforme [AGENTS.md](../../../AGENTS.md). Selecionar o primeiro item pendente com dependências atendidas. Ler o guia e abrir uma mudança com escopo de um comportamento.
2. Antes de alterar regra complexa, registrar entrada, resultado esperado e caso-limite na nota técnica, conforme P9 do projeto. Escrever o teste que falha hoje. Não transformar uma saída defeituosa em referência de equivalência.
3. Implementar, verificar o caminho de falha e executar os [testes aplicáveis](android.md#verificação-por-entrega). Instalações reais usam cópias de teste com dados fictícios. Nunca anexar backups pessoais a logs ou PRs.
4. Registrar evidência abaixo. Marcar a tarefa só depois de validar o critério de saída. Se uma parte aguarda aparelho, deixar a tarefa aberta e registrar o que falta. Atualizar versão e changelog apenas numa entrega efetiva do app.
5. Se a mudança falhar, seguir a recuperação indicada no guia. Um APK anterior pode não entender dados novos. Preferir uma versão corretiva compatível e de código de versão maior.

### Registro de execução

| Data | Item | Versão ou PR | Testes e aparelho | Resultado e próxima ação |
|---|---|---|---|---|
| 22/12/2026 | Referência inicial | 3.43.0 · `c857b0e` | [Evidências da auditoria](../../auditoria-3.43.0/README.md#evidência-e-limites) | Planejamento registrado. Começar KT01, simular falha entre histórico e rascunho. |
| 22/12/2026 | KT01 | Sem versão, base `97402cc` | Vitest 783 e Playwright 147, com falha de escrita, recarga e conclusão por inatividade no Chromium. Sem ensaio em aparelho | Histórico e rascunho numa transação só (`finishSession`). A conclusão só responde `saved` depois do commit; se falhar, o treino continua aberto com "Tentar novamente". Próximo: KT02. |
| 22/12/2026 | KT02, parcial | Sem versão, base `97402cc` | APK de debug e de teste conferidos (621 arquivos iguais ao build); APK antigo e chave de debug recusados; 6 testes da conferência | `scripts/check-apk.mjs` na CI, no APK de teste e no release. `publish` desligado por padrão. Falta o ensaio no GitHub e a atualização em aparelho. Próximo: KT03. |
| 22/12/2026 | KT03, parcial | Sem versão, base `97402cc` | Vitest 819, Playwright 153 (uma falha isolada em `relogio.spec.ts` numa rodada, não reproduzida em 16 repetições nem nas rodadas completas seguintes), JUnit 7, limites TS e Java comparados. Dois backups reais do formato v1 lidos localmente e regravados sem diferença. Sem ensaio em aparelho | Validação completa com o lugar do defeito, prévia, restauração em transação com volta, teto único em bytes, arquivo conferido ao salvar, cópia automática gravada à parte e com estado visível, arquivos fictícios de v1, v2 e v3. Decisão de 22/12/2026: sem senha, a cópia automática fica dentro do app; só a com senha vai para Downloads. Falta o ensaio em aparelho. Próximo: KT04. |
| 22/12/2026 | KT04 | Sem versão, base `97402cc` | Vitest 852, Playwright 156, reprodutor da auditoria: PPL original abre com 0 kg e o plano sem cargas não traz TM nem séries de 65/75/85 kg | Lista explícita de campos em `plan-share.ts` (o tipo obriga a classificar campo novo), campo `wendler` separa o método da TM, modelos sem carga, PDF com as mesmas escolhas. Planos já salvos não mudam. Próximo: KT05. |
| 22/12/2026 | KT05 | Sem versão, base `97402cc` | Vitest 873, Playwright 158, reprodutor da auditoria com A1 a A5 no resultado esperado. Sem ensaio em aparelho | `domain/load.ts` é a única conta de direção: progressão, dia leve, aquecimento, drop-set, back-off, resumo, recordes, RPG e sugestão de deload. Textos saem do peso final. `parseStack` com limite de texto e de voltas. Histórico salvo não muda. Próximo: KT06. |
| 22/12/2026 | KT06 | Sem versão, base `97402cc` | Vitest 901, Playwright 160, reprodutor da auditoria com B1 a B6 no resultado esperado. Sem ensaio em aparelho | `comparableSessions` escolhe a base (sem dia leve, deload, tempo ou só técnica, e por posição do plano quando as faixas divergem). Esforço igual para carga, ajuda e peso do corpo. Volta após 28 dias pergunta antes de mudar a carga; o prazo é provisório e falta revisão profissional. Próximo: KT07. |
| 22/12/2026 | KT07 | Sem versão, base `97402cc` | Vitest 930, Playwright 162, reprodutor da auditoria com 0 de 120 semanas divergentes e C1 no resultado esperado. Sem ensaio em aparelho | `buildSetup` monta a semana com os dias pedidos, igual na prévia e ao salvar. `wendlerPosition` conta por posição do plano. `rotation.startIndex` guarda a correção do próximo treino. Divisões de 4 a 6 dias e a troca do ciclo ainda sem revisão profissional. Próximo: KT08. |
| 23/12/2026 | KT08 | Sem versão, base `97402cc` | Vitest 953, Playwright 164, retrospectiva de 1.000 treinos de 1.120 para 11 ms em Node. A pessoa usou no celular o APK com KT01 a KT07, sem defeito relatado; o KT08 ainda sem aparelho | Ordem única (`cameBefore`), `recordIndex`, calorias por modalidade, meta de água ajustável, textos e limites de saúde, relatório do app. Regras em [metricas.md](../metricas.md). Falta p50/p95 num celular e revisão profissional. Próximo: KT09. |
| 23/12/2026 | KT09 | Sem versão, base `97402cc` | Vitest 958, Playwright 174, com 10 cenários novos em `usabilidade.spec.ts` (320 e 360 px, 100% e 120%, claro, escuro e Natal). Antes, os 6 primeiros falhavam. Sem aparelho | Sessão com menu único de opções, descanso em duas linhas, alvos de 44 px, avisos que esperam o descanso, Início e Perfil reordenados, evolução com última vez, recorde e próxima vez (`exercise-outlook.ts`). Gerador de capturas recuperado. [Antes e depois](kt09-antes-depois.png). Falta fonte ampliada e TalkBack num Android real. Próximo: KT10. |
| 23/12/2026 | KT10 | Sem versão, base `97402cc` | Vitest 978, Playwright 176, JVM 13 em `:core:domain` e 22 em `:app` (7 do descanso com o Android 15 simulado pelo Robolectric). APK de depuração compilado e conferido. Sem aparelho | Módulo `:core:domain`, contrato da ponte versão 1 com exemplo lido pelos dois lados, plugin `NativeCore` consultado antes de abrir os dados. Descanso ligado à sessão, com atraso medido. Backup que falha devolve o arquivo anterior. Relógio em três partes, com origem e desvínculo. Um agendador por categoria de lembrete. Falta aparelho. Próximo: KT11. |
| 23/12/2026 | KT11 | Sem versão, base `97402cc` | Vitest 996, Playwright 177, JVM 53 (14 em `:core:domain`, 14 em `:core:data`, 25 em `:app`). As mesmas 51 chamadas respondidas igual pela página e pelo Room, com o Android 7 e o 15 simulados. Gravar um treino com 1.000 no histórico: 6,8 ms de mediana no computador. Sem aparelho | Módulo `:core:data` com Room 2.8.5, esquema versão 1 no Git, repositório por diferenças e revisão, consultas paginadas. Banco danificado ou de versão mais nova não é apagado. Fora do APK: a base continua o IndexedDB. Próximo: KT12. |
| 23/12/2026 | KT12 | Sem versão, base `97402cc` | Vitest 1.005, Playwright 180, JVM 63. O ensaio interrompido em cada uma das chamadas, antes e depois de o Android agir, sempre continuou e ficou igual. Dados do 2.x, backup 3.x, 1.000 treinos, usuário novo e os dois backups reais (fora do Git): 0 diferenças. Android 7 e 15 simulados. APK de teste conferido. Sem aparelho | `DataCopy` e `DataCopyPlugin` no Android, `rehearsal.ts` na página. Cópia provisória com fotos, comparada campo a campo e apagada. Roda sozinha com o relatório do APK de teste. O Room entra no APK, mas a base continua o IndexedDB. Falta aparelho. Próximo: KT13. |
| 24/12/2026 | KT08, KT09, KT10, KT12 | Sem versão, base `97402cc` | Relatório de um celular (Android 17, 72 treinos). Ensaio do banco: igual, 1,1 s, sem fotos nem treino aberto. Cálculos: retrospectiva 1,9 ms (mediana) e 5,5 ms (95%), os demais até 1 ms. Dez fins de descanso com alarme exato, atraso de 14 a 54 ms. Batimentos vinculados. Nenhum erro. Vitest 1.009, Playwright 180 | Corrigido: "Próxima vez" no Progresso e as sugestões do relatório usavam a data de hoje e ignoravam o treino recém-feito; agora usam a data do próximo treino (`upcomingDays`). Faltam foto e treino aberto no ensaio, fonte ampliada, TalkBack, tela bloqueada e restauração. |
| 24/12/2026 | KT13, KT14, KT15 parcial | Sem versão, base `97402cc` | Vitest 1.246, Playwright 188, JVM 99. No GitHub, cinco testes de texto a 120% falharam com a fonte do Ubuntu, mais larga; corrigido, e uma fonte larga entrou nos testes. Contrato com 204 casos revisados e mais de 2.100 sorteados, mais 4.800 de arquivos, textos, relógio e protocolo, igual nos dois motores; dos 89 erros plantados, dezoito escaparam e ganharam casos, que agora os pegam. Dois backups reais, de 11 e 27 treinos: respostas iguais. APK de teste conferido. Sem aparelho | Troca para o Room só no APK de teste, com recuperação. Motor de progressão, equipamento, métricas, saúde, datas, treino em andamento, calendário, recompensas, montagem e edição de planos em Kotlin puro; e todo o 15.5: arquivos de plano, IA, Strong e Hevy, planilha, backup (também o do app 2.x), treino digitado, relógio e protocolo. Comparação dos dois no relatório, sem efeito no treino. Vinte e dois defeitos do app atual corrigidos. Próximo: piloto no celular; depois ativar 15.1. |
| 24/12/2026 | KT16 parcial | Sem versão, base `8d201d8` | Vitest 1.255, Playwright 190, JVM 124. Tela renderizada no computador em claro, escuro e Natal, e com a fonte a 180%. APK de teste conferido. Sem aparelho | Tela Sobre em Compose, aberta pela página, com troca de tema no banco novo. A página junta o que outra tela gravou em vez de falhar. APK de teste 7 MB maior. Próximo: piloto no celular; decidir como reduzir o pacote antes da próxima versão. |
| 25/12/2026 | KT17.3 parcial | Sem versão, base `8d201d8` | Vitest 1.256, Playwright 191, JVM 132. Um teste do KT13 falhou uma vez no Windows, com arquivo preso, e passou em quatro repetições. Tela renderizada no computador. APK de teste conferido. Sem aparelho | Histórico em Compose, só leitura, com os mesmos textos da página. Próximo: piloto no celular. |
| 25/12/2026 | KT17.3 parcial, calendário | Sem versão, base `a1a32f3` | Vitest 1.256, Playwright 191 (um teste do RPG passou do tempo uma vez e passou em quatro repetições), JVM 136. Dos 8 erros plantados, 2 escaparam e ganharam teste. Tela renderizada no computador. APK de teste conferido. Sem aparelho | Calendário no Histórico em Compose, só leitura. Próximo: piloto no celular. |
| 25/12/2026 | KT17.4 parcial, estatísticas | Sem versão, base `a1a32f3` | Vitest 1.257, Playwright 192, JVM 142. Dos 8 erros plantados, 4 escaparam: 3 ganharam teste e 1 mostrou uma conferência sem efeito, retirada. Tela renderizada no computador em claro, Natal e letra grande. APK de teste conferido. Sem aparelho | Estatísticas em Compose, só leitura, com os mesmos textos da página. Próximo: piloto no celular. |
| 26/12/2026 | Junção da revisão com KT15.4 a KT17 | Sem versão, base `eb84c3a` | Vitest 1.265 em dois fusos, Playwright 192, JVM 144. Três erros plantados, todos pegos. APK de teste conferido. Sem aparelho | O leitor de planos e o backup em Kotlin seguem as regras novas dos assistidos e dos 14 descansos, com 11 casos novos. Dos exemplos de planos, 58 de 302 linhas mudaram, todas só pela retirada do 5/3/1 nos assistidos. O teste das Estatísticas fixa o fuso. |

### Decisões que ainda precisam de evidência

| Assunto | Momento | Padrão proposto até a decisão |
|---|---|---|
| Intervalo de retomada, limite de salto relativo e política de séries parciais | KT06–KT07 | Solicitar confirmação nos casos ambíguos. Registrar critérios revisados por profissional antes de automatizar. |
| Retenção da cópia de migração e orçamento de espaço | KT12 | Não apagar a origem durante o piloto. Definir prazo, remoção explícita e recuperação comprovada antes de ampliar. |
| Latência aceitável e aparelho de referência | KT08 e KT10 | Medir em aparelho de entrada e repetir os mesmos testes. Não usar tempos de desktop como meta Android. |
| Protocolo, modelo de cobrança, publicação web e data da Play | KT20 | Preservar dados e acesso atual. Separar as decisões de produto da refatoração técnica. |
