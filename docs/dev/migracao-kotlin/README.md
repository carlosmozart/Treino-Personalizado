# Migração gradual para Kotlin no Android

Plano de execução · base 3.43.0 (`c857b0e`) · 22/12/2026

**Próxima entrega — KT01, concluir um treino sem perder o rascunho.** Começar pelo [roteiro da primeira mudança](dados.md#kt01--conclusão-atômica-no-indexeddb). Os itens abaixo representam trabalho planejado. A auditoria, o plugin Kotlin do Health Connect e a compilação de referência já existem. A migração de dados, o motor Kotlin e as telas Compose ainda estão por fazer.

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

- [ ] **KT01 · P0** Tornar a conclusão manual e automática transacional, com recuperação após erro e reinício. Começar aqui. [Dados](dados.md#kt01--conclusão-atômica-no-indexeddb)
- [ ] **KT02 · P0** Unificar a origem do APK, do AAB e da CI em `app/dist`. Preservar a atualização pelo GitHub. Antes do próximo pacote distribuído. [Build](android.md#kt02--um-build-da-versão-certa)
- [ ] **KT03 · P0** Validar restauração, proteger cópias automáticas e preparar retorno seguro. Depende de KT01. [Backup](dados.md#kt03--backup-e-restauração)
- [ ] **KT04 · P0** Remover cargas pessoais de modelos e arquivos compartilhados. Validar importação de planos. Pode avançar junto de KT03. [Planos](motor.md#kt04--cargas-iniciais-e-compartilhamento)

**Saída.** Uma atualização pelo GitHub sobre uma instalação com dados mantém o histórico, o treino aberto e as opções do usuário. Uma falha de gravação é recuperável. A primeira série não herda a carga de outra pessoa. Publicar correções prontas em lotes pequenos.

### Etapa 2 — corrigir as decisões do treino e a interface atual

- [ ] **KT05 · P0** Corrigir assistência, modo leve, último pino, comparação, recordes e deload. Cobrir A1–A5. [Equipamentos](motor.md#kt05--direção-da-carga-e-equipamento)
- [ ] **KT06 · P0** Unificar histórico elegível, esforço, técnicas, unidades, retorno e séries reduzidas. Cobrir B1–B6. Depende de KT05. [Progressão](motor.md#kt06--histórico-esforço-e-unidades)
- [ ] **KT07 · P1** Ajustar frequência fixa, rotação e ciclo 5/3/1. Cobrir C1 e C3. Depende de KT04 e KT06. [Planejamento](motor.md#kt07--frequência-rotação-e-ciclos)
- [ ] **KT08 · P1** Corrigir métricas, revisar premissas e melhorar desempenho dos cálculos históricos. Depende de KT06. [Métricas](motor.md#kt08--métricas-saúde-e-desempenho)
- [ ] **KT09 · P1** Resolver cortes, áreas de toque e hierarquia das telas React. Pode iniciar após KT02. [Interface](android.md#kt09--usabilidade-ainda-em-react)

**Saída.** Os 15 casos A1–C4 têm testes de regressão. Uma sessão é rastreável da sugestão ao resumo, gráfico e próximo treino. A pessoa consegue registrar e corrigir uma série com a fonte ampliada. Não esperar pelo Compose para corrigir o que já causa erro.

### Etapa 3 — preparar o Android para receber o domínio

- [ ] **KT10** Criar limites de módulos, contratos da ponte e testes dos serviços nativos. Depende de KT02. [Kotlin e plugins](android.md#kt10--estrutura-kotlin-e-serviços-nativos)
- [ ] **KT11** Definir modelo Room, identidade estável e repositório compatível com ambas as interfaces. Depende de KT01, KT03, KT06 e KT10. [Modelo](dados.md#kt11--contratos-e-modelo-room)
- [ ] **KT12** Importar uma cópia de ensaio e provar equivalência inclusive de fotos, rascunho e dados antigos. Depende de KT11. [Ensaio](dados.md#kt12--ensaio-de-importação)
- [ ] **KT13** Ativar Room para um grupo pequeno, testar interrupções, recuperação e atualizações que pulam versões. Depende de KT12. [Troca de base](dados.md#kt13--troca-da-base-e-recuperação)

**Saída.** No Android migrado, o React usa Room sem escritor paralelo no IndexedDB. Só migrar a próxima instalação depois de explicar e corrigir qualquer diferença de dados. Manter um caminho de recuperação para quem ainda está na 2.x ou 3.x.

### Etapa 4 — transferir as regras para Kotlin

- [ ] **KT14** Executar os mesmos cenários corrigidos em Vitest e Kotlin/JVM, incluindo os cálculos de força, volume, saúde e datas. Depende de KT05–KT08 e KT10. [Paridade](motor.md#kt14--contrato-executável-entre-typescript-e-kotlin)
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

### Decisões que ainda precisam de evidência

| Assunto | Momento | Padrão proposto até a decisão |
|---|---|---|
| Intervalo de retomada, limite de salto relativo e política de séries parciais | KT06–KT07 | Solicitar confirmação nos casos ambíguos. Registrar critérios revisados por profissional antes de automatizar. |
| Retenção da cópia de migração e orçamento de espaço | KT12 | Não apagar a origem durante o piloto. Definir prazo, remoção explícita e recuperação comprovada antes de ampliar. |
| Latência aceitável e aparelho de referência | KT08 e KT10 | Medir em aparelho de entrada e repetir os mesmos testes. Não usar tempos de desktop como meta Android. |
| Protocolo, modelo de cobrança, publicação web e data da Play | KT20 | Preservar dados e acesso atual. Separar as decisões de produto da refatoração técnica. |
