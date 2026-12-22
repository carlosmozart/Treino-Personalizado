# Quanto sugerir no próximo treino?

Auditoria 3.43.0 · [Relatório e prioridades](README.md) · [Cenários executáveis](reproduzir.mjs)

O principal risco está na transformação da sugestão em séries reais. A regra de progressão acerta a direção em alguns casos nos quais o ajuste ao equipamento, o resumo e os recordes dão respostas incompatíveis. A correção precisa atravessar o fluxo completo.

## Como a versão atual decide

1. [session-start.ts](../../app/src/domain/session-start.ts#L39) identifica o exercício pelo nome normalizado, encontra o histórico e escolhe a fonte de carga. Há caminhos próprios para 5/3/1, carga travada e deload.
2. [progression.ts](../../app/src/domain/progression.ts#L162) usa a última carga de referência. Na progressão dupla abre na base da faixa e sobe quando todas as séries elegíveis atingem o teto. Na linear abre no teto. A carga comum sobe após sete dias desde a primeira sessão consecutiva naquele peso. Isso permite subir após uma única exposição.
3. Sem configuração, o passo é 1 kg abaixo de 20 kg e 2,5 kg a partir de 20. RPE é a percepção de esforço e RIR indica quantas repetições ainda seriam possíveis. No caminho comum, RPE 10 ou falha não programada segura a carga. Todas as séries com RPE até 7 podem dobrar o passo.
4. O app ajusta o resultado à pilha ou aos halteres, aplica técnicas finais, aquecimento e séries reduzidas. O usuário ainda pode editar a sessão.
5. [session-finish.ts](../../app/src/domain/session-finish.ts#L63) grava apenas o que foi marcado. [actions.ts](../../app/src/domain/actions.ts#L36) atualiza histórico, recordes e presença. Resumo, gráficos e retrospectiva voltam a calcular indicadores.

**Preservar** a explicação, a edição manual, a distinção entre aquecimento e trabalho, o começo da faixa, a marca de treino leve e o vínculo com a posição do exercício no plano. Já existem dados suficientes para corrigir boa parte dos desvios.

## Casos reproduzidos

Cada linha usa entradas sintéticas. O script exerce as funções reais e, para a falha de gravação, um repositório simulado. Os critérios de aceite são propostas de produto.

| Caso | Resultado atual | Critério de aceite |
|---|---|---|
| A1 · Gravitron, 3 × 12, ajuda de 30 kg, passo de 5, após 14 dias | Sem pilha pede 25. Com pilha de 15 a 40 pede **35** e explica “−5 kg de ajuda”. | Entregar 25 nos dois caminhos. A explicação tem que sair do peso final. |
| A2 · O mesmo exercício em “treino mais leve” | A ajuda diminui de 30 para 25. O exercício fica mais difícil. | Aumentar assistência ou oferecer menos séries. Se não existir pino viável, manter e explicar. |
| A3 · Mesmas repetições com 30 → 25 de assistência | `compareWithLast` indica queda. Com 30 → 35, `recordKinds` premia recorde de carga. | Aplicar a mesma direção em série, resumo, histórico, conquistas e retrospectiva. Separar “menos ajuda” de “mais peso”. |
| A4 · Dois exercícios assistidos em três semanas, ajuda de 30 → 25 → 20 | O app sugere deload porque interpreta a ajuda decrescente como perda de força em 2 de 2 exercícios. | Nunca computar 1RM dos kg de assistência. Excluir da heurística até existir comparação específica. |
| A5 · Máquina no último pino, 40 kg | A sessão permanece em 40 e anuncia +5 kg. | Manter, nomear o limite e oferecer uma meta de repetições que a pessoa possa aceitar. |
| B1 · Supino normal 40 kg × 10, depois dia leve 35 kg × 10 | Na fonte automática, a próxima sessão usa 35. | Usar o treino normal de 40 como referência. A sessão leve continua visível no histórico. |
| B2 · 3 séries normais de 12 a 40 kg e uma quarta em drop a 32 kg, todas cumpridas | Exibe “3 de 4 séries” e bloqueia a subida. Ao repetir o treino a quarta série perde a marca de drop. | Comparar 3 de 3 principais e avaliar o cumprimento da técnica à parte. Preservar a função de cada série ao repetir, removendo só resultados e horários. |
| B3 · RPE 10 sem marca explícita de falha | Supino mantém. Barra fixa vai a 13 reps e assistida reduz ajuda para 25. Um histórico agregado produz a mesma divergência. | Aplicar qualidade dos dados e esforço antes da ramificação por modalidade. Documentar exceções de séries AMRAP. |
| B4 · Isometria com carga | 3 × 30 s com 10 kg soma 900 ao volume em kg. 10 s a 10 kg produz 1RM de 13,3 kg. | Segundos continuam segundos. Não somar kg·s a kg × repetições. Não calcular 1RM a partir de tempo. |
| B5 · Rosca, 6 kg, 3 × 12 com RPE 7, volta após 82 dias | Sugere 8 kg, salto de **33,3%**, por conta da série antiga. | Apresentar o tempo sem treinar, confirmar referência atual e bloquear salto duplo automático na retomada. |
| B6 · Três sessões de 3 × 7 a 6 kg, mínimo 8 | Deload para 5 kg, redução real de 16,7% rotulada como 10%. | Mostrar “6 → 5 kg (−16,7%), arredondado ao equipamento”. Separar intenção e resultado. |
| C1 · 5/3/1 e um treino marcado como deload externo | Esse registro já leva à semana 2. | Vincular avanço a uma sessão válida daquele ciclo. Distinguir a semana 4 do método de uma semana leve avulsa. |
| C2 · Compartilhar sem cargas, máxima de treino (TM) de 100 kg | O JSON zera `weight`, conserva `tm` e o importador abre séries de **65, 75 e 85 kg**. A pilha também some na leitura. | Remover TM e referências pessoais quando o usuário desmarca cargas. Pedir uma TM do destinatário antes de gerar séries. Explicitar o que é específico do equipamento. |
| C3 · Plano fixo | Em **85 de 120** combinações, os dias obrigatórios diferem da resposta. Em casa com dois dias gera o modelo de três. | Gerar o número pedido, escolher os dias ou explicar a alternativa e obter aceite. Validar a semana resultante antes de salvar. |
| C4 · Escolher “PPL do app original” | A tela informa que as cargas começam zeradas. O supino declinado de segunda começa em **40 kg** no primeiro uso. | Zerar o modelo público ou oferecer explicitamente dados de demonstração separados. Não converter exemplos em recomendação individual. |

### Onde corrigir primeiro

- **A1–A5** · [Ajuste ao equipamento](../../app/src/domain/session-start.ts#L84), [modo leve](../../app/src/domain/session-start.ts#L180), [comparação por série](../../app/src/domain/set-compare.ts#L16), [resumo](../../app/src/domain/workouts.ts#L246), [recordes](../../app/src/domain/strength.ts#L63) e [deload sugerido](../../app/src/domain/deload-suggest.ts#L30). `kind: 'up'` descreve melhora, mas hoje também escolhe o pino numericamente superior. Para assistência, os sentidos são opostos. Rever também aquecimento, drop e back-off definidos por porcentagem da ajuda.
- **B1–B3** · [Filtro de histórico](../../app/src/domain/deload.ts#L15) exclui `light` e `deload`. A sugestão volta aos dados completos e filtra somente `deload`. [Técnicas finais](../../app/src/domain/finisher.ts#L46) já distinguem séries normais. O denominador de [progression.ts](../../app/src/domain/progression.ts#L180) ignora essa distinção. A referência pode inclusive voltar a todas as séries se só sobraram técnicas. [Repetir](../../app/src/domain/session-start.ts#L300) reconstrói a série com poucos campos.
- **B4–B6** · [Volume](../../app/src/domain/workouts.ts#L76), [melhor estimativa](../../app/src/domain/strength.ts#L44) e [regras de subida e redução](../../app/src/domain/progression.ts#L195). Tempo usa o mesmo campo numérico de reps. O arredondamento para baixo amplifica reduções com pouco peso. As três sessões de estagnação podem ter quantidades diferentes de séries. Comparar conjuntos equivalentes antes de inferir queda.
- **C1–C4** · [Método 5/3/1](../../app/src/domain/wendler.ts#L20), [exportar e ler planos](../../app/src/domain/plan-share.ts#L14), [recomendação](../../app/src/domain/onboarding.ts#L22), [uso do modelo](../../app/src/features/plan/GuidedSetup.tsx#L51), [instrução exibida](../../app/src/features/plan/TemplateSheet.tsx#L22). A matriz usa 4 objetivos × 2 locais × 5 frequências × 3 níveis. Cada combinação tem o mesmo peso. O modo flexível já define uma meta de frequência independente da rotação. O percentual de divergência não estima a frequência entre clientes.

## Evolução, volume e periodização

**Força estimada.** A implementação de Epley usa `carga × (1 + reps / 30)` para 2 a 12 repetições, a própria carga em uma repetição e nenhum valor acima de 12. Assim, 95 × 8 rende 120,3 kg estimados, enquanto 100 × 1 vale 100 kg registrados. A série única pode ter sido submáxima. Dizer “melhor estimativa” e mostrar série de origem, data e esforço. A amplitude de sete fórmulas representa discordância entre fórmulas, sem probabilidade de cobertura. A [pesquisa sobre predição por repetições](https://pubmed.ncbi.nlm.nih.gov/33541232/) explica por que execução e contexto importam.

**Comparabilidade.** Separar recorde de carga, melhor desempenho em reps iguais, recorde de volume e 1RM estimado. Uma carga maior com menos reps pode ganhar na comparação do resumo e perder na comparação da série. [set-records.ts](../../app/src/domain/set-records.ts#L36) aceita uma sessão anterior no mesmo dia, [strength.ts](../../app/src/domain/strength.ts#L65) usa apenas dias anteriores. Definir uma ordenação comum por data local, início e identificador. Preservar a marca conquistada e recalcular a série histórica com critérios visíveis após edições.

**Identidade.** O nome normalizado mistura, por exemplo, o supino de força 5 × 5 com o de volume 3 × 12. A mesma máquina pode ter outra escala de resistência. Usar identidade estável para movimento, variante e equipamento. Manter uma referência de progressão por posição do plano, faixa e método. Permitir compartilhar o histórico entre posições de forma explícita. Na migração, sugerir a associação por nome e deixar ambiguidades pendentes, sem apagar histórico.

**Volume.** No padrão, 3 × 10 × 20 = 600 kg de volume externo, ou 1.200 com o campo por lado. Explicar se o peso informado representa cada halter ou o total. Com a opção de peso corporal, 80 kg menos 30 de assistência em 3 × 10 gera 1.500 kg estimados, enquanto o padrão sem peso corporal gera zero. Explicar a base em gráficos e separar volume de recorde da visualização configurável. Evitar recalcular sessões antigas com a primeira pesagem futura sem sinalizar imputação. [workouts.ts](../../app/src/domain/workouts.ts#L51)

**Séries semanais e recuperação.** [weekly-sets.ts](../../app/src/domain/weekly-sets.ts) soma séries de trabalho do grupo principal, inclusive técnicas. [recovery.ts](../../app/src/domain/recovery.ts) atribui frações aos auxiliares, adota 36–72 horas de referência e decaimento linear. Manter os dois indicadores separados e identificados como estimativas. Exibir “12 séries diretas nos últimos 7 dias” ou “na semana” conforme a janela real. Substituir certezas de recuperação por histórico recente, esforço e relato da pessoa. A [síntese do ACSM de 2026](https://pubmed.ncbi.nlm.nih.gov/41843416/) encontrou benefício de maior volume para hipertrofia em adultos saudáveis. Isso não valida cada limite por músculo, uma contagem universal de drops ou um horário individual de recuperação.

**Ritmo de progressão.** O mínimo de sete dias é uma escolha do produto. A referência histórica de [progressão do ACSM de 2009](https://pubmed.ncbi.nlm.nih.gov/19204579/) discutia aumentos de 2–10% em condições específicas de desempenho acima da meta. Não transformar a faixa em regra universal. Usá-la como contexto para testar a magnitude dos saltos e revisar os padrões com profissional de educação física. Uma sessão antiga e um salto de dois degraus exigem mais evidência. Para descontinuidade, falha, dor relatada ou mudança de equipamento, oferecer manter, reduzir ou recalibrar com justificativa. Evitar prometer que o check-in mede prontidão clínica.

**5/3/1 e rotação.** As semanas usam 65/75/85%, 70/80/90%, 75/85/95% e 40/50/60% da TM. O cálculo avança por exposição de mesmo nome, inclusive sessão parcial ou de outro plano. O número do ciclo não aumenta sozinho a TM. Tornar explícito se a unidade é sessão ou semana, registrar a decisão de renovar a TM e aplicar os pesos montáveis também nesse caminho. A [rotação](../../app/src/domain/rotation.ts#L88) trata repetições e descansos a partir do histórico. Treinos parciais também podem avançá-la. Definir o comportamento ao fazer só aquecimento, repetir um treino livre, lançar no passado, desfazer ou editar o plano. Um usuário deve conseguir corrigir o próximo dia sem recriar a ficha.

## Contrato proposto para o motor

| Etapa | Saída verificável |
|---|---|
| Identificar | Movimento e variação, posição do plano, unidade, equipamento, modo de execução e método. Tipos distintos para força, assistência, peso corporal, tempo e cardio. |
| Selecionar evidência | Sessões comparáveis ordenadas, datas, quantidade de séries principais e motivo de cada exclusão. |
| Avaliar | Cumprimento do alvo, esforço, origem agregada, interrupção, sessão leve, preferência do usuário e exercício travado. |
| Decidir | Manter, aumentar estímulo, reduzir estímulo ou solicitar confirmação. Carga, assistência, reps e segundos têm direções próprias. |
| Resolver equipamento | Aplicar limite e passo possíveis. Se o resultado não mudar, a decisão visível passa a manutenção. |
| Explicar e registrar | Gerar texto e números do mesmo resultado. Guardar versão da regra, referência usada, sugestão aceita ou editada e execução real. |
| Exibir | Reaproveitar comparadores em resumo, gráfico, recordes, desafios e deload. Separar progresso do desempenho de XP por presença. |

**Exemplo de mensagem.** “Você fez 3 × 12 com 30 kg de ajuda em 01/10. Hoje, tente 3 × 8 com 25 kg de ajuda. A máquina tem passos de 5 kg.” Ações visíveis de manter 30 kg ou ajustar. Se a máquina só tiver 30 e 35, explicar que o próximo passo de redução não está disponível.

**Antes de ativar uma nova regra**, rodar históricos sintéticos de 8 a 12 semanas e comparar decisões antiga e nova em modo de simulação. Incluir retorno, mudança de aparelho, duas sessões no dia, alternância de faixa, erro corrigido, exercício trocado e deload. Fixar invariantes em testes de propriedades. Um treino leve nunca aumenta a dificuldade, toda carga cabe no equipamento, o texto reflete o delta real, uma sessão de tempo nunca gera 1RM e uma sessão excluída nunca dispara uma progressão. Validar os critérios com um profissional antes de apresentar o recurso como orientação personalizada.
