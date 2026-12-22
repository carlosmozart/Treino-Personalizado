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

## KT12 — ensaio de importação

O JavaScript da mesma origem do WebView é o leitor da base antiga. A ponte envia lotes validados ao importador Kotlin. Não acessar os arquivos internos do IndexedDB como banco SQLite. Preservar pacote, perfil de armazenamento e origem durante o ensaio. Uma instalação `.novo` serve para dados fictícios próprios, sem acesso à base do aplicativo principal.

1. **Preparar.** Antes de `loadOrMigrate` criar dados novos ou de efeitos em `main.tsx`, consultar o estado da migração. Testar integridade da origem e espaço para base, cópia e imagens. Se houver treino ativo, permitir terminá-lo na origem ou migrar o rascunho confirmado com retomada testada. Interromper efeitos automáticos, aguardar filas e anotar a revisão estável. Para ensaio, permitir retomar a origem após produzir uma cópia consistente.
2. **Copiar sem ativar.** Criar identificador de execução e geração temporária. Transferir lotes com categoria, sequência, contagem e confirmação. Repetir lote não duplica linhas. Fotos em blocos limitados, com arquivos temporários e verificação de leitura. Registrar progresso sem valores de usuário.
3. **Conferir.** Comparar IDs e campos normalizados de cada categoria, integridade de referências, conjuntos de séries, datas, modo, volume, recordes, XP, próxima rotação, próxima sugestão, rascunho e fotos. Comparar os dados convertidos com a referência corrigida. Não usar só contagens. Registrar campos desconhecidos e barrar troca com diferença inexplicada.
4. **Ensaiar falhas.** Interromper antes, no meio e depois de cada categoria. Simular lote repetido, origem alterada, falta de espaço, permissão revogada, banco inacessível e imagem ausente. Recomeçar se a revisão mudou. Continuar usando a origem quando a cópia não for válida.
5. **Provar restauração.** Exportar a partir da cópia, restaurar em instalação descartável e comparar novamente. Incluir 2.x com dados agregados, 3.x com histórico extenso e novo usuário sem registros. Testar aparelho offline e atualização com WebView atualizado.

**Evidência por execução.** Versão de origem e destino, geração, número de lotes por categoria, diferenças por campo sem valores pessoais, tempo, pico de espaço e resultado de reabertura. Para liberar KT13, exigir zero perdas ou duplicações e nenhuma diferença sem justificativa registrada.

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
