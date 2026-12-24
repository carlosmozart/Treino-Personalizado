# Dados, backup e migração para Room

[Voltar à fila KT01–KT21](README.md) · [Motor](motor.md) · [Android](android.md)

Princípio da transição — em cada instalação, apenas uma base aceita gravações do usuário. O código da interface não escolhe o banco em função de uma exceção. Uma falha de leitura de uma base existente precisa oferecer recuperação antes de inicializar dados vazios.

## KT01 — conclusão atômica no IndexedDB

**Defeito reproduzido na 3.43.0.** A [store](../../../app/src/store/app-store.ts) chama a ação de domínio, agenda os dados e agenda a remoção da sessão em filas independentes. [persistência adiada](../../../app/src/storage/persister.ts) captura o erro. O resultado `saved` chega antes da confirmação do banco. O [diagnóstico](../../auditoria-3.43.0/reproduzir.mjs) rejeita a escrita de dados e aceita a remoção do rascunho. A falha é possível mesmo com alerta na interface.

### Primeira mudança implementável

| Lote | Arquivos em `app/src/` | Trabalho e teste de aceitação |
|---|---|---|
| 1.1 · teste de regressão | `store/app-store.test.ts`, `storage/persister.test.ts`, teste novo de `storage/app-db.ts` | Partir de uma sessão com uma série marcada e rascunho já persistido. Atrasar a gravação e depois abortar. Hoje a conclusão pode responder sucesso. O teste novo deve exigir sessão recuperável e nenhum sucesso antecipado. Usar repositório falso e também transação real em `fake-indexeddb`. |
| 1.2 · operação de banco | `storage/repository.ts`, `storage/app-db.ts`, `storage/idb.ts` | Adicionar uma operação de conclusão. Na mesma transação `readwrite` da store `data` em `treino-app`, validar o ID/revisão esperados, gravar `app` e excluir `session`. Preparar o resultado antes da transação. Resolver só em `oncomplete` e rejeitar se abortar. Não chamar dois auxiliares que abrem transações próprias. |
| 1.3 · ordem das escritas | `storage/persister.ts`, `store/app-store.ts`, `store/index.ts` | Bloquear conclusão concorrente pelo mesmo ID. Garantir que o último rascunho foi salvo, drenar as filas, invalidar escritas antigas e executar a conclusão em série com as demais mutações. Se falhar a drenagem, preservar a versão em memória e permitir nova tentativa. Propagar falha de `flush` a quem depende dela e tratar rejeições no envio ao segundo plano. |
| 1.4 · estado e efeitos | `domain/actions.ts`, `store/app-store.ts`, `features/workout/ActiveWorkout.tsx`, `features/workout/WorkoutExtras.tsx` | Manter o cálculo puro e montar o resultado provisório sem publicá-lo. Tornar assíncrona a conclusão nos fluxos manual e automático. Mostrar “Salvando…” e impedir toque duplo. Após confirmação, publicar dados e encerrar sessão juntos. Em erro, preservar edição, exibir “Tentar novamente” e impedir resumo de sucesso. |
| 1.5 · integração | `ui/ErrorNotice.tsx`, `features/profile/SettingsSection.tsx`, `main.tsx`, `features/watch/watch-store.ts` e `app/e2e/` | Não sinalizar treino salvo, regerar XP, agendar backup nem enviar ao relógio antes do commit. Tratar exportação durante erro, mantendo opção de resgate explicitamente identificada. Testar recarga, reabertura e conclusão por inatividade. |

**Contrato proposto.** `finishWorkout` retorna uma promessa com resultado discriminado entre salvo, vazio, sessão ausente, conflitante e falha recuperável. Usar ID da sessão mais revisão para identificar uma tentativa. Se a resposta se perder após o commit, reler por ID antes de repetir. Distinguir retrabalho de treino reaberto da repetição do mesmo comando. O XP pertence ao registro existente, mesmo que a pessoa toque duas vezes. Enfileirar alterações de outras fontes durante a conclusão para não sobrescrever uma pesagem ou leitura do relógio.

| Falha injetada | Depois de fechar e reabrir |
|---|---|
| Antes de gravar o rascunho mais recente | Manter o último ponto confirmado e avisar do que ficou pendente enquanto o processo estiver vivo. Não afirmar que uma edição ainda em memória foi salva. |
| Após começar a escrever `app` e antes da exclusão, ou antes do commit | Nenhum histórico parcial. Rascunho confirmado permanece. |
| Após commit e antes da atualização da tela | Um único treino, rascunho encerrado e nenhum XP duplicado. |
| Toque duplo, conclusão automática concorrente ou escrita antiga atrasada | Um resultado por revisão. O rascunho antigo não reaparece e outra sessão não é apagada. |
| Edição posterior, reabrir treino, desfazer exclusão | Manter ID quando aplicável, ordem no histórico e política de check-in atual. |

**Feito em 22/12/2026.** `finishSession` em [app-db.ts](../../../app/src/storage/app-db.ts) grava `app` e apaga `session` na mesma transação. `Persister.exclusive` segura as duas filas durante a conclusão, e o que muda nesse intervalo é refeito por cima do treino salvo. O resultado é `saved`, `empty`, `no-session`, `busy`, `conflict` ou `failed`. A tentativa é identificada só pelo ID da sessão: duas janelas com o mesmo treino aberto não são distinguidas por revisão.

**Limite da entrega.** Não misturar KT01 com Room ou com alteração de prescrição. Se o caminho novo falhar, manter a sessão disponível e corrigir a operação. Não reativar a exclusão independente como alternativa.

## KT03 — backup e restauração

**Entrada.** KT01 permite saber se o estado está confirmado. Revisar [backup.ts](../../../app/src/domain/backup.ts), [auto-backup.ts](../../../app/src/platform/auto-backup.ts), [SettingsSection.tsx](../../../app/src/features/profile/SettingsSection.tsx) e [BackupFilePlugin.java](../../../android/app/src/main/java/com/treinopersonalizado/app/BackupFilePlugin.java).

1. **KT03.1 · leitura.** Validar estrutura completa, sete dias, `exercises`, limites, modos, datas locais reais, valores finitos, referências e IDs. Recusar um dia `QUA: {}` antes de aplicar alterações. Distinguir plano removido de referência inválida no histórico. Aceitar opcionais ausentes de versões antigas. Não truncar silenciosamente formato futuro.
2. **KT03.2 · restauração.** Separar ler, converter, validar, mostrar prévia e confirmar. Exibir contagens, conflitos e diferença entre juntar e substituir. Preservar marcações de exclusão. Testar com treino aberto e pedir decisão explícita antes de substituí-lo. Gravar ponto local anterior e efetivar a restauração em transação. Um erro deixa o estado original utilizável.
3. **KT03.3 · limites.** Adotar uma regra comum em bytes UTF-8 para exportação e leitura, incluindo envelope protegido e conteúdo decodificado. O leitor atual limita 15 Mi de caracteres e o plugin 16 Mi. Testar fronteiras, acentos, arquivo danificado, senha errada e cancelamento. Verificar que o próprio app consegue ler a saída antes de declará-la válida.
4. **KT03.4 · cópias.** Separar recuperação automática em área privada e exportação portátil escolhida pela pessoa. Explicar que a privada pode ser perdida na desinstalação. Propor exportação protegida por senha como padrão para dados sensíveis. Não continuar escrevendo JSON de saúde em Downloads sem decisão explícita. Informar sobre arquivos antigos e oferecer orientação para revisão, sem apagar por conta própria.
5. **KT03.5 · confiabilidade.** Verificar capacidade nativa e espaço antes de oferecer o recurso. O método de Downloads atual recusa Android abaixo de 10. Rechecar a preferência ao vencer o atraso de 3 s, cancelar trabalho pendente ao desligar, criar nova cópia e validar antes de remover a anterior. Testar retenção, falha e rotação. Exibir último sucesso automático separado do manual, destino, escopo e erro. Religar lembrete manual quando a proteção efetiva falhar.
6. **KT03.6 · compatibilidade.** Manter arquivos fictícios versionados para v1 legado, v2 com senha, v3 atual e v3 protegido pelo envelope v2. `AppData.schemaVersion = 1`, `backupVersion = 3`, versão do envelope, arquivo de plano v1 e versão Room são contratos independentes. Verificar o mesmo arquivo nos leitores TS e Kotlin quando o nativo existir. Incluir senha com acentos, campos opcionais, sobrescrita e junção.

**Aceite.** Exportar em A, restaurar em B e comparar registros e marcas de exclusão. Validar falha sem perda em A. O backup comum não contém a galeria nem substitui o rascunho em andamento. Explicitar a cobertura e provar o mecanismo separado de transporte das fotos.

**Estado em 22/12/2026.** Pronto no código, aberto pelo ensaio em aparelho.

- Leitura: [backup-validate.ts](../../../app/src/domain/backup-validate.ts) confere todas as partes e devolve onde está o primeiro defeito. Treino de plano apagado é aceito; plano ativo inexistente passa para um que existe; IDs de treino repetidos são separados; formato mais novo pede para atualizar o app.
- Restauração: [RestoreBackup.tsx](../../../app/src/features/profile/RestoreBackup.tsx) mostra a prévia calculada por [backup-restore.ts](../../../app/src/domain/backup-restore.ts). `replaceAppData` grava os dados novos e os de antes (`before-restore`) na mesma transação. O treino em andamento nunca é substituído: a pessoa é avisada e confirma.
- Limites: 15 MiB de conteúdo e 20 MiB + 4 KiB de arquivo, em bytes UTF-8, iguais no leitor e no plugin (`tests/backup-limits.test.mjs`). O app reabre o arquivo antes de dar o backup por bom; se não conseguir, salva e avisa.
- Cópia automática: relê a preferência ao vencer o atraso e antes de gravar, confere espaço, grava ao lado, compara byte a byte e só então troca a do dia. O último sucesso e a falha ficam em `tp-copia-auto`, neste aparelho, e a falha religa o lembrete de backup.
- Lugar da cópia (decisão do Carlos, 22/12/2026): sem senha, em `noBackupFilesDir/copias-automaticas`, por [PrivateCopies.java](../../../android/app/src/main/java/com/treinopersonalizado/app/PrivateCopies.java), em qualquer Android; com senha, em Downloads (Android 10 ou mais novo). As do app são listadas e restauradas no Perfil e na tela de dados que não abrem. Como somem na desinstalação, não dispensam o lembrete de backup. Um aviso único explica a mudança e fala das cópias antigas em Downloads, que o app não apaga.
- Compatibilidade: arquivos em [fixtures](../../../app/src/domain/fixtures) e `backup-compat.test.ts`. Não regravar: servem também ao leitor Kotlin.

**Pendência.** Ensaiar num aparelho a cópia dentro do app e, no Android 10 ou mais novo, a troca da cópia do dia em Downloads, a limpeza das antigas e a falta de espaço; o código do MediaStore só foi compilado, e os testes locais cobrem tamanho, comparação e nome.

## KT11 — contratos e modelo Room

### Inventário de origem e destino proposto

| Origem atual | Destino lógico | Invariantes |
|---|---|---|
| [AppData](../../../app/src/domain/model.ts#L547) · `profile`, `measurements`, `water` | Perfil, pesagem, medida, hidratação | Datas locais, unidades, metas, ordem, campos ausentes e zero distintos. |
| `plans`, `activePlanId`, `moves`, `extraDays` | Plano, dia, posição de exercício, alternativas, rotação, remarcação e treino extra | IDs, ordem, descanso zero, opcionais, pilha, técnica, TM, segundo treino e séries prescritas. |
| `workouts` | Treino, exercício executado, série executada, cardio, decisão de progressão | Manter ID e origem, data, instantes, duração, modo, lados, esforço, técnica, campos agregados, indicação leve, deload, substituições e vínculo histórico mesmo sem plano. |
| `checkins`, `dayNotes`, `activities` | Presença, nota, atividade | Uma presença pode existir sem treino. Vários treinos podem existir no mesmo dia. Não inferir um do outro. |
| `gamification`, `rpg` | Eventos de XP, conquistas e preferências do personagem | Comparar XP armazenado e derivado. Sem prêmio por importar. |
| `protocols`, `doses`, `healthLog` | Protocolo, item, registro de dose, diário e exames | Preservar unidades, horários, vínculos e registros mesmo com o módulo desligado. Não ativar avisos como efeito da importação. |
| `settings`, `meta`, `sync.changed/deleted` e `cloud-state` | Configuração, metadados locais e estado de sincronização | Preservar carimbos e exclusões. A nuvem continua desligada. Não copiar consentimentos de outro aparelho como se fossem permissões Android. |
| [treino-app/data](../../../app/src/storage/app-db.ts) · `session` e `legacy-snapshot` | Rascunho versionado e cópia protegida de recuperação | [ActiveSession](../../../app/src/domain/session-types.ts) inclui pausas, séries pendentes, prévia, junções e alterações. Não concluir automaticamente durante cópia. |
| [tp-fotos](../../../app/src/storage/photos.ts) · `meta` e `full` | Metadados Room e arquivos privados | Conferir miniatura, original, pose, data, tamanho e integridade por ID. Sem fotos no JSON comum. |
| `localStorage` e preferências Android | Preferências visuais locais e registro de integração | Inventariar tema, layout e dicas. Preservar `treino-hc-gravados` para evitar escrita duplicada. Conciliar `rest-timer` nativo por `seq`. Não exportar logs pessoais. |
| [2.x](../../../app/src/storage/legacy-source.ts) · `treino-session-log/state` e chaves antigas | Conversão legada isolada → mesmo importador | Priorizar base 3.x válida. Nunca somar indiscriminadamente as duas origens. Distinguir “ausente” de “não consegui ler”. |

### Divisão de trabalho

- **KT11.1 · contrato.** Separar comandos, consultas e dados de transferência de entidades Room. Definir revisões, versão do contrato, IDs de operações, paginação, erros tratáveis e limites de lote. Um comando duplicado precisa poder devolver o resultado anterior. Nunca expor SQL à camada JS.
- **KT11.2 · modelo.** Usar IDs estáveis por movimento, variação, equipamento e posição do plano. Manter nome e unidade originais. Para entradas sem ID, gerar identificação determinística pelo pai e posição na importação, inclusive em exercícios duplicados. Conservar a chave normalizada como índice auxiliar. Não unir movimentos ambíguos automaticamente.
- **KT11.3 · esquema.** Distinguir segundos de repetições e assistência de carga. Guardar números de carga em unidade inteira acordada após medir a precisão dos dados legados. Não arredondar silenciosamente. Criar índices para data local/início/ID, exercício e posição, e consultas de séries por treino. Impedir exclusão em cascata do histórico quando o plano é excluído. Manter nomes de campos e identificadores de exportação estáveis.
- **KT11.4 · repositório.** Implementar leitura, escrita por revisão, conclusão transacional, correções, exclusões, desfazer e exportação coerente. No início, permitir projeção compatível com `AppData` em memória. Converter os chamadores de `run(action)` em comandos ou diferenças versionadas aplicadas atomicamente. Não enviar funções JS pela ponte nem transferir todo o histórico a cada toque. Remover a projeção integral quando os últimos consumidores migrarem.
- **KT11.5 · evolução.** Versionar o esquema Room no Git, testar criação limpa e atualização para cada versão suportada. Usar testes instrumentados de migração e conferir conteúdo, além da estrutura. Evitar recriação destrutiva em produção. As [migrações de esquema Room](https://developer.android.com/training/data-storage/room/migrating-db-versions) são uma etapa diferente da importação inicial do IndexedDB.

**Aceite.** Em bases fictícias, executar a mesma sequência pelos dois adaptadores e comparar exportação normalizada, retomada, histórico, XP, desfechos de falha e consultas. Room ainda não recebe gravações do usuário.

### Como ficou (23/12/2026)

Código em [`:core:data`](../../../android/core/data) e, na página, [records.ts](../../../app/src/storage/records.ts) e [room-repository.ts](../../../app/src/storage/room-repository.ts). O contrato é [DataContract.kt](../../../android/core/domain/src/main/kotlin/com/treinopersonalizado/core/records/DataContract.kt). Nada disso roda no app ainda: o módulo fica fora do APK, e a ponte do Capacitor entra no KT12.

- **Registros.** A página separa `AppData` em registros (categoria e id) e manda só a diferença desde a última revisão confirmada. Pedido grande vai em partes de até 200 mudanças ou 512 mil caracteres, aplicadas numa transação só.
- **Tabelas.** Plano e treino têm tabelas próprias, até a série. Os outros registros (perfil, ajustes, pesagens, água, XP, protocolo, carimbos) ficam em `record`, com categoria, id, data e JSON. Uma categoria ganha tabela própria quando uma tela ou regra em Kotlin precisar consultá-la, por migração.
- **Nada some.** Campo desconhecido, `null` explícito ou tipo inesperado fica em `extra` e volta igual. Vazio, ausente e zero continuam diferentes.
- **Carga.** Gramas inteiras. Nos dois backups reais, nenhuma das 872 cargas passou de duas casas. Quando a conversão mudaria o número (importado em libras), o valor exato também fica guardado, e é ele que sai.
- **Identidade.** O movimento é o nome normalizado, que já traz variação e equipamento ("(Máquina)"). Nomes diferentes nunca são unidos. O exercício do plano tem id por plano, dia e posição, além do `id` original, que pode se repetir.
- **Histórico.** `workout.planId` é só referência: apagar o plano não apaga treino.
- **Pedidos.** Repetir um pedido devolve o resultado que ele teve. Revisão antiga volta como `CONFLICT` e nunca grava por cima. `DRAFT_CONFLICT` é o rascunho de outro treino.
- **Arquivo.** O Android apaga sozinho um banco corrompido e abre outro vazio. `KeepCorruptFile` impede isso. Também não há recriação destrutiva.
- **Fica no navegador.** A chave do backup automático com senha é uma `CryptoKey` e não vai para o Room. No KT13 ela continua no WebView.

**Mudar o esquema.** Subir `TrainingDatabase.VERSION`, escrever a migração, guardar o novo arquivo em `schemas/` e estender `DatabaseFileTest`. O CI falha se o esquema gerado não for o do Git. A sequência de prova nasce do teste do TypeScript: `npx vitest run room-repository -u`.

## KT12 — ensaio de importação

O JavaScript da mesma origem do WebView é o leitor da base antiga. A ponte envia lotes validados ao importador Kotlin. Não acessar os arquivos internos do IndexedDB como banco SQLite. Preservar pacote, perfil de armazenamento e origem durante o ensaio. Uma instalação `.novo` serve para dados fictícios próprios, sem acesso à base do aplicativo principal.

1. **Preparar.** Antes de `loadOrMigrate` criar dados novos ou de efeitos em `main.tsx`, consultar o estado da migração. Testar integridade da origem e espaço para base, cópia e imagens. Se houver treino ativo, permitir terminá-lo na origem ou migrar o rascunho confirmado com retomada testada. Interromper efeitos automáticos, aguardar filas e anotar a revisão estável. Para ensaio, permitir retomar a origem após produzir uma cópia consistente.
2. **Copiar sem ativar.** Criar identificador de execução e geração temporária. Transferir lotes com categoria, sequência, contagem e confirmação. Repetir lote não duplica linhas. Fotos em blocos limitados, com arquivos temporários e verificação de leitura. Registrar progresso sem valores de usuário.
3. **Conferir.** Comparar IDs e campos normalizados de cada categoria, integridade de referências, conjuntos de séries, datas, modo, volume, recordes, XP, próxima rotação, próxima sugestão, rascunho e fotos. Comparar os dados convertidos com a referência corrigida. Não usar só contagens. Registrar campos desconhecidos e barrar troca com diferença inexplicada.
4. **Ensaiar falhas.** Interromper antes, no meio e depois de cada categoria. Simular lote repetido, origem alterada, falta de espaço, permissão revogada, banco inacessível e imagem ausente. Recomeçar se a revisão mudou. Continuar usando a origem quando a cópia não for válida.
5. **Provar restauração.** Exportar a partir da cópia, restaurar em instalação descartável e comparar novamente. Incluir 2.x com dados agregados, 3.x com histórico extenso e novo usuário sem registros. Testar aparelho offline e atualização com WebView atualizado.

**Evidência por execução.** Versão de origem e destino, geração, número de lotes por categoria, diferenças por campo sem valores pessoais, tempo, pico de espaço e resultado de reabertura. Para liberar KT13, exigir zero perdas ou duplicações e nenhuma diferença sem justificativa registrada.

### Como ficou (23/12/2026)

Pronto no código, aberto pelo ensaio num celular. A página conduz: [rehearsal.ts](../../../app/src/storage/rehearsal.ts) copia, [rehearsal-check.ts](../../../app/src/storage/rehearsal-check.ts) compara e [data-copy.ts](../../../app/src/platform/data-copy.ts) liga isso aos dados do aparelho. No Android, [DataCopy.kt](../../../android/core/data/src/main/kotlin/com/treinopersonalizado/core/data/DataCopy.kt) guarda a geração provisória em `noBackupFilesDir/ensaio-room`, fora do backup da conta Google.

- **Quando roda.** Só no APK de teste, junto com **Gerar relatório**. O app oficial leva o código, mas não o executa. A origem é só lida, e `describe` continua respondendo `indexeddb` e `none`.
- **O que copia.** Dados do app, treino em andamento, dados de antes da última restauração e fotos, com a imagem grande e a miniatura.
- **O que não copia.** A chave do backup automático (`CryptoKey`), a cópia bruta do app 2.x (`legacy-snapshot`), os dados que não abriram (`unreadable`) e as preferências de tela do `localStorage`. Continuam no WebView, também depois da troca do KT13. Precisam de destino antes de retirar o Capacitor (KT19).
- **Origem estável.** Grava as filas pendentes e tira um resumo SHA-256 de tudo. No fim, tira outro: se mudou, recomeça, até duas vezes.
- **Retomada.** Cada pedido tem id fixo na geração, e os lotes recebidos ficam no banco provisório. Interrompido, continua de onde parou, se a origem e o esquema são os mesmos.
- **Fotos.** Blocos de 256 KiB num arquivo provisório, que só vira definitivo com tamanho e SHA-256 conferidos. O nome do arquivo é o resumo do id. Foto que já não tinha a imagem grande vira observação, não diferença.
- **Conferência.** Fecha e reabre o banco, `integrity_check`, chaves estrangeiras, somas feitas em SQL, cada campo de cada registro, ordem, consulta do histórico, contas do app (volume, recordes, XP, rotação, sugestão) e o backup feito da cópia restaurado num app vazio.
- **Evidência.** O relatório mostra só categoria e campo. Nome de exercício, data e valor nunca aparecem.
- **Limites.** 90 s por ensaio; passando disso, o relatório sai e o próximo continua. Exige 50 MB livres além da cópia.
- **Permissão revogada** não se aplica: as fotos vêm do IndexedDB do app, sem permissão do Android.

A tabela `photo` entrou no esquema versão 1, que ainda não saiu em nenhuma versão.

**Primeiro celular (24/12/2026).** Android 17, WebView 159, 72 treinos de verdade: a cópia ficou igual, em 1,1 s, reaberta e sem recomeço. Sem fotos e sem treino aberto no momento.

**Falta para fechar.** Repetir com pelo menos uma foto e um treino em andamento.

## KT13 — troca da base e recuperação

| Estado durável | Escritor permitido | Comportamento ao reiniciar |
|---|---|---|
| Legado confirmado | IndexedDB | Abrir normalmente pela origem atual. |
| Copiando | Nenhum no corte final | Retomar da última confirmação local ou cancelar sem alterar a origem. |
| Conferido | Nenhum | Revalidar a revisão da origem ainda bloqueada. Com alteração, reiniciar a cópia. |
| Room ativo | Room | Abrir a geração ativa. Ignorar o banco antigo para escrita. |
| Falha ou estado indeterminado | Nenhum até diagnóstico | Oferecer recuperação, exportação e nova tentativa. Nunca iniciar conta vazia ou importar de novo por suposição. |

**Corte final.** Repetir KT12 com a origem bloqueada caso o ensaio esteja desatualizado. Interromper eventos de tela, filas e gravação de serviços durante a troca. Preparar arquivos de fotos em diretório definitivo por geração, validar tudo e só então promover a geração com o marcador de ativação na mesma transação Room. O sistema de arquivos não participa da transação. Ignorar arquivos sem referência e limpar sobras só após recuperação. Registrar no armazenamento privado nativo que já houve instalação antes do corte para distinguir falha de abertura de instalação nova. Marcadores incompatíveis acionam recuperação. Após a troca, recarregar a interface pelo adaptador Room antes de reativar efeitos.

**Retorno seguro.** Antes da promoção, descartar apenas a geração temporária e liberar a origem. Depois da promoção, mudar UI ou motor mantendo Room. Nunca reativar o IndexedDB antigo por uma chave de configuração, pois pode faltar treino novo. Em incidente, pausar expansão, manter acesso de recuperação, exportar a base mais recente e publicar correção compatível. Um retorno físico à base antiga exigiria conversão reversa validada com as alterações posteriores.

**Atualizações tardias.** Provar instalação direta da 2.x e da 3.43.0 sobre a versão candidata, inclusive com o migrador intermediário nunca executado. Antes de retirar Capacitor, manter um leitor de compatibilidade isolado que reproduza a origem original do WebView e exponha apenas a importação local. Testar em APK assinado compatível. Se a leitura falhar, manter o caminho anterior disponível até resolver. Um backup manual não pode ser a única saída para quem já tem dados locais.

**Piloto.** Começar por base sintética, depois instalação de teste com atualização real, depois grupo pequeno. Reabrir offline, concluir novo treino, corrigir o anterior, restaurar backup e atualizar de novo. Somente ampliar quando o histórico sobreviver a tudo. Tratar o prazo de retenção da cópia antiga, o aviso e a exclusão de dados pessoais antes de encerrar o piloto.

### Como ficou (24/12/2026)

Pronto no código, aberto pelo piloto num celular. No Android, `AppBase.kt` guarda tudo em `filesDir/base/`; na página, [active-base.ts](../../../app/src/storage/active-base.ts) conduz a troca e [BaseSwitch.tsx](../../../app/src/features/recovery/BaseSwitch.tsx) pede a confirmação.

- **Quem troca.** Só o APK de teste (`.novo`) oferece, em Perfil › Sobre › **Usar o banco novo**. O app oficial continua no IndexedDB, mas abre uma troca já feita.
- **Quando.** Na abertura seguinte, antes de carregar os dados, com nenhuma outra gravação em curso. Copia, confere campo a campo e só então ativa. Qualquer diferença ou falha antes disso descarta a cópia e segue no IndexedDB.
- **Qual vale.** A linha `activation` dentro do próprio Room. `estado.json` (`COPYING`, `PROMOTING`, `ACTIVE`, `LOST`) só ajuda a retomar. Depois da troca, um banco que não abre leva à tela de recuperação, nunca de volta ao IndexedDB.
- **Recuperar.** Se o banco novo não abre, a pessoa escolhe um backup na tela de recuperação. O arquivo que não abriu não é apagado: vai para `separado-N`.
- **O que não vai.** `CryptoKey` do backup automático, `legacy-snapshot`, `unreadable` e as preferências do `localStorage`.
- **Espaço.** O IndexedDB e as fotos antigas ficam intactos durante o piloto, então os dados ocupam cerca do dobro. O prazo para apagar ainda está por decidir.
- **Falta.** Troca num celular com foto e treino aberto, atualização por cima de uma instalação já trocada, restauração de backup, e instalação direta da 2.x e da 3.43.0 sobre a candidata.
