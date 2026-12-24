# Progressão automática de carga (M10–M12)

Esta nota descreve as regras originais. Consultar os [casos de regressão e critérios para o motor Kotlin](migracao-kotlin/motor.md)
antes de alterar a implementação. A direção da carga (KT05) já está corrigida; histórico e esforço (KT06) ainda não.

Nota de projeto escrita antes do código (prática P9). A regra mora em
`app/src/domain/progression.ts`, é uma função pura e nada é gravado: a sugestão é recalculada a
partir do histórico toda vez que um treino começa.

## Entrada

- O exercício do plano: séries, repetições-alvo (`reps`), faixa opcional (`repMin`–`repMax`),
  incremento opcional (`increment`, em kg) e carga do plano.
- As sessões anteriores do exercício, pelo nome normalizado. Só contam as séries de trabalho
  (aquecimento fica de fora, como no volume e nos recordes).

Sem faixa, a faixa é `reps`–`reps`: quem não mexe no plano continua com o que tinha, e a progressão
passa a valer com o número de repetições que já estava lá.

## Progressão dupla (padrão)

Olha a última sessão **comparável** (`comparableSessions`, KT06). Ficam fora da base o dia leve, o
deload, as séries por tempo e a sessão que só tem técnica do fim ou back-off; o histórico continua
mostrando todas. As sessões saem por data, início e id. Se o mesmo exercício está no plano em faixas
que não se encostam (5 × 5 e 8–12) ou em 5/3/1 e séries comuns, cada posição usa o próprio registro
(vínculo Y26); sem nenhum registro dela, mantém a última carga e pede para conferir. A carga de referência é a da última série de trabalho (a mesma que o treino
já usava para pré-preencher), e contam as séries feitas com essa carga.

1. **Sem histórico:** carga do plano. Sem aviso.
2. **Exercício sem carga** (carga 0, peso do corpo): sem sugestão de carga.
3. **Registro antigo** (`aggregated`, reconstruído de "3x10 · 40kg"): repete a carga, avisa que a
   base é um registro antigo. Nunca sobe a partir dele.
4. **Séries a menos que o plano:** mantém a carga. "Mantém 40 kg: 2 de 3 séries na última vez."
   Série não feita nunca sobe carga. Drop-set e rest-pause do plano não entram nessa conta: com 4
   séries sendo 1 drop, são 3 de 3. A técnica que faltou é dita à parte, sem segurar a carga.
5. **Todas as séries no topo da faixa** com a carga de referência: sobe um incremento e volta as
   repetições para o início da faixa. "+2,5 kg: 12 reps nas 3 séries."
   **No máximo uma subida por semana** (01/11/2026, reclamação de usuários): a carga só sobe se
   estiver em uso há pelo menos 7 dias (`MIN_DAYS_BETWEEN_UPS`), contados da primeira sessão
   seguida com ela. Antes disso mantém e diz quando sobe: "Mantém 40 kg: 12 reps em todas, mas essa
   carga é de 3 dias atrás. Sobe a partir de 12/10 (no máximo uma vez por semana)."
   **Falha e esforço (S5, Y23, Y34):** no topo, mas com alguma série até a falha ou com RPE 10
   (RIR 0) anotado, mantém. "Mantém 40 kg: chegou a 12 reps, mas sem reserva (RIR 0)." A falha
   pedida pelo plano ("Última série até a falha", `amrap`) não segura: é o objetivo da série. Vale
   igual para carga, ajuda e peso do corpo, assim como o registro antigo do caso 3. Com o
   esforço anotado em todas as séries e todas com RPE 7 ou menos (RIR 3 ou mais), sobe dois
   incrementos: "+5 kg: 12 reps nas 3 séries e ainda sobravam 3 ou mais (RIR 3+)." O limite de uma
   subida por semana continua valendo.
6. **Senão:** mantém a carga e mira o topo. "Mantém 40 kg: busque 12 reps em todas (última:
   12 · 10 · 9)."
7. **Estagnação:** se as **3 últimas** sessões tiveram a mesma carga de referência, nenhuma subiu
   (caso 5 não aconteceu), o total de repetições não cresceu em relação à primeira das três **e a
   última teve alguma série abaixo do começo da faixa**, sugere deload de ~10%, arredondado para
   baixo no incremento (ou o pino abaixo). Ficar dentro da faixa (10 · 9 · 8 em 8–12) não é estagnar: como o treino
   abre no começo da faixa, quem só marca as séries ficaria "parado" e levaria um deload falso. O texto traz a
   redução de verdade: "−5 kg (−12,5%): 3 treinos sem evoluir com 40 kg." Na sessão seguinte ao deload a carga é outra, então a contagem recomeça.
   As três sessões precisam ter a mesma quantidade de séries com a carga.

## Volta depois de uma pausa (KT06)

Com 28 dias ou mais sem o exercício (`RETURN_DAYS`; o dia leve conta como ter treinado), nada muda
sozinho: abre na carga de antes, o cartão diz quantos dias foram e oferece manter, ir um passo mais
leve (uns 10%) ou subir um passo, este só se a última vez pedia. No peso do corpo, só avisa.

**Falta revisão profissional:** os 28 dias são um valor provisório, de cautela. Limite de salto
relativo, dor declarada e troca de equipamento ainda não têm regra.

## Séries por tempo (KT06)

Segundos não são repetições: não somam volume em kg nem geram 1RM ou recorde por repetição. A melhor
série é a mais longa, e a carga desempata. Segurar cada repetição (`repHold`) é outra coisa: a série
continua contada em repetições.

## Repetições pré-preenchidas

Sempre o **começo da faixa** (`repMin`): 8 numa faixa de 8 a 12, também sem histórico e nas fontes
"última vez" e "do plano". O topo (`repMax`) é a meta, dita no motivo ("busque 12 reps em todas"),
e a pessoa digita o que fez. Antes (até a 3.19) mantinha e deload abriam no topo: quem só marcava
as séries registrava o topo em todas e a carga subia no treino seguinte. Sem faixa: `reps`. Na
progressão linear, as reps fixas do plano (o topo).

## Incremento

`increment` do exercício; sem ele (**Auto**, `incrementFor`), **1 kg abaixo de 20 kg e 2,5 kg a
partir daí**: um halter de 6 kg sobe para 7, não para 8,5. Opções: Auto, 1, 1,25, 2,5, 5 e 10 kg ou outro
valor digitado (até 50). O passo é do exercício (`settings.exerciseSteps`, `load-step.ts`, Y63): vale em
todos os planos, vem antes do `increment` do plano e é o passo dos botões de carga do treino. A carga
sugerida nunca fica abaixo de 0 e é arredondada para o incremento (deload) ou para 0,01 kg: com
1,25 kg, 40 sobe para 41,25 (em décimos daria 41,3, carga que não se monta). O deload que chegaria
a 0 kg (carga igual ou menor que um incremento) não acontece: mantém a carga e explica.
Casos-limite cobertos em `app/src/domain/edge-cases.test.ts` (M27).

## Direção da carga e equipamento (KT05)

`load.ts` traduz "mais difícil" e "mais leve" no peso que existe, e o texto sai do peso final. No
assistido os quilos são ajuda: evoluir tira ("−5 kg de ajuda"), o dia leve, o drop-set, o back-off e o
aquecimento põem. Com pilha ou halteres da pessoa, subir é o próximo degrau, mesmo que salte mais que
o incremento. No último degrau, mantém e oferece repetições: "Mantém 40 kg: 12 reps nas 3 séries, e já
é o último pino da máquina. Para seguir evoluindo, tente 13 reps."
Se a máquina de hoje não tem a carga do último treino, vale o peso mais perto que existe, e o texto diz
a troca ("De 60 kg para 51 kg, o peso mais perto que existe"). O drop-set copiado segue a mesma regra.
Estes casos rodam também no motor em Kotlin: `tests/contratos/treino/`.

## Progressão linear (M10)

Opção por plano (`plan.progression = 'linear'`, no painel Planos). A faixa some: as repetições do
plano (o topo da faixa, ou `reps`) valem para subir e continuam as mesmas depois da subida. Todas as
séries planejadas nessas repetições pedem o incremento no treino seguinte, respeitando a semana entre
subidas; faltou repetição, mantém.
Falha, registro antigo e estagnação seguem as mesmas regras da dupla. Ausente = dupla.

## Peso do corpo (M30)

Exercícios reconhecidos pelo nome como peso do corpo (flexão, barra fixa, mergulho, abdominal,
prancha…; máquinas e polias de mesmo nome ficam de fora) e feitos com carga 0 progridem nas
repetições: todas as séries no alvo pedem uma repetição a mais; chegar lá na falha mantém. O alvo
é o topo da faixa ou, se já faz mais, o menor número de repetições da última vez.

## Carga ao abrir o treino (M13)

Configuração `loadSource`: `auto` (esta progressão), `last` (carga da última sessão e o começo da
faixa, sem aviso) ou `plan` (carga do plano e o começo da faixa). Ausente, vale a antiga
`autoProgression` (falsa = `last`). Um aviso único (`hintsSeen.progressao`) explica a sugestão no
primeiro treino em que ela aparece.
