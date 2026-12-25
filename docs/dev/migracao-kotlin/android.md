# Android, telas Compose e distribuição

[Voltar à fila](README.md) · [Migração dos dados](dados.md) · [Motor](motor.md) · [Roteiro de aparelho](../../testes-em-aparelho.md)

## KT02 — um build da versão certa

Na 3.43.0, os comandos [da raiz](../../../package.json) chamam [prepare-web.mjs](../../../scripts/prepare-web.mjs) e copiam a interface 2.x. O [job Android da CI](../../../.github/workflows/ci.yml) também usa esse caminho. O [workflow de release](../../../.github/workflows/android-release-apk.yml) ainda oferece `atual` como padrão e `publish=true`. [release.mjs](../../../scripts/release.mjs) já seleciona `app=novo`. Este plano não muda os comandos existentes.

**Situação em 22/12/2026.** O parágrafo acima descreve a 3.43.0. O app 2.x e o seletor saíram do projeto em 21/12, e todos os comandos usam `app/dist`. Agora [check-apk.mjs](../../../scripts/check-apk.mjs) abre o pacote pronto e o compara com o build, na CI, no APK de teste e no lançamento. O lançamento exige também a chave da versão publicada e só publica se a opção for marcada. O Node 24 está fixado em `.nvmrc`. **Falta para fechar:** um ensaio do workflow de release sem publicar e uma atualização por cima da instalação oficial num aparelho de teste.

1. **KT02.1 · contrato do conteúdo.** Criar um teste que abra o pacote gerado, identifique versão e entrada do Vite, compare os arquivos do app com o manifesto do build esperado e rejeite scripts 2.x e mapas de código na distribuição. Conferir ID, `versionName`, `versionCode` crescente, assinatura e hash do artefato final.
2. **KT02.2 · único preparador.** Gerar `app/dist` com dependências fixadas, copiar para `www`, retirar mapas na saída de distribuição e executar Capacitor. Reutilizar em sincronização, Android Studio, APK, AAB e CI. Separar a publicação Pages de qualquer alteração em `app/dist` para Android. Falhar se a versão estiver errada ou faltar o build. Não editar `assets/public` gerado.
3. **KT02.3 · distribuição.** Retirar o seletor de interface antiga quando todos os chamadores usarem 3.x. Enquanto o seletor existir, alinhar workflow e script. Deixar publicação de teste explicitamente desabilitada. Manter o fluxo de APK GitHub, versão, notas, hash, verificação e instalador. Ensaiar uma execução sem publicar. Validar a solução no [APK paralelo](../../../.github/workflows/android-app-novo-apk.yml) e em atualização de teste com o mesmo pacote e assinatura compatível.
4. **KT02.4 · legado.** Mapear usos de `index.html`, `js/core`, `sw.js`, `data/`, testes da raiz, ferramentas de release e chaves de armazenamento. Guardar referência reproduzível da 2.x. Substituir dependências de testes por exemplos congelados antes de arquivar a interface antiga. Preservar os leitores 2.x e os contratos dos backups. Revisar [guia do APK](../../android-apk.md), [arquitetura](../../arquitetura.md), README e automações na mesma entrega.
5. **KT02.5 · ambiente.** Fixar versão suportada do Node e JDK para desenvolvimento e CI. Referência que funcionou na auditoria, Node 24.22.3 e Temurin 21. Conferir compatibilidade de Gradle, AGP, Kotlin, KSP e Compose em mudanças separadas. Tratar avisos de Gradle e `flatDir` antes de uma atualização maior. Evitar mudanças simultâneas de compilador e armazenamento.

**Se falhar.** Interromper a publicação e seguir com o último artefato validado. Não distribuir uma compilação da raiz como contingência. A próxima entrega corretiva precisa preservar a rota de atualização para usuários atuais.

## KT09 — usabilidade ainda em React

| Entrega | Mudança | Verificação |
|---|---|---|
| 9.1 · sessão | Simplificar [ActiveWorkout](../../../app/src/features/workout/ActiveWorkout.tsx), separar edição e ajustes de [ExerciseCard](../../../app/src/features/workout/ExerciseCard.tsx) e quebrar [RestBar](../../../app/src/features/workout/RestBar.tsx) em duas linhas quando faltar espaço. Reservar área do teclado, descanso e navegação. | Reproduzir a [captura a 320 px](../../auditoria-3.43.0/menor120.png) e a [360 px](../../auditoria-3.43.0/maior120.png). Sem sobreposição ou título ilegível. A próxima série, o tempo, −15, +15 e Pular ficam acessíveis. |
| 9.2 · toque | Ampliar alvos de opções, atalhos e ajuste de descanso. Manter alternativa aos gestos de deslizar e arrastar. Rever foco e anúncio de unidade, estado e erro. | Medir em aparelho. Usar como referência [48 dp de área interativa](https://developer.android.com/develop/ui/compose/accessibility/api-defaults). Verificar TalkBack sem anúncio a cada segundo. |
| 9.3 · início e perfil | Priorizar escolher modelo, montar plano e treino livre. Pedir dados de saúde quando necessários. Dividir [SettingsSection](../../../app/src/features/profile/SettingsSection.tsx) por tarefa. Dados, treino, acessibilidade e backup antes de RPG e temas. | Usuário novo inicia sem preencher perfil. Usuário recorrente retoma em destaque. Backup e restauração encontrados pela busca e navegação. |
| 9.4 · progresso | Mostrar evolução comparável e próxima ação por movimento. Diferenciar segundos, reps, ajuda, peso e recordes. Detalhes técnicos e recursos avançados sob demanda. | A informação da sessão coincide com resumo, histórico, gráfico e compartilhamento. Comparar com os casos KT05–KT08. |

Registrar capturas antes/depois em claro e escuro, com e sem decoração. Testar 320 × 640 e 360 × 740 px CSS a 100% e 120%, além de fonte e escala maiores no Android real. Atualizar [guia de interface](../../guia-interface.md) e recuperar o gerador de capturas citado em Y56. Portar para Compose os comportamentos aprovados.

## KT10 — estrutura Kotlin e serviços nativos

**Base.** [MainActivity](../../../android/app/src/main/java/com/treinopersonalizado/app/MainActivity.java) estende `BridgeActivity`. O projeto inclui Kotlin para Health Connect. [Gradle](../../../android/build.gradle) e [settings.gradle](../../../android/settings.gradle) já suportam adicionar módulos. O mínimo atual é API 24 e o alvo é API 36. Validar essa faixa em toda adoção de biblioteca, especialmente datas e Health Connect.

| Limite proposto | Responsabilidade e dependências |
|---|---|
| `:core:domain` | Kotlin puro, tipos, cálculos, casos de uso, relógio e contratos de repositório. Sem Android, Compose, Capacitor ou Room. |
| `:core:data` | Implementa os contratos do domínio com Room, arquivos, importador e exportador. Entidades internas ficam fora das telas. |
| `:app` | Composição de dependências, navegação, adaptadores dos plugins, permissões, notificações e atualização. |
| Funcionalidades Compose | Começar por pacotes em `:app`, separar módulos quando houver fronteira útil. ViewModels expõem estado e recebem ações. UI usa o domínio sem acessar SQL ou WebView diretamente. |

A [orientação de arquitetura Android](https://developer.android.com/topic/architecture/recommendations) serve de referência. Criar primeiro um módulo simples com teste JVM e contrato de versão. Adicionar Room com KT11 e Compose com KT16. Não converter todos os plugins Java em um único PR.

**Situação em 23/12/2026.** Pronto no código, sem teste em aparelho.

- [`:core:domain`](../../../android/core/domain) é Kotlin puro. [BoundaryTest](../../../android/core/domain/src/test/kotlin/com/treinopersonalizado/core/BoundaryTest.kt) falha se entrar Android, Capacitor ou `java.time`, que não existe no Android 7. `:core:data` nasceu no KT11, com o Room, e entrou no APK no KT12, só para o ensaio da cópia.
- O contrato está na versão 1. O plugin `NativeCore` só responde `describe`; [native-core.ts](../../../app/src/platform/native-core.ts) pergunta antes de abrir os dados. Os nomes são conferidos pelos dois lados no mesmo [arquivo de exemplo](../../../app/src/platform/fixtures/native-bridge.json).
- Sem resposta da ponte, a página segue no IndexedDB só se este aparelho nunca respondeu "Room". Depois disso, abre a recuperação, sem oferecer restaurar.
- As regras de pedido repetido, conflito e resposta perdida existem e têm teste (`Operations.kt` e `native-operation.ts`), e o `:core:data` já as usa. O plugin `DataCopy` as leva ao app no ensaio do KT12.
- **Falta para fechar:** o trecho "Serviços nativos" do [roteiro de aparelho](../../testes-em-aparelho.md).

### Contrato entre WebView e Kotlin

Propor um adaptador TS em `app/src/platform/` e um plugin fino registrado em `MainActivity`. O plugin delega às mesmas operações que o Compose usará. Começar por consulta somente leitura de capacidades. Manter implementações JS para a PWA.

- **Inicialização.** Consultar versão e capacidades, situação de migração, base ativa e revisão. A tela só libera escrita depois dessa resposta. Contrato incompatível abre recuperação.
- **Operações.** Definir nome, versão, identificador de tentativa, revisão esperada, entrada, resultado, revisão confirmada e código de erro. Preferir consultas paginadas por período e movimento. Transportar imagens por identificador ou blocos, sem JSON gigante.
- **Falhas.** Tratar permissão recusada, indisponibilidade, conflito, falta de espaço, cancelamento e resposta perdida. Reconsultar pelo ID antes de repetir. Após ativar Room, erro de ponte não autoriza escrita local no IndexedDB.
- **Notificação de alterações.** Uma tela nativa devolve rota, IDs e revisão. React invalida apenas o necessário, buscando estado confirmado ao voltar. Descartar evento antigo. Testar saída, retorno, morte do processo e inscrição duplicada.

### Serviços e testes antes de extrair cada plugin

| Interface atual | Próxima entrega nativa | Critério |
|---|---|---|
| `RestTimer.java`, `RestTimerReceiver.java` e [rest-native-sync](../../../app/src/features/workout/rest-native-sync.ts) | Extrair lógica independente de Capacitor. Preservar IDs dos canais, `endsAt`, `total` e `seq`, vincular à sessão e prover consulta após retomada. | Ações na tela bloqueada, música, vibração, pausa, fim, −15, +15 e Pular funcionam sem toque duplo. Medir atraso e explicar quando alarme exato não estiver disponível. |
| `BackupFilePlugin.java` e `ShareImagePlugin.java` | Adaptadores finos para arquivos, seleção de destino, compartilhamento de imagem e PDF. | Cancelar não marca sucesso. Ausência de espaço ou provedor deixa dados anteriores intactos. Testar retorno de seletor após recriação da atividade. |
| `HealthConnectBridge.kt` e `HealthConnectPlugin.kt` | Manter a ponte existente durante a extração. Separar autorização, consulta, associação temporal, gravação e exclusão por ID. | Funciona sem relógio, com permissões parciais ou revogadas. Mostrar origem, amostras, intervalo e possibilidade de desvincular. Testar atividades próximas, fuso, sincronização tardia, sessão própria e duplicatas. Validar com Redmi Watch e Mi Fitness quando disponíveis. |
| `@capacitor/local-notifications`, lembretes e retorno | Inventariar IDs de treino, dose e exame. Migrar cada categoria para um único agendador. Preservar privacidade em tela bloqueada. | Reagendar sem duplicar após atualização, reinício, mudança de fuso e alteração de permissão. Remover lembretes cancelados. |
| `AppUpdatePlugin.java` e [app-update.ts](../../../app/src/platform/app-update.ts) | Preservar no GitHub enquanto necessário. Se o Capacitor sair antes da Play, extrair o serviço Android e recriar a oferta em Compose. | Atualização de teste mantém dados. Recusar origem ou hash incorretos. No canal Play, remover essa integração por completo. |

**O que mudou em cada serviço (23/12/2026)**

- **Descanso.** As contas saíram para `RestRules`. O aviso guarda o treino a que pertence. Um alarme antigo que dispara depois do +15 é ignorado. O atraso do último alarme aparece no relatório do app. IDs, canais, `endsAt`, `total` e `seq` não mudaram.
- **Arquivos.** Ao substituir um backup, o antigo é copiado antes e volta se a gravação falhar. O arquivo novo que ficou pela metade é apagado. Se o destino não deixa ler, não há como desfazer. `ShareImagePlugin` já era um adaptador fino e ficou igual.
- **Relógio.** Autorização, leitura e gravação em arquivos separados (`HealthAccess`, `HealthReader`, `HealthWriter`). A associação com o treino continua no TypeScript, com testes de sessões próximas, fuso, atraso, sessão própria e duplicata. O histórico mostra de que app vieram os batimentos e permite desvincular.
- **Atualização.** Origem e hash têm teste. O arquivo só recebe o nome final depois de conferido.

**Inventário dos avisos**

| Aviso | IDs | Canal | Tela bloqueada | Quem agenda |
|---|---|---|---|---|
| Lembrete de treino | 4100–4113 | `treino-avisos-v2` | Mostra | `syncReminders`, alarme comum |
| Contagem do descanso | 4198 | `treino-descanso-contagem-v1` | Mostra, com botões | `RestTimer` |
| Fim do descanso | 4199 | `treino-descanso-v3` e variações | Mostra | `RestTimer`, alarme exato |
| Dose | 4300–4363 | `protocolo-doses-v1` | Escondido | `syncReminders`, alarme comum |
| Exame | 4364 | `protocolo-doses-v1` | Escondido | `syncReminders`, alarme comum |

Reagendar cancela todos os IDs da categoria antes, um pedido de cada vez, então não duplica. Isso acontece ao abrir o app, ao mudar os dados e na volta à tela, inclusive depois de liberar a permissão. No reinício do aparelho, o plugin do Capacitor repõe os lembretes. O descanso em andamento não é reposto depois de reiniciar. **Limite conhecido:** após mudar o fuso, os lembretes seguem no horário antigo até o app ser aberto.

## KT16 — primeira tela Compose

Usar [migração incremental para Compose](https://developer.android.com/develop/ui/compose/migrate/strategy) como orientação para a camada Android. React está dentro do WebView. A unidade de migração escolhida é uma rota completa.

1. Preparar tema e componentes nativos básicos com os mesmos textos, unidade, acessibilidade, contraste, tema escuro, tamanho de fonte e formatação pt-BR. Não copiar medidas CSS literalmente.
2. Abrir **Sobre** em atividade Compose interna a partir do app React. Preservar a `BridgeActivity` como entrada inicialmente. Implementar voltar por botão, gesto e sistema, retorno de resultado e estado após recriação. Começar sem editar o banco.
3. Migrar um ajuste reversível, como tema. Ler e escrever pelo repositório ativo, verificar que React retoma a revisão nova e que um estado antigo não sobrescreve o ajuste. Usar ViewModel, estado observável e comandos explícitos.
4. Generalizar um registro único de rotas com destino React ou Compose, seleção local por versão e retorno seguro. Não renderizar dois donos da barra de abas, eventos ou cronômetros. Deixar o app abrir direto na tela correta após notificação.

**Situação em 24/12/2026.** Pronto no código, só no APK de teste, sem teste em aparelho.

- **A tela.** Perfil › Sobre ganhou o botão "Abrir a tela Sobre nova (em teste)". Ela abre em `ScreenActivity`, por cima da página: versão, tema, novidades, créditos, relatório, relatar problema e registro de erros. Os botões da página continuam. Os textos e a aparência vêm da página (`aboutInput`), numa fonte só; as cores são conferidas com o `index.css`.
- **O tema.** `SettingsEdit` troca só esse campo no registro de ajustes, pela revisão que leu. Só funciona com o banco novo em uso; antes disso, a tela diz onde mudar.
- **Dois donos do mesmo banco.** Quando a revisão mudou por fora, a página relê e junta registro a registro e, no mesmo registro, campo a campo (`mergeData`). No mesmo campo, vale o que a página mudou por último. Antes, a gravação falhava até reabrir o app.
- **Rotas.** O registro é `NativeRoute`, igual nos dois lados pelo `native-bridge.json`. Tela que não abre volta a ser a da página até reabrir o app. Se fechar o app antes de aparecer, até instalar outra versão.
- **Volta.** Por botão, gesto ou ícone do app, a página busca o que mudou e só então atende o pedido da tela, como abrir o relatório. Avisos abrem a página, que é onde estão os destinos deles hoje.
- **Falta para fechar.** Testar num celular: treino aberto com descanso contando, teclado, gesto de voltar, TalkBack, fonte ampliada e processo encerrado com a tela aberta.
- **Tamanho.** O APK de teste foi de 13,0 para 20,1 MB, por causa do Compose. Sem mudar nada, o oficial também cresceria. Antes da próxima versão, ligar a redução de código (R8) com testes, ou deixar o Compose fora do pacote oficial.

**Aceite.** Ida e volta durante treino aberto preserva rascunho, rolagem, teclado, descanso e sessão. A configuração permanece após reinício. Se falhar, direcionar a rota para React com o mesmo repositório. O teste de retorno inclui processo encerrado em segundo plano.

## KT17 — perfil, histórico e progresso

Migrar uma rota por entrega. Confirmar o mesmo conteúdo com o mesmo conjunto de dados no React e no Compose. Manter a tela anterior até aprovar o fluxo e uma saída segura.

| Ordem | Escopo | Prova de equivalência |
|---|---|---|
| 17.1 | Perfil, busca de preferências, backup, restauração, relógio e acessibilidade | Editar preferências e restaurar um arquivo antigo. Rever permissões parciais e última cópia confirmada. |
| 17.2 | Peso, meta, hidratação, medidas e galeria | Pesagem retroativa, desfazer, gráfico, fotos em resolução completa e miniaturas, exportação separada e remoção. |
| 17.3 | Histórico, calendário, busca, edição e treino passado | Alterar data, corrigir série, excluir e desfazer. Conferir sequência, duas sessões no dia e próximo treino. |
| 17.4 | Progresso, estatísticas, recordes, gráficos, balanço, recuperação e retrospectiva | Casos A–C, histórico longo, gráfico acessível em texto, resumo semanal e imagem compartilhada. |
| 17.5 | Ajuda, atividades, conquistas, RPG, temas sazonais e protocolo opcional | Preservar preferências, registros e exportação. Revisar recursos opcionais com o responsável pelo produto. Uma decisão de retirada exige caminho para dados existentes. |

**Situação do 17.3 em 25/12/2026.** Só a leitura, só no APK de teste, sem teste em aparelho.

- **A tela.** Progresso › Histórico ganhou o botão "Abrir o Histórico novo (em teste)". Mostra a lista por mês, com treinos e atividades. Cada treino abre com séries, setas, recordes, notas e batimentos. Não grava nada.
- **Os textos.** Saíram do componente React para `history-view.ts`; `History.kt` diz o mesmo. O arquivo `history-view.json` leva os registros e os textos esperados: o teste grava no Room, lê de volta e compara. O relatório do aparelho também compara, na consulta "historico".
- **A leitura.** `HistoryReader` lê todos os treinos, porque setas e recordes dependem do histórico inteiro. O detalhe só é calculado no treino aberto.
- **O calendário.** Mesmo mês, volume e fala do leitor de tela que na página (`calendarMonth` e `History.calendar`), comparado também no relatório, na consulta "calendario". Com a letra muito grande, o dia mostra só o número; o treino aparece ao tocar.
- **Falta.** Corrigir, repetir, reabrir, compartilhar, apagar com desfazer, registrar treino passado e atividade. Medir a abertura com histórico longo num celular.

**Situação do 17.4 em 25/12/2026.** Só a leitura das Estatísticas, só no APK de teste, sem teste em aparelho.

- **A tela.** Progresso › Estatísticas ganhou o botão "Abrir as Estatísticas novas (em teste)". Mostra os cinco números, o mapa de 6 meses, o volume semanal, as séries da semana, as séries por grupo, a recuperação e o equilíbrio. Respeita os cartões escolhidos e a ordem deles.
- **Os textos.** Saíram dos componentes React para `stats-view.ts`; `Stats.kt` diz o mesmo. `stats-view.json` leva os registros e os textos esperados, em cinco casos. O relatório do aparelho compara na consulta "estatisticas".
- **A leitura.** `StatsReader` junta os registros do banco no formato do comparador (`EngineCompare.read`), para não haver dois leitores. Lê de novo ao voltar à tela depois de um minuto.
- **Os grupos musculares.** A biblioteca de exercícios ainda mora na página, que manda o grupo de cada exercício ao abrir a tela.
- **Falta.** Evolução por exercício, recordes, desafios, relógio, retrospectiva, imagem compartilhada e ajuste das faixas. Medir a abertura com histórico longo num celular.

## KT18 — plano, início e treino

| Ordem | Escopo | Prova de equivalência |
|---|---|---|
| 18.1 | Biblioteca, favoritos, exercícios próprios, imagens, busca, equipamento e alternativas | Encontrar nomes com variações e manter vínculos após renomear. Preservar créditos. |
| 18.2 | Assistente, editor, modelos, rotação, divisão semanal, intercâmbio, PDF e ferramentas de IA | Rodar a matriz de KT07, compartilhar sem cargas e importar plano antigo. Revisar dados antes de copiar para serviço externo. |
| 18.3 | Início, treino de hoje, descanso planejado, cartões, relógio e atalhos | Atualizar data sem reabrir o app. Respeitar treino parcial, duas sessões e retorno por notificação. |
| 18.4 | Lista, prévia, treino livre, aquecimento, alternativas e séries | Verificar fonte de carga, vírgula decimal, anilhas, pilha, halteres, edição e retomada no mesmo exercício. |
| 18.5 | Treino ativo completo, modo foco, timer, supersets, tempo, por lado, falha, técnicas, 5/3/1 e pausa | Executar treino offline, bloquear a tela, alterar descanso pela notificação e recuperar após morte do processo. Repetir com TalkBack e fonte grande. |
| 18.6 | Conclusão, reabertura, comparação, compartilhamento e efeitos | Reexecutar a matriz de falhas KT01 em Room. Uma confirmação, uma atualização do histórico, um conjunto de recompensas e nenhuma duplicação no Health Connect. |

**Ativação.** Fixar a interface de uma sessão no início dela. Para um rascunho antigo, usar sua rota de origem até terminar ou demonstrar retomada equivalente. Não ligar a tela nativa de treino para usuários antes de 18.4–18.6 funcionarem juntos. Transferir a entrada principal para o navegador de telas Compose quando os destinos necessários estiverem disponíveis.

## KT19 — retirada do Capacitor

1. Conferir todas as rotas contra `app/src/features`, serviços iniciados em `main.tsx`, histórico de formatos e os testes e2e. Classificar cada fluxo como migrado, mantido apenas na web ou retirado por decisão registrada. Cobrir equivalência com teste nativo. Não remover a implementação anterior enquanto houver caminho pendente no Android.
2. Desacoplar plugins de `BridgeActivity` e transferir canais, inicialização, botão Voltar, alarmes, arquivos, notificações e integração de saúde. Se KT21 ainda não aconteceu, manter atualização GitHub nativa funcional. Verificar que apenas um serviço recebe cada evento.
3. Testar [migração tardia](dados.md#kt13--troca-da-base-e-recuperação) com o novo ponto de entrada. Um leitor local isolado pode precisar de WebView para acessar o IndexedDB de usuários antigos. Se essa prova falhar, preservar o migrador compatível e adiar a retirada completa.
4. Retirar do build Android as dependências Capacitor e a cópia da aplicação React quando todos os usos tiverem substituto. Conservar somente os recursos estritamente necessários ao migrador. Provar build Android independente do Node para o fluxo nativo final. Separar pipeline, dependências e testes da PWA mantida.
5. Testar instalação limpa, atualização antiga direta, backup com senha, restauração, sessão interrompida e atualização seguinte. Medir tamanho do pacote e tempo de abertura. Reverter problemas com release corretiva que leia o Room já ativo.

## KT20 — produto web e piloto comercial

Esta frente pode ser preparada durante a migração. A distribuição Play não exige esperar KT19. Só habilitar no piloto as funcionalidades já verificadas naquela versão.

- **Web.** Medir demanda e custo de suporte. Se continuar, documentar diferenças, formatos compatíveis e correções de manutenção. Se encerrar, manter aviso e exportação offline na mesma origem, testar transferência para Android e só depois desativar publicação e cache. Manter URLs públicas de suporte, política e créditos.
- **Privacidade.** Documentar dados, finalidade, destino, exclusão, suporte, retenção, compartilhamento manual com IA e cópias. Revisar `allowBackup` e [regras de extração do Android](https://developer.android.com/identity/data/autobackup). Não prometer ausência de rede enquanto existir checagem GitHub. Revisar enquadramento pela [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709compilado.htm) com responsável qualificado. A nuvem continua fora da migração. Se ativada futuramente, testar permissões, isolamento, conflitos, exclusões e revogação antes de dados reais.
- **Saúde.** Manter o acesso atual aos registros do protocolo opcional, conforme Z1–Z7 no TODO. Avaliar separadamente sua inclusão na primeira oferta comercial, com revisão profissional e regulatória. Não apresentar a curva como orientação de dose. Conferir justificativas, minimização e [publicação com Health Connect](https://developer.android.com/health-and-fitness/health-connect/publish).
- **Operação.** Rever [créditos e licenças](../../creditos.md), suporte, triagem de erros e relatório revisável sem conteúdo de saúde por padrão. Validar interesse em recursos pagos antes de implementar conta ou assinatura. Se houver compra digital, planejar restauração, reembolso e uso offline conforme as [regras da Play](https://support.google.com/googleplay/android-developer/answer/10281818).
- **Piloto.** Observar iniciantes e experientes criando plano, corrigindo série, encerrando e voltando na semana seguinte. Avaliar entendimento da carga e motivos de correção, tempo, abandonos, perda de dados e recuperações. Acompanhar ao menos uma virada do intervalo de progressão. Não exigir telemetria remota para realizar o teste.

## KT21 — passagem do GitHub para a Play Store

**Hoje.** O atualizador GitHub permanece. Nenhuma tarefa deste documento autoriza publicar, trocar chaves, alterar o pacote ou encerrar o canal atual.

**Quando a publicação for decidida**, executar nesta ordem.

1. Inventariar o certificado do APK instalado e o maior `versionCode` distribuído. Planejar o [Play App Signing](https://developer.android.com/studio/publish/app-signing) preservando compatibilidade com a assinatura instalada. A chave de upload e a de assinatura do app têm papéis diferentes. Não assumir que fornecer só a chave de upload resolve a continuidade.
2. Preparar a última versão do GitHub com instrução de transição e exportação verificável. Se houver sobreposição temporária, separar os artefatos por variante. Manter repositório e histórico de releases.
3. No pacote Play, retirar `REQUEST_INSTALL_PACKAGES`, registro e implementação do atualizador, verificação de GitHub em abertura/retomada, botão, banner, download e instalador. Conferir manifesto mesclado, código empacotado e requisições reais do AAB. Preservar o compartilhamento de backups e PDF. Ver [restrição de autoatualização](https://support.google.com/googleplay/android-developer/answer/12085295).
4. Conferir requisitos de API e políticas vigentes na data da submissão. Disponibilizar política de privacidade no app e na ficha. Validar Segurança dos dados, a [declaração de saúde](https://support.google.com/googleplay/android-developer/answer/14738291) e a justificativa de cada permissão inclusive histórico, exercício, passos, sono e batimentos.
5. Na faixa interna de teste, atualizar sobre o APK GitHub e verificar certificado, package ID, Room ou IndexedDB conforme a versão, rascunho, fotos, canais, backup e permissões. Repetir em instalação nova e numa atualização Play → Play. Não exigir desinstalação para contornar incompatibilidade.
6. Expandir a distribuição por etapas após aceite. Em caso de falha, interromper expansão e publicar correção compatível pelo canal apropriado. Encerrar o mecanismo GitHub após oferecer a transição aos usuários anteriores. Não reativar o instalador no pacote da loja.

## Verificação por entrega

Comandos atuais a partir da raiz para a fase React. Instalar dependências quando necessário. O diagnóstico da auditoria é descritivo e se refere à API da 3.43.0. Converter seus casos em testes permanentes antes de alterar essa API.

```powershell
npm ci
npm --prefix app ci
npm --prefix app run lint
npm --prefix app run verify
npm --prefix app run test:e2e
node docs/auditoria-3.43.0/reproduzir.mjs
```

Para Android, usar JDK 21 e SDK configurado. Preparar o conteúdo com `npm run sync:android`. Os comandos abaixo pressupõem o Android já sincronizado com o conteúdo correto. O segundo exige dispositivo ou emulador de teste e instala a variante de teste. Não usar a instalação pessoal como alvo.

```powershell
./android/gradlew.bat -p android :app:testDebugUnitTest :app:assembleDebug
./android/gradlew.bat -p android :app:connectedDebugAndroidTest
```

Depois de criar os módulos, incluir testes JVM do domínio, [testes Room](https://developer.android.com/training/data-storage/room/testing-db), comparação dos contratos e testes Compose na CI. Atualizar comandos ao introduzir variantes. Manter os testes web que continuarem cobrindo o migrador e a PWA.

| Área tocada | Prova mínima adicional |
|---|---|
| Aplicação React | Build de produção, testes do fluxo, recarga e offline. Separar Web Share de download por capacidades simuladas. Repetir o teste de rede em Chromium controlado sem ignorar chamadas externas inesperadas. |
| Android nativo | Teste de contrato do plugin ou serviço e instalação de teste. Os testes existentes na referência só conferem o pacote. |
| Dados ou motor | Reproduzir a falha anterior, testar correção, regressão e interrupção. Verificar arquivo antigo e nova atualização quando houver alteração persistida. |
| Interface | Capturas antes/depois, foco, leitor de tela, teclado, contraste, áreas de toque, fonte grande e retorno do segundo plano. |
| Release | Conferir conteúdo do APK/AAB e [roteiro físico](../../testes-em-aparelho.md). Registrar versão, aparelho, API, WebView se usado, falhas e plano de recuperação. |

**Matriz proposta.** Cobrir API 24–28 enquanto suportadas, Android 10–13 para armazenamento e notificações, Android 14+ para Health Connect e permissões, além da versão-alvo. Incluir aparelho de entrada e um com economia de bateria agressiva. Medir abertura fria, toque até confirmação da série, conclusão, abertura da retrospectiva e pico de memória. Registrar tamanho do histórico e estado da bateria. Falha de dados bloqueia a ampliação do piloto. Uma etapa que exige aparelho continua pendente até haver evidência real.
