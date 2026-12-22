# Motor de treino e critérios de equivalência

[Voltar à fila](README.md) · [Auditoria das fórmulas](../../auditoria-3.43.0/motor-de-treino.md) · [Reprodutor da 3.43.0](../../auditoria-3.43.0/reproduzir.mjs) · [Regra original de progressão](../progressao.md)

Os códigos A1–C4 remetem aos 15 casos da auditoria. Cada linha abaixo especifica um comportamento a testar antes de portar a regra. As políticas novas de treino são propostas de produto e precisam de revisão profissional antes da automação. Nenhum limiar novo de prescrição está aprovado por este plano.

## KT04 — cargas iniciais e compartilhamento

| Caso | Implementação | Aceite |
|---|---|---|
| C2 · plano compartilhado | Em [plan-share.ts](../../../app/src/domain/plan-share.ts), substituir a cópia de todos os campos por lista explícita. Separar método 5/3/1 da máxima de treino (TM). Não incluir `weight` pessoal, `tm` ou `tmSince` quando a pessoa desmarcar cargas. | Compartilhar TM de 100 kg sem cargas, ler o arquivo e abrir a primeira sessão. Nenhuma série de 65/75/85 kg herdada. Só gerar séries depois que o destinatário definir sua TM. |
| C4 · primeiro uso | Em [plan-templates.ts](../../../app/src/data/plan-templates.ts), separar a ficha pública da demonstração e da migração de usuários antigos. Conferir a promessa de [TemplateSheet](../../../app/src/features/plan/TemplateSheet.tsx) e [WendlerField](../../../app/src/features/plan/WendlerField.tsx), que usa 20 como alternativa sem referência. | Novo PPL abre sem os 40 kg do supino da segunda. Não alterar planos já salvos. Sem referência de TM, pedir entrada em vez de assumir um valor de treino. |

**Segundo lote.** Testar leitura dos planos v1 e exportação de ida e volta. Preservar descanso zero, faixa, modo, alternativas, por lado, superset, back-off, falha e técnicas finais. Definir quais campos de equipamento são portáteis e solicitar confirmação da pilha. Excluir dados pessoais por padrão, permitir prévia das notas livres e indicar adaptações ao importar. Para campos novos incompatíveis, versionar o arquivo e guardar o leitor antigo. Revisar também PDF, texto e IA para não reintroduzir cargas omitidas.

## KT05 — direção da carga e equipamento

**Primeiro lote.** Introduzir uma função única para traduzir intenção de estímulo em peso disponível. Distinguir carga externa, assistência, lastro e peso corporal. Aplicar em [session-start.ts](../../../app/src/domain/session-start.ts), [stack.ts](../../../app/src/domain/stack.ts), aquecimento, drop, back-off e edição manual. Texto de recomendação sai da carga final e do delta real.

**Segundo lote.** Reusar a mesma interpretação em [comparação de séries](../../../app/src/domain/set-compare.ts), [resumo](../../../app/src/domain/workouts.ts), [recordes](../../../app/src/domain/strength.ts), [recordes ao vivo](../../../app/src/domain/set-records.ts), [níveis de força](../../../app/src/domain/strength-levels.ts) e [sugestão de deload](../../../app/src/domain/deload-suggest.ts). Verificar efeitos em conquistas, desafios, retrospectiva e imagens.

| Caso | Entrada sintética | Resultado esperado |
|---|---|---|
| A1 | 3 × 12, assistência de 30 kg, faixa 8–12, passo 5, 14 dias, pilha 15/20/25/30/35/40 | 3 × 8 com 25 kg de ajuda. Texto de −5. Repetir sem pilha. |
| A2 | Mesmo equipamento com 30 kg em dia leve | Ajuda acima de 30 ou alternativa de reduzir séries. Nunca baixar para 25 automaticamente. |
| A3 | 30 → 25 e 30 → 35 kg de ajuda, reps iguais | Primeiro caso melhora. Segundo não recebe recorde de carga. Testar também quando as reps mudam em direção contrária. |
| A4 | Dois exercícios assistidos com 30 → 25 → 20 kg de ajuda por três semanas | A melhora não dispara deload por queda de força. Excluir ajuda do 1RM. |
| A5 | Máquina no máximo de 40 kg, intenção de subir 5 | Resultado de 40, delta zero, motivo “último pino” e alternativa manual. |

**Casos de fronteira.** Pilha irregular, halteres disponíveis, barra mínima, zero de assistência, carga travada, degrau inexistente e transição para lastro. Em `parseStack`, limitar tamanho e iterações independentemente da quantidade de pesos únicos. Rejeitar passo nulo, não finito ou menor que a precisão suportada. Testar vírgula decimal e texto digitado parcialmente.

## KT06 — histórico, esforço e unidades

Separar nesta ordem a seleção da evidência, qualidade e esforço, meta e método, equipamento e explicação. Começar por [progression.ts](../../../app/src/domain/progression.ts), [deload.ts](../../../app/src/domain/deload.ts), [finisher.ts](../../../app/src/domain/finisher.ts) e [set-schemes.ts](../../../app/src/domain/set-schemes.ts). Atualizar a nota de progressão quando o comportamento mudar.

| Caso | Correção e teste de regressão |
|---|---|
| B1 · sessão leve | Supino 40 × 10 normal, 35 × 10 em dia leve. Base automática continua em 40. Aplicar o mesmo filtro de `light` e `deload` na referência, dias com a carga, estagnação e sugestão. O histórico exibe as duas sessões. Distinguir “última execução” de “última comparável”. |
| B2 · técnica final | 3 × 12 a 40 kg e um drop a 32, plano com quatro séries incluindo o drop. Avaliar 3 de 3 principais. Repetir conserva técnica, lado, função e descanso disponível, mas zera execução e horários. Testar também rest-pause, série principal com back-off e treino com apenas técnicas sem série válida. |
| B3 · esforço e dados antigos | Ao atingir o topo com RPE 10 sem falha planejada, manter em força, assistência e peso corporal. Não promover com `aggregated`. Testar esforço ausente, falha não programada, AMRAP planejado e RIR 0. Não interpretar AMRAP prescrito como esforço observado. |
| B4 · tempo | 3 × 30 s com 10 kg resultam em 90 s, sem 900 kg no volume de força. 10 s com 10 kg não gera 1RM. Corrigir comparadores, gráficos, recordes, exportações e mensagens. Diferenciar duração de cada repetição de série por tempo. |
| B5 · retomada | 6 kg, 3 × 12, RPE 7, 82 dias sem treino. Não aplicar 8 kg automaticamente. Mostrar a pausa e permitir confirmar, manter ou recalibrar. Definir com revisão profissional quando solicitar confirmação por interrupção, salto relativo, dor declarada e troca de equipamento. |
| B6 · redução | 6 → 5 kg por arredondamento da redução. Exibir −1 kg e −16,7% reais. Não comparar totais de reps de sessões com séries principais em quantidades incomparáveis para inferir estagnação. |

**Conservar com testes explícitos.** As fontes automática, última e do plano, carga travada, linear no teto e dupla na base, sete dias entre aumentos comuns, passo atual de 1 kg abaixo de 20 e 2,5 kg a partir de 20, centésimos e escolha manual. Testar dias 6/7, 19,99/20 kg, 1,25 kg, falta de uma série e treinamento na virada da semana. A regra semanal é uma opção do produto. Corrigir textos que prometem aumento em todo treino completo.

**Comparabilidade.** Separar histórico geral do movimento e referência específica da posição do plano, variante, equipamento, faixa e método. Não misturar automaticamente 5 × 5 de força com 3 × 12 de volume. Antes da identidade estável de KT11, usar vínculos existentes quando confiáveis e pedir confirmação em ambiguidades. Ordenar por data local, início e ID. Testar duas sessões na mesma data, histórico antigo sem horário, correção retroativa, remoção, troca de exercício e duplicatas no mesmo treino.

## KT07 — frequência, rotação e ciclos

- **C3 · frequência fixa.** Cobrir [onboarding.ts](../../../app/src/domain/onboarding.ts) e [GuidedSetup.tsx](../../../app/src/features/plan/GuidedSetup.tsx). Executar 4 objetivos × 2 locais × 5 frequências × 3 níveis. Hoje 85 de 120 combinações fixas divergem. O teste deve avaliar o plano final salvo e a prévia. Aceitar apenas frequência igual à solicitada ou alternativa explicitamente escolhida antes de salvar. Não contar dia opcional como obrigatório. Testar as mesmas respostas em rotação, onde a meta semanal independe do total de posições.
- **C1 · 5/3/1.** Em [wendler.ts](../../../app/src/domain/wendler.ts), vincular posição, plano, método e ciclo. Deload externo, treino de outro plano ou só aquecimento não avançam o ciclo. A semana 4 do método continua válida. Nomear a unidade de avanço na tela, validar as quatro ondas e o arredondamento no equipamento real. Manter a renovação da TM como decisão explícita. Conferir que prévia, início e histórico usam a mesma posição.
- **Rotação.** Preservar [ordem, repetições e descansos](../rotacao.md). Registrar política de sessão parcial, repetição livre, dia remarcado, treino dobrado, pausa, reabertura, exclusão, dia extra e reinício da rotação. Para cada caso, verificar próximo dia, presença, sequência, XP e próximo lembrete. Permitir correção sem recriar a ficha.

**Aceite.** Simular pelo menos um ciclo completo com semana leve externa, editar uma execução antiga, gerar o próximo treino e conferir que a ficha salva continua consistente. Incluir testes de interface do primeiro uso até a volta na semana seguinte.

## KT08 — métricas, saúde e desempenho

| Lote | Correção planejada | Testes |
|---|---|---|
| Força | Usar Epley apenas em séries elegíveis. Separar recorde de carga, reps, volume e 1RM estimado. Exibir origem, esforço e data. A amplitude entre fórmulas indica discordância. | `95 × 8 → 120,3 kg`, `100 × 1 → 100 kg`, acima de 12 reps sem estimativa. Excluir cardio, tempo e ajuda. Verificar primeira sessão e segundo treino do dia. |
| Volume e recuperação | Distinguir peso por halter, total e por lado. Identificar inclusão de aquecimento e peso corporal. Explicitar pesagem imputada, grupo principal, auxiliares, técnicas e janela semanal. Exibir recuperação como estimativa. | 3 × 10 × 20 → 600, por lado → 1.200. Com peso corporal habilitado, 80 kg e 30 de ajuda → 1.500 em 3 × 10. Conferir pesagem ausente, semana iniciada em sábado, domingo ou segunda e limites de faixa. |
| Calorias | Separar caminhada, corrida, bicicleta e modalidades sem distância confiável. Preservar zero de descanso e respeitar tempo medido, pausas e treino misto. Marcar kcal como estimativa e evitar dupla contagem com o relógio. | O caso de bicicleta 80 kg, 10 km em 30 min devolvia 500 kcal pela curva de corrida. Validar a origem do MET e a modalidade antes de fixar novo resultado. Não converter o exemplo de comparação da auditoria em constante universal. |
| Saúde | Revisar textos de superioridade, pressupostos de sexo ausente, hidratação ajustável, IMC e nível de força. Alinhar os limites inclusivos de ritmo de peso. Manter histórico e dados opcionais. | Para 80 kg, 180 cm, 30 anos, masculino, 20% de gordura, verificar Mifflin 1.780, Harris 1.853,6 e Katch 1.752,4. Fator 1,55 → 2.759 pela primeira. Testar ausência de dados, limites de 1% e 0,5% e regressão com pesagens insuficientes. |
| Escala | Substituir consultas repetidas em [year-review.ts](../../../app/src/domain/year-review.ts) e [workouts.ts](../../../app/src/domain/workouts.ts) por índice cronológico e melhores marcas acumuladas. Invalidar desde a edição retroativa. | Repetir o conjunto de 100/300/1.000 treinos da auditoria e comparar saídas completas com a versão corrigida antes de otimizar. Medir tempo e memória no Android. Registrar p50/p95 em execuções repetidas e orçamento aprovado para o aparelho de referência. |

Deixar documentados fórmula, unidade, população aplicável, hipóteses, fonte, data da revisão e política de arredondamento. Usar as [referências da auditoria](../../auditoria-3.43.0/README.md#saúde-e-estimativas) como ponto de partida. Encaminhar decisões de recomendação e textos de saúde para revisão profissional. Não alterar duas fórmulas na mesma mudança de linguagem sem teste que explique a diferença.

## KT14 — contrato executável entre TypeScript e Kotlin

Criar, nesta etapa, `tests/contratos/treino/` na raiz com arquivos JSON fictícios versionados, lidos tanto pelo Vitest quanto por testes JVM. Não embutir esses dados no APK. Cada caso contém versão, relógio, fuso, histórico, plano, preferências, decisão esperada e invariantes. Este exemplo documenta o formato mínimo proposto para A1.

```json
{
  "id": "A1",
  "schema": 1,
  "today": "2026-10-15",
  "timeZone": "America/Sao_Paulo",
  "mode": "assisted",
  "plan": { "sets": 3, "repMin": 8, "repMax": 12, "stepKg": 5 },
  "equipmentKg": [15, 20, 25, 30, 35, 40],
  "history": [
    { "date": "2026-10-01", "assistanceKg": 30, "reps": [12, 12, 12] }
  ],
  "expected": {
    "intent": "progress",
    "assistanceKg": 25,
    "deltaKg": -5,
    "reps": [8, 8, 8],
    "reason": "LESS_ASSISTANCE"
  }
}
```

1. Mapear resultados revisados de KT04–KT08. O [reprodutor](../../auditoria-3.43.0/reproduzir.mjs) registra os defeitos iniciais. Não copiar as saídas sem revisão. Um teste deve falhar se um leitor ignorar algum ID do conjunto.
2. Portar para Kotlin puro, com relógio e IDs injetáveis, primeiro unidades, datas locais, arredondamento, seleção de séries e equipamento. Especificar desempate e precisão em meio passo. Comparar exatamente decisões, unidades, ordem, quantidades e valores exibidos. Definir tolerância por métrica apenas para valores intermediários de ponto flutuante.
3. Portar métricas, depois progressão simples, assistência, peso corporal, técnicas, retomada, deload e ciclos. Simular 8–12 semanas, incluindo histórico importado, falta de esforço, pausa longa, troca de máquina e registros no mesmo dia. Testar a entrada em horário de verão e mudança de fuso sem deslocar datas locais gravadas.
4. Verificar propriedades gerais. A carga pertence ao equipamento, a explicação corresponde à decisão final, uma sessão excluída não promove aumento, o dia leve não aumenta a dificuldade e a isometria não gera 1RM. Separar códigos de motivo do texto localizado e testar a apresentação em português.

**Saída.** Os dois executores leem a mesma lista de casos e passam individualmente contra os resultados esperados. CI sinaliza ID, campo e diferença com dados fictícios. Mudança de regra exige versão identificável e aprovação do novo resultado.

## KT15 — ativação do motor nativo

| Ordem | Comportamento sob responsabilidade do Kotlin após aprovação |
|---|---|
| 15.1 · consultas | Tendências, volume, recordes, estatísticas, recuperação, retrospectiva, peso e metas. |
| 15.2 · sugestão | Selecionar evidência, tratar restrições e esforço, decidir estímulo, ajustar ao equipamento e explicar. Registrar versão, referência, sugestão, edição e execução real em campos distintos. |
| 15.3 · sessão | Criação, repetição, edição, aquecimento, supersets, pausa, descanso, restauração, treino livre, retroativo, encerramento automático e conclusão transacional. |
| 15.4 · calendário e recompensas | Montagem e edição de planos, rotação, presença, agenda, XP, sequência, conquistas, RPG e desafios. Garantir idempotência de eventos e reabertura. |
| 15.5 · funções auxiliares | Importação de aplicativos, backups, intercâmbio de planos, textos de IA, saúde opcional e regras dos módulos ainda usados. Conferir o inventário de telas de KT17–KT18. |

**Ativar por grupo.** Primeiro executar Kotlin apenas em comparação local, sem gravar decisões, emitir avisos ou alterar o treino. Registrar divergências por categoria sem conteúdo pessoal. Após zero diferenças inexplicadas nos cenários e no piloto, selecionar Kotlin como único resultado ativo daquele grupo. Fixar a versão da decisão durante a sessão. Não trocar de motor no meio do treino.

**Recuperação.** Com divergência, manter o motor aprovado para novas sessões e bloquear expansão. Durante a coexistência, permitir retornar ao cálculo TS corrigido se o contrato for compatível, mantendo o mesmo Room. Não aplicar duas vezes uma gravação cujo resultado ficou incerto. Após retirar TS do Android, usar versão corretiva nativa. Preservar leitura de decisões históricas e o TS que a PWA ainda exigir.
