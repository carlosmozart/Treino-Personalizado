# Guia de interface — Meu Treino

Este documento é a referência visual e editorial para qualquer tela, texto, ilustração ou fluxo
novo. Antes de criar conteúdo, use estas regras; se uma proposta as contrariar, adapte a proposta
em vez de criar uma nova linguagem visual.

## Personalidade

O app é um companheiro de treino pessoal: direto, acolhedor, energético e sem promessas médicas.
Ele ajuda a registrar e manter consistência; não julga o usuário nem usa culpa como motivação.
Escreva em português brasileiro, em frases curtas e claras. Prefira verbos de ação: “Salvar”,
“Continuar”, “Ver progresso”, “Trocar exercício”.

## Tema e cores

O app tem tema escuro (padrão, fundo preto) e claro, seis cores de destaque e temas de época
(Halloween e Natal). Por isso, os componentes usam os nomes das cores, nunca o código delas. Os
valores ficam em `app/src/index.css`; as cores de destaque, em `app/src/ui/theme.ts`.

| Papel | Nome | Uso |
| --- | --- | --- |
| Fundo | `page` | fundo da tela |
| Cartão | `surface` | cartões e janelas |
| Sobre o cartão | `surface-2` | botões secundários, campos, blocos dentro do cartão |
| Borda | `line` | bordas sutis |
| Texto primário | `ink` | títulos e valores importantes |
| Texto secundário | `muted` | explicações |
| Metadados | `faint` | datas, legendas, rodapés |
| Ação principal | `primary` | salvar, começar, confirmar (muda com a cor de destaque) |
| Sucesso | `success` | concluído, dados positivos |
| Atenção | `warning` | avisos |
| Destrutivo | `danger` | apagar, risco de perda |
| Informação | `info` | dicas e links |

- Todo texto tem contraste mínimo de 4,5 em todos os temas; `app/src/ui/contrast.test.ts` confere
  `ink`, `muted` e `faint`. Cor nova passa por esse teste.
- Não use vermelho para estados comuns, nem verde como única forma de comunicar sucesso. Qualquer
  estado relevante precisa de texto ou ícone além da cor.

## Componentes

- Cartões: cantos `rounded-2xl`, borda `line`, respiro interno de 16 px.
- Botão principal: fundo `primary`, texto branco, rótulo com verbo. Um único por área.
- Botão secundário: fundo `surface-2`. Ações destrutivas usam `danger` e pedem confirmação quando
  removem dados.
- Quando a escolha é da pessoa (privacidade, por exemplo), os dois botões têm o mesmo destaque.
- Campos: fundo `surface-2`, rótulo acima, texto de 16 px ou mais. Campos numéricos usam o
  `inputMode` adequado.
- Barras de baixo (descanso, cronômetro, avisos): posição só por `ui/bottom-bar.ts`. Uma de cada vez:
  o aviso espera o descanso acabar.
- Com texto grande, o botão cresce ou desce para outra linha (`min-h-*`, `flex-wrap`); não corte nem
  aperte o rótulo. Altura fixa só para rótulo de uma palavra.
- Janelas: `ui/Sheet.tsx`, com título explícito e saída visível. Diga o efeito irreversível antes da
  confirmação.

## Hierarquia e conteúdo

1. Mostre primeiro a ação de hoje ou o dado que exige decisão.
2. Depois, a informação que ajuda a executar a ação.
3. Por último, histórico, detalhes e explicações, recolhidos quando são contas ou ressalvas.

Onde cada coisa fica (KT09):

- **Treino:** título numa linha só dele; pausar, opções e concluir abaixo. Ajustes, um exercício por
  vez e trocar ficam em "Opções do treino". Ao marcar uma série, a próxima aparece acima do descanso.
- **Início:** treino em andamento primeiro. Sem plano: modelo, montar plano ou treinar agora. Os dados
  pessoais só são pedidos depois do primeiro plano ou treino, e são opcionais.
- **Perfil:** dados, saúde, treino, aparência, backup, modo RPG, temas de época e Sobre. Atalhos e
  busca no topo.
- **Progresso:** a evolução do exercício vem primeiro: última vez contra a anterior, recorde e próxima
  vez. O recorde diz o que é melhor ali: maior carga, menor ajuda, maior tempo ou mais repetições.

Números de treino devem trazer unidade (`kg`, `min`, `ml`, `km`, `XP`). Não mostre precisão falsa:
use estimativas com `~` e o texto “estimado”. Para saúde, evite diagnóstico e inclua orientação
para profissional quando houver risco ou limitação.

## Feedback e acessibilidade

- Ações que salvam, concluem ou falham mostram feedback breve em toast.
- Preserve `aria-label` em ícones e botões sem texto.
- Áreas de toque devem ter pelo menos 44 × 44 px (`h-11`). Exceção: os sete dias da semana, com 44 px
  só de altura.
- Gesto de deslizar ou arrastar sempre tem um botão que faz o mesmo.
- Cronômetros não anunciam cada segundo ao leitor de tela: só a mudança de fase e o fim.
- Textos de 12 px ou mais (`text-xs`). A exceção é o calendário do histórico, com sete colunas.
- As telas precisam funcionar em 320 e 360 px de largura e com o texto "Bem maior", com e sem
  decoração de época. `app/e2e/usabilidade.spec.ts` confere alvos, cortes e sobreposição.
- Não dependa de hover; o fluxo principal deve funcionar por toque.
- Truncamento de nomes precisa oferecer acesso ao conteúdo completo por tooltip, modal ou detalhe.

## Ícones e imagens

O ícone do app representa uma pessoa levantando halter, sobre círculo azul. Novos visuais devem
manter o estilo de ilustração simples, cores azul-marinho, azul, verde-lima e pele quente. Evite
fotografia, texto dentro de imagens e efeitos realistas que destoem do ícone.

Para Android, use fonte PNG quadrada de no mínimo 1024 × 1024 e mantenha área de respiro para o
recorte adaptativo. Para telas internas, prefira ícones simples já usados no app a ilustrações
decorativas.

As capturas do README saem de `npm run screenshots`, em `app/`, depois de `npm run build`.

## Checklist para novo conteúdo

- O texto usa português brasileiro simples e um verbo claro?
- A ação principal está evidente e há no máximo uma por bloco?
- O estado continua compreensível sem cor, hover ou internet?
- Há confirmação antes de perda de dados?
- Medidas, estimativas e limitações estão explicadas honestamente?
- O componente respeita os tokens e padrões deste guia?
