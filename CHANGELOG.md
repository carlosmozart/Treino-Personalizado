# Changelog — Treino Personalizado

Todas as mudanças relevantes do app ficam registradas aqui. Ao lançar uma nova versão:
1. Suba o número em `APP_VERSION` (dentro do `<script>` do `index.html`, exibido no rodapé)
2. Suba o número em `CACHE_NAME` no `sw.js` (ex: `treino-cache-v3`) — isso força o Chrome a
   atualizar o app instalado
3. Adicione uma entrada aqui, nesse formato

## [3.43.0] - 2026-12-18

- Relógio pelo Health Connect (só no app do Android, desligado até você ligar em Perfil › Relógio): o sono da noite, os passos de hoje e os batimentos no Início, o sono já marcado no check-in e a média e a máxima dos batimentos de cada treino no histórico. Funciona com o Redmi Watch e a Mi Band pelo Mi Fitness, com o Galaxy Watch pelo Samsung Health e com outros relógios que gravam no Health Connect. Os dados ficam só no celular.
- Quem grava a musculação no relógio e anota as séries no fim tem os batimentos do treino inteiro, pelo horário que o relógio gravou. Corrida, caminhada, elíptico e outras atividades do relógio aparecem no Início para registrar com um toque, e o cartão do relógio mostra o sono, os passos (com a sua média) e o último batimento lado a lado, o que o relógio gravou hoje e um aviso quando ele para de sincronizar. E cada treino terminado pode ir para o Health Connect (aparece no Google Fit e no Samsung Health).
- Sono e passos no Progresso: o sono de cada noite e os passos de cada dia das últimas 4 semanas, com as médias, e o volume do treino depois de noites curtas e de noites boas, comparado ao normal de cada treino.
- Séries novas no plano: back-off (uma série principal e as outras numa porcentagem dela), até a falha nas séries que você escolher e segurar cada repetição alguns segundos, com um guia no treino. Na evolução do exercício, a faixa do 1RM estimado entre sete fórmulas.
- Halteres que você tem (Perfil › Treino › Carga e progressão): a progressão, os botões de halter mais leve ou mais pesado e o back-off andam só nos halteres que existem.
- Mais treinos numa data: na folha de hoje ou de um dia que vem, junte até 3 treinos do plano só naquele dia. Na faixa da semana, atividade e recuperação ganharam pontos de cores diferentes.
- Tela do treino mais limpa: abre sempre no primeiro exercício, volta ao mesmo exercício vindo de outra aba e o cabeçalho encolhe ao rolar. Na lista de treinos, os dias de descanso viram uma linha.
- Menores: quando o descanso acaba, a barra mostra há quanto tempo ele passou; a prévia do treino mostra a figura de cada exercício; a busca acha os exercícios de um braço ou uma perna; ao pesar, as últimas pesagens; liga/desliga em forma de pílula; números grandes com ponto (11.250).
- O conteúdo não passa mais por baixo do relógio e dos ícones da barra de status ao rolar (Android 15 ou mais novo).
- Correção: salvar o backup fechava o app para quem tem histórico grande. Agora salva normalmente (vale também para exportar o plano, a planilha e as fotos).

## [3.42.0] - 2026-12-12

- Registrar falta: no cartão de hoje, "Hoje não vou treinar: registrar falta", e no dia da semana (também nos que ainda vêm, como um feriado), com o motivo: doente, feriado, viajando, lesão, trabalho ou outro. A falta não quebra a sequência e o lembrete de treino não toca.
- O plano aprende com o treino: no resumo, "Diferente do plano" lista o que saiu diferente (séries, repetições, tempo, troca de exercício, o que ficou de fora). Marque o que deve ficar assim e toque em "Levar ao plano"; nada muda sozinho.
- Recuperação por músculo: um cartão novo no Progresso mostra quanto cada grupo já se recuperou e quando fica pronto, pelo que você treinou e há quantas horas. Se um músculo do treino de hoje ainda se recupera, o Início avisa. É uma estimativa, para orientar.
- Equilíbrio entre exercícios: outro cartão do Progresso compara supino com remada, agachamento com terra e supino com desenvolvimento, e aponta o lado que ficou para trás.
- 5/3/1 no plano: ligue no exercício, com a carga máxima de treino (TM) sugerida pelo seu histórico. O treino abre com as séries da semana do ciclo (5/5/5+, 3/3/3+, 5/3/1+ e deload), e a última vai até onde der. Depois de um ciclo, o app oferece subir a TM.
- Dois treinos no mesmo dia: "Segundo treino no mesmo dia" no lápis do dia do plano, e "Fazer mais um treino hoje" no Início depois do treino feito. Cada um fica separado no histórico.
- Juntar treinos: com o treino aberto, "Trocar ou cancelar treino" junta outro dia do plano, ou de outro plano, no fim (por exemplo, o de abdômen). Cada exercício continua ligado ao seu dia.
- Plano em PDF, com a figura de cada exercício, para imprimir ou mandar (Plano → Planos). Ao importar um plano de arquivo, dá para juntar com o seu em vez de criar outro.
- No exercício do plano: pausa própria entre os exercícios do superset; "Última série até a falha" (sem segurar a progressão); e a observação do treino inteiro no lápis do dia, mostrada no topo quando o treino começa.
- Progressão pela reserva: com o esforço anotado, série sem reserva (RIR 0) segura a carga, como a falha, e reserva de sobra (RIR 3 ou mais) sobe dois degraus.
- Rampa de aquecimento própria (Perfil → Carga e progressão), imagem do treino com todas as séries, medidas no Início, exercícios principais fixados na evolução, duplicar exercício na Biblioteca e "+ Registrar treino neste dia" no calendário do Histórico.

## [3.41.0] - 2026-12-06

- Fotos de progresso: em Progresso → Metas, tire uma foto ou escolha da galeria (frente, lado ou costas), veja por data e compare duas lado a lado ou deslizando, com o mesmo zoom nas duas. As fotos ficam só no celular; dá para compartilhar a comparação.
- Importar do Strong e do Hevy: Perfil → Dados e backup → "Importar treinos do Strong ou do Hevy" lê o CSV exportado por esses apps, mostra uma prévia (quantos treinos, de quando, quais exercícios foram reconhecidos) e traz o histórico com os nomes da nossa biblioteca. Importar o mesmo arquivo de novo não duplica.
- Registrar treino passado digitando: na aba "Digitando", escreva um exercício por linha ("Supino reto 3x10 60", "Barra fixa 3x8", "Prancha 3x45s", "Esteira 20min 3km"). O app mostra o que entendeu de cada linha antes de salvar e diz o que falta quando não entende. Funciona sem plano.
- Histórico em calendário: em Progresso → Histórico, escolha Lista ou Calendário. Cada dia mostra o treino e o volume; tocar mostra o treino do dia.
- Organizar o Início: no fim da tela, escolha quais cartões aparecem e em que ordem. O cartão "Feito hoje" mostra cada treino do dia, e tocar abre o resumo.
- Busca nos ajustes: o campo no topo do Perfil acha qualquer ajuste pelo nome ou por outras palavras e leva até ele.
- Drop-set no plano: um exercício pode terminar com drop-set ou rest-pause nas últimas séries, e o treino já abre com elas marcadas.
- Natal: sacudir o celular faz nevar dentro de um globo de neve (dá para desligar em Perfil → Aparência).
- A tela pode apagar depois de 15 minutos sem mexer no treino, mesmo com "Manter a tela ligada"; no descanso ela continua acesa.
- Menores: filtro da Biblioteca com vários equipamentos de uma vez; semana começando no sábado; a evolução do exercício lembra o que você escolheu; para quem começa agora, o treino vai ao próximo exercício quando o descanso da última série acaba.

## [3.40.0] - 2026-12-01

- Novidades de todas as versões puladas: quem atualiza depois de várias versões vê as novidades de cada uma (as principais, até 5, agrupadas por versão). Perfil → Sobre → Novidades mostra as últimas quatro versões inteiras. Corrige também as novidades da 3.39.1, que não apareciam para quem estava na 3.39.0.
- Calendário do advento com presentes que ficam: as portas de sábado (5, 12 e 19/12) trazem, além do conteúdo do dia, um presente para sempre: a cor de destaque Dourado, o gorro de Natal do personagem do modo RPG e um gorrinho na sequência do Início. Cada um tem a sua chave para ligar e desligar.
- A porta 24 virou um agradecimento, com os números do seu ano: treinos, toneladas e a maior sequência.
- Natal: neve na borda de cima dos cartões, em formatos diferentes.

## [3.39.1] - 2026-11-27

- Trocar exercício no Plano: toque no exercício e use "Trocar exercício" (reservas, o mesmo grupo sem repetir o que já está no dia, ou a busca). Ficam as séries, as repetições, o descanso e o superset; a carga vem da última vez que você fez o novo; o antigo vira reserva, para voltar a ele no treino. Dá para desfazer.
- No treino, depois de trocar um exercício do plano, o app pergunta se a troca vale para o plano também ("Salvar no plano" ou "Só hoje"). Antes ela valia só para aquele treino.

## [3.39.0] - 2026-11-26

- Ajuda: o "?" ao lado do título de cada tela abre a Ajuda já na área daquela aba. Cada função diz onde fica e o que faz, a busca não liga para acento, e "Ir até lá" abre a tela certa e destaca o lugar. Se a função estiver desligada (como o Protocolo), a Ajuda leva até onde se liga.
- Tour guiado: um convite no Início mostra, em 7 passos, o que tem em cada aba. Dá para sair quando quiser e refazer pela Ajuda.
- Ligar o Protocolo agora diz onde ele fica (Progresso › Protocolo, e as doses do dia no Início), com um botão que leva até lá.

## [3.38.0] - 2026-11-25

- Pesagem fora da curva: um peso mais de 15% diferente da pesagem anterior pede confirmação antes de salvar (evita 18 no lugar de 81). Corrigir o número tira a pergunta; "Salvar assim" confirma.
- Biblioteca: "Em vários dias…" adiciona o mesmo exercício em vários dias do plano de uma vez.
- Perfil: "Relatar um problema" abre no navegador o formulário do GitHub com a versão, o aparelho e os últimos erros já preenchidos. Nada é enviado pelo app.

## [3.37.0] - 2026-11-24

- Carga travada com cadeado: aparece ao lado do nome do exercício no treino (aberto e recolhido), junto dos botões de carga, no Plano e na prévia antes de começar.
- Calculadora de anilhas: cada exercício usa a sua barra (olímpica, feminina, W/EZ ou hexagonal; a W e a hexagonal pelo nome), com o peso de cada tipo, atalhos para marcar as anilhas da academia e a anilha de 1,5 kg. O aquecimento automático e o treino mais leve também usam a barra do exercício.
- Drop-set e rest-pause: no menu da série (toque no número). Antes do drop-set não há descanso; antes do rest-pause, 15 s. Contam no volume, mas ficam fora dos recordes, do 1RM e da progressão.
- Esforço por série em RIR ou RPE, opcional (Perfil → Durante o treino). Fica embaixo do número da série e vai para o histórico e a planilha. Não muda a progressão.
- Exercícios assistidos: barra fixa e paralela no gravitron. A carga é a ajuda: a progressão tira ajuda, a seta sobe quando a ajuda cai e o volume conta o peso do corpo menos a ajuda.
- Deslizar para apagar também nas pesagens e nos treinos do histórico, com Desfazer.

## [3.36.1] - 2026-11-23

- Correção: no app do celular, a 3.36.0 mostrava "Algo deu errado. Seus dados continuam salvos" ao abrir. Um erro na ligação com o descanso da barra de notificações também impedia o app de procurar atualizações sozinho e de acertar a virada do dia. Agora cada parte da abertura começa separada das outras, e a busca de atualização vem primeiro.

## [3.36.0] - 2026-11-23

- Descanso na barra de notificações (app do celular): durante o descanso aparece um aviso fixo com a contagem regressiva e os botões −15s, +15s e Pular, que funcionam com a tela bloqueada e com o app fechado. Ao voltar ao app, o cronômetro da tela já está acertado; se o Android tiver fechado o app no meio do descanso, a contagem continua. Dá para desligar em Perfil → Descanso ("Contagem na barra de notificações"). Não pede permissão nova.
- Protocolo: cartão Estoque. Informe quanto tinha o frasco (ou a caixa) ao abrir; o app desconta as doses registradas e mostra quanto resta, quantas aplicações ainda dá e até quando, pela agenda do protocolo. Com a concentração, a conta é em ml. Fica em destaque com 3 aplicações ou menos, ou acabando em até 7 dias. Só conta: não sugere comprar nem mudar dose.
- Modo foco (um exercício por vez): deslizar o cartão para a esquerda vai ao próximo exercício e para a direita volta ao anterior. Nas séries, o gesto continua sendo apagar e copiar.

## [3.35.0] - 2026-11-19

- Protocolo: dá para corrigir uma dose registrada (dia, dose, local, observação) e um registro do diário (sintomas, pressão, exame, anotação) pelo lápis, sem apagar e refazer. Se o dia novo já tem essa dose registrada, o app avisa.
- Protocolo: lembrete para refazer os exames de sangue (no cartão Exames, a cada 4 a 24 semanas). Mostra a data do próximo, avisa no Início quando passou da hora e, com os lembretes ligados no app do celular, manda um aviso discreto no dia.
- O APK ficou cerca de um terço menor: não leva mais os mapas de código, que só servem para depurar. A versão web continua igual.

## [3.34.0] - 2026-11-18

- Protocolo (hormônios, peptídeos e medicamentos): seção opcional, desligada por padrão (Perfil → Saúde), para quem já faz uso ter histórico e controle. O app não incentiva o uso nem indica substâncias, doses ou meias-vidas: tudo vem da pessoa, e o acompanhamento é com o médico. Com ela ligada, o Progresso ganha a aba Protocolo:
  - Protocolos com cada substância, dose, via, frequência (a cada N dias ou em dias da semana), de 1 a 6 doses no dia, horário de cada dose, semanas em que vale e duração (ou contínuo). Mostra a semana atual, quanto falta e quantas doses foram registradas. Dá para encerrar e reabrir, e quem cadastra um protocolo já em andamento pode marcar as doses anteriores como feitas.
  - Doses de hoje na aba e no Início, com o local de aplicação alternado e as doses sem registro dos últimos dias. Dose avulsa também.
  - Concentração do frasco (do rótulo ou pela diluição): cada dose mostra quantos ml são e, na subcutânea, as unidades na seringa de insulina de 100.
  - Lembretes de dose no app do celular, desligados por padrão, com texto discreto ("Hora de registrar sua dose") e conteúdo escondido na tela bloqueada; o nome e a dose no aviso só com o ajuste ligado.
  - Diário de sintomas, pressão (destaca a partir de 14 por 9), exames de sangue (com o valor anterior de cada um) e anotações.
  - Curva estimada de cada substância pela meia-vida que a pessoa informa, com as doses previstas ou as registradas, a marca de hoje e uma tabela por semana. Mostra a quantidade ainda ativa, não o nível no sangue.
  - "Copiar resumo" para levar à consulta, e "Apagar todos os dados do protocolo".
  - Os dados vão no backup e na junção entre aparelhos. Quem usa o app em dois aparelhos deve atualizar os dois.

## [3.33.0] - 2026-11-17

- "Registrar atividade ou recuperação" também na semana do Início, sem precisar ir ao Histórico.
- Com o texto grande, o nome do treino no alto da tela aparece em até duas linhas, em vez de cortar logo no começo.
- O app abre mais leve: Plano, Progresso, Perfil, a montagem com IA e a animação do modo RPG carregam quando são usados. Na versão web, o carregamento inicial ficou cerca de um terço menor.
- Preparação para a cópia na nuvem: favoritos, exercícios próprios e outros nomes de exercício passam a ser juntados um a um entre dois aparelhos, em vez de um aparelho apagar os do outro.
- Por dentro: verificação automática das regras do React e os arquivos maiores do treino e do Plano divididos em partes menores, sem mudar nada no uso.

## [3.32.0] - 2026-11-16

- Atividades e recuperação: em Progresso → Histórico, "Registrar atividade ou recuperação" guarda corrida, futebol, padel, natação, alongamento, sauna e outras, com o dia e a duração. Elas aparecem no histórico e na semana do Início. Não contam como treino nem dão XP; em Perfil → Treino → Avisos e semana dá para ligar "dia com atividade não quebra a sequência".
- Tamanho do texto: Perfil → Aparência tem quatro passos (Menor, Padrão, Maior, Bem maior), com uma prévia. Texto, botões e espaços mudam juntos.
- O aviso de fim do descanso diz a próxima série ("Próxima: Supino Reto, 80 kg × 8") ou avisa que era a última.
- Plano mais curto: o dia de descanso ocupa uma linha, cada treino pode ser recolhido (fica o título e quantos exercícios) e há "Recolher todos os treinos". O que você recolhe fica assim no aparelho.

## [3.31.1] - 2026-11-16

- Tema de Natal revisado para dezembro: no dia 25 o Início abre com "Feliz Natal!" e no dia 31 com o seu ano em números (treinos, toneladas e a maior sequência).
- O gatinho de gorro aparece bem no tema claro (era branco sobre fundo claro).
- O balão do presente e do gatinho quebra linha em vez de sair da tela.
- No treino, o presente (e a abóbora, no Halloween) só espia por trás da barra de abas e sai enquanto a barra do descanso está na tela, em vez de ficar meio coberto ou em cima do cartão.
- O azevinho rola com a página e não cobre mais o canto dos cartões; no calendário do advento, a marca das portas que ficaram esperando ficou visível.
- Perfil → Aparência avisa quando a cor de destaque está trocada pelas cores do tema de época.

## [3.31.0] - 2026-11-16

- Perfil → Treino em blocos que abrem e fecham (Descanso, Carga e progressão, Durante o treino, Recordes e volume, Ilustrações, Avisos e semana). Fechado, cada bloco mostra um resumo de como está; o que você deixa aberto fica aberto no aparelho. O Perfil ficou cerca de um terço mais curto.
- Progresso → Estatísticas: "Organizar esta tela" esconde, mostra e reordena os cartões (Últimos 6 meses, Volume semanal, Desafios, Séries da semana, Evolução por exercício, Séries por grupo). Fica guardado no aparelho, com "Voltar ao padrão".
- Atualização do app: o download aparece no alto da tela em qualquer aba, com a porcentagem; se falhar, o motivo fica até você fechar.
- Descanso e cronômetro da prancha com um anel que esvazia, e a barra do treino com uma marca por série.
- Corrigido: o cronômetro da prancha continuava contando depois de concluir, cancelar ou trocar o treino e podia marcar uma série no treino seguinte. Agora ele vale só para o treino e o exercício em que começou, e pausar o treino também encerra a contagem.
- Corrigido: uma tela que quebrava ao desenhar deixava o app em branco. Agora aparece o erro, com "Tentar de novo" e "Recarregar o app".
- "Salvar no plano?" não pergunta mais a cada série com 1 repetição a mais ou a menos: com repetições fixas no plano, só com 3 ou mais de diferença.
- "Travar a carga" só aparece quando o exercício é o do plano (no treino livre e no exercício trocado não tinha efeito).
- "Reabrir o treino" (o treino salvo sozinho) vale no dia do treino ou até 12 horas depois do fim.
- Com o treino pausado ou na prévia, a tela pode apagar.
- "Marcar todas as séries" grava a hora das séries; o treino mais leve desce para um pino da pilha da máquina; o desafio de constância conta dias de treino (dois treinos no mesmo dia valem um).
- Perfil → Sobre: "Novidades" e "Créditos e licenças" separados; a calculadora de 1RM cabe numa linha.

## [3.30.0] - 2026-11-14

- Cronômetro da prancha e das isometrias: "Começar a série" conta 3, 2, 1 e o tempo da série; no fim, a série é marcada com o tempo planejado e o descanso começa. Quando o descanso acaba, a próxima série por tempo começa sozinha (Perfil → Treino desliga). "Terminar" marca com o tempo que você fez.
- Tempo por exercício: o app guarda a hora de cada série marcada, e o histórico mostra quantos minutos cada exercício levou. A planilha ganha a coluna Hora.
- Pilha da máquina: no exercício do plano, diga os pesos que o pino escolhe ("5-100/5" ou "7; 14; 21"). A carga sugerida cai num peso da pilha (subir é o próximo pino) e os botões de carga viram "−1 pino" e "+1 pino".
- Nível de resistência na bicicleta, no remo, no elíptico e na escada: anotado no treino, abre no da última vez e aparece no histórico ("25min · nível 8") e na planilha.
- Carga relativa: na evolução do exercício, o gráfico "× peso do corpo" mostra o 1RM estimado dividido pelo seu peso naquele dia.

## [3.29.0] - 2026-11-14

- Montar o treino de hoje pelos grupos (aba Treino): escolha os grupos e 20, 40 ou 60 minutos, e o app escolhe os exercícios com o seu equipamento, os favoritos e os que você mais faz, com a carga da última vez. Se um grupo foi treinado ontem, o app avisa.
- Deload sugerido: um cartão no Início ("Hora de uma semana leve?") quando as cargas caem duas semanas seguidas nos exercícios que você mais faz, quando o check-in do dia vem puxado, ou a cada 4, 5, 6 ou 8 semanas, se você escolher em Perfil → Treino. Marcar usa a semana de deload de sempre; "Agora não" esconde até a semana seguinte.
- Exercício novo começa com as séries e repetições que você escolher (Perfil → Treino), no plano e no treino.
- Outros nomes para os exercícios: na Biblioteca, dê apelidos ("bench", "supino") e a busca, a troca e a biblioteca passam a achar o exercício por eles.
- Juntar dois nomes do mesmo exercício (Progresso → evolução do exercício → "Juntar com outro exercício"): o histórico, os recordes, os planos e os favoritos passam para o nome certo, com prévia e Desfazer; o nome antigo continua achando o exercício na busca.
- Corrigido: a nova linha de Perfil deixava a tela mais larga que o celular.

## [3.28.0] - 2026-11-14

- Desafios do mês, no Progresso: três metas feitas a partir dos seus últimos meses (treinos no mês e volume um pouco acima da sua média, e uma terceira que muda a cada mês: recordes, pesagens ou treinar os seis grupos principais). Cada desafio cumprido vale +150 XP, e há duas conquistas novas: Desafio Aceito e Mês Perfeito.
- Nível de força, na evolução do exercício: de Iniciante a Elite no supino, agachamento, levantamento terra, desenvolvimento e remada com barra, pelo 1RM estimado dividido pelo peso do corpo, com quanto falta para o próximo nível.
- Recordes por repetição, na evolução do exercício: a maior carga que você já fez para 1 a 12 repetições, com a data; onde não há marca, a estimativa pelo seu melhor 1RM.
- Ritmo do peso, em Metas: a tendência das últimas 3 semanas em kg e em % por semana, e se está no ritmo saudável para a sua meta.
- "Ainda treinando?" aparece em qualquer aba, não só na do treino. O treino salvo sozinho pode ser reaberto pelo resumo ou pelo histórico: as séries feitas voltam marcadas e as que faltavam voltam para fazer.
- O troféu de recorde também aparece em cada série no histórico.
- Menos movimento (Perfil → Aparência): sem animações, transições nem neve neste aparelho.

## [3.27.0] - 2026-11-14

- Pausar o treino: "Pausar", embaixo do nome do treino. O relógio e o descanso param até "Continuar" (ou até marcar uma série), e o tempo pausado não conta na duração.
- Treino esquecido aberto: depois de 45 minutos sem marcar nada, o app pergunta "Ainda treinando?". Sem resposta em 5 minutos, o treino é salvo sozinho, terminando na última série mais o descanso; nada se perde. O tempo muda em Perfil → Treino (30, 45, 60, 90 min ou nunca).
- Recorde na hora: ao marcar uma série que bate um recorde (maior carga, mais repetições nesta carga ou melhor 1RM estimado), o celular vibra, a série ganha um troféu e o cartão diz qual recorde foi. Antes da próxima série, uma linha diz quanto falta ("Falta 1 repetição para o recorde com 60 kg"). As duas coisas desligam em Perfil → Treino.
- "Terminou cedo da última vez?": se o treino anterior deixou exercícios do plano para trás, o próximo oferece, uma vez, começar por eles.
- Opções novas em Perfil → Treino: abrir o treino numa prévia (exercícios, séries e cargas, com "Começar" embaixo) e ir sozinho ao próximo exercício quando o descanso da última série acaba.
- Atualização do app: se o download da versão nova falhar, o app tenta de novo por outro endereço do GitHub; a conferência do arquivo continua a mesma.

## [3.26.0] - 2026-11-14

- Travar a carga: no plano (caixa "Travar a carga" no exercício) ou no treino (menu ⋯ → "Travar a carga em 60 kg"). O treino abre sempre com essa carga e a progressão não sugere subir; o cartão mostra "Carga travada".
- No treino, mudou algo do plano? O cartão do exercício pergunta "Salvar no plano" ou "Só hoje": ao pôr ou tirar uma série, ao digitar repetições fora da faixa do plano (dentro dela é progressão e não pergunta) e ao pôr ou tirar aquecimento. O plano agora guarda as séries de aquecimento de cada exercício, e o treino já abre com elas.
- "Tirar do treino" pergunta se é só de hoje ou do plano também.
- Usar um treino que já fiz: em Plano, em Planos e em "Novo plano", escolha um treino do histórico e ele vira um plano novo (no dia da semana em que foi feito) ou um dia do plano atual, com a faixa de repetições que você fez e o aquecimento. O "Salvar no plano" do histórico também cria um plano novo.
- Check-in do dia (Perfil → Treino, desligado por padrão): no começo do treino, sono, energia, dor muscular e estresse de 1 a 5, tudo opcional. Num dia puxado, o app oferece 10% a menos na carga das séries que faltam (arredondado às anilhas) ou uma série a menos em cada exercício. O treino fica no histórico como "mais leve" e não conta para a progressão.

## [3.25.0] - 2026-11-10

- Criar um plano do zero ficou guiado: o app pergunta o nome, em quais dias você treina e se cada dia tem o seu treino ou se é rotação A/B/C. Os treinos nascem vazios e com nome ("Treino A", "Treino B"…), e a tela Plano e o Início mostram o próximo passo. "Criar do zero" também aparece em Plano quando ainda não há plano.
- "Adicionar exercício" no plano: dá para escolher pelo grupo muscular (Peito, Costas…) além de buscar pelo nome, e o painel fica aberto para pôr vários de uma vez; os que já estão no treino aparecem marcados. Dias de descanso deixam claro que adicionar um exercício os transforma em dia de treino.
- Aquecimento automático (Perfil → Treino, desligado por padrão): nos exercícios compostos (supino, agachamento, terra, remada, leg press…), o treino abre com uma rampa até a carga de trabalho: barra × 10, 40% × 8, 60% × 5 e 80% × 3, arredondada às anilhas que você tem. Se a carga mudar no treino, a rampa ainda não feita acompanha; mexer no aquecimento à mão ou tirá-lo desliga a rampa daquele exercício.
- Descanso só desta série: o número da série abre o menu com "Descanso depois desta série" (sem cronômetro ou um tempo próprio), só para o treino de hoje.
- Perfil → Treino: contar o aquecimento no volume e contar o peso do corpo no volume de barra fixa e paralelas (pela pesagem do dia). Recordes, progressão, conquistas e o modo RPG não mudam.
- Atualização do app: se você trocar de app enquanto a versão nova baixa, o instalador espera você voltar, em vez de não aparecer.

## [3.24.0] - 2026-11-09

- Modo RPG, opcional, em Perfil → "Ligar o modo RPG": seus treinos viram a evolução de um personagem. Desligar não apaga nada, e ao religar tudo continua de onde parou.
- Dois temas de nomes com as mesmas regras: Clássico (Aprendiz, Espadachim, Arqueiro, Gatuno, Noviço, Mago, Mercador e 12 especializações) e Maromba, para quem não é do mundo dos RPGs (Frango, Gladiador Marombeiro, Maratonista da Esteira, Ninja do HIIT, Rato de Academia, Mestre da Planilha, Carregador de Ferro…). Os nomes acompanham o personagem masculino ou feminino.
- Nível de classe calculado do seu histórico: cada dia de treino vale XP, e a semana com a meta cumprida vale um bônus. Só um treino por dia conta, e no máximo 6 dias por semana. Cada classe rende até 50% a mais com o tipo de treino dela (carga pesada, cardio, treinos curtos e densos, constância, plano seguido, tonelagem). Quem já treina começa como Aprendiz com o XP guardado para a primeira classe.
- Missões de troca de classe (10 recordes de 1RM, 300 minutos de cardio, 100 toneladas…), seis atributos que vêm do treino real (FOR, AGI, VIT, INT, DES, SOR) com pontos de bônus para distribuir, e quatro conquistas novas que só aparecem com o modo ligado.
- Personagem ilustrado: cada classe tem a sua roupa, e o criador escolhe sexo, tom de pele, cabelo e cor, olhos, rosto, barba, sardas ou cicatriz e óculos. Busto no Perfil, corpo inteiro na ficha.
- Level up animado, com o personagem sorrindo e uma fanfarra (dá para desligar o som na ficha); troca de classe em roxo.
- Arte do personagem: OpenWorld (domínio público, CC0), detalhes em Créditos e licenças. Ela só é baixada por quem liga o modo.

## [3.23.0] - 2026-11-08

- Tocar na aba em que você já está volta ao topo da página.
- Menu ⋯ do exercício → "Ver a execução no YouTube": busca o nome do exercício no YouTube; nada sai do app antes do toque.
- Apagar uma pesagem não pergunta mais: ela some na hora e o "Desfazer" fica alguns segundos na tela.
- Progresso → "Total levantado": tudo o que você já levantou, somando carga × repetições de todas as séries.
- No treino, o cabeçalho mostra o volume até agora ao lado das séries ("3/13 séries · 1.250 kg").
- Progresso → "Séries da semana": as séries de trabalho de cada grupo na semana contra uma faixa-alvo ("Peito 8 / 10–20, faltam 2"), com a faixa marcada na barra. As faixas partem do que a pesquisa de hipertrofia costuma indicar e mudam em "Faixas", onde também dá para mostrar no Início o grupo com mais espaço.
- "Sua semana" e "Seu mês" no Início: nos primeiros dias da semana e do mês seguintes, um cartão com treinos, volume, recordes e o grupo mais treinado, para compartilhar como imagem. O × fecha; Perfil → Aparência desliga.

## [3.22.0] - 2026-11-08

- Retrospectiva do ano: de 1º de dezembro ao fim de janeiro, o Início mostra "Seu ano está pronto". São telas no estilo stories com os treinos, os dias, as horas, as toneladas levantadas (em carros, elefantes ou baleias), a maior sequência, o exercício que mais apareceu, os recordes, o dia e o horário preferidos, o melhor mês, o peso (que dá para esconder) e o seu jeito de treinar. Cada tela vira imagem 9:16 para compartilhar. No Progresso, dá para ver a retrospectiva de qualquer ano com treino. Tudo é calculado no aparelho.
- O gatinho de Natal agora é branco, de olhos azuis; o gatinho preto fica só no Halloween.
- Cada série feita ganha uma seta contra a mesma série da última vez: ↑ subiu, = igual, ↓ caiu. A carga vem primeiro, depois as repetições; quando uma sobe e a outra desce, o 1RM estimado decide. Aparece no treino e no histórico, e dá para desligar em Perfil → Treino.
- Nota em cada série ("senti o ombro", "pegada escorregou"): tocar no número da série abre um menu com a nota e o "até a falha". A nota aparece embaixo da série, no histórico e na planilha (coluna nova "Nota da série").

## [3.21.0] - 2026-11-08

- Tema de Natal, de 1º a 31 de dezembro: neve leve ao abrir o app, pisca-pisca no topo do Início e do Progresso, azevinho no canto, o gatinho de gorro de Papai Noel na barra de abas, um presente escondido no Início (achado, abre e solta confete, uma vez por dia), boneco de neve e um trenó passando no Progresso, e o gatinho entre presentes no fim do treino. No treino, só um presente parado.
- Calendário do advento no Início, de 1º a 24 de dezembro: uma porta por dia com dicas, curiosidades, pequenos desafios, alongamentos, piadas e números do seu ano (treinos, toneladas, maior sequência); a de hoje brilha, as que passaram esperam e as do futuro ficam fechadas.
- Cores de Natal enquanto o tema vale: destaque vermelho, fundo verde-pinheiro no escuro e creme no claro.
- Perfil → Aparência → Temas de época: o automático agora traz o Halloween (20 a 31/10) e o Natal (dezembro); "Sempre" mostra o Natal de novembro a janeiro e o Halloween no resto do ano.

## [3.20.0] - 2026-11-01

- Descanso por exercício à vista: no treino, o cartão de cada exercício mostra o descanso (⏱ 1:30); um toque escolhe o padrão, sem cronômetro ou um tempo próprio, e guarda no plano para os próximos treinos. O mesmo no Plano, e o resumo do exercício mostra o descanso quando é diferente do padrão.
- Faixa de repetições: o treino abre no começo da faixa (8 numa faixa de 8 a 12); o topo continua sendo a meta.
- Progressão mais gradual: a carga sobe no máximo uma vez por semana em cada exercício, e sem incremento escolhido sobe 1 kg em cargas abaixo de 20 kg (2,5 kg a partir daí). Ficar dentro da faixa não leva mais a deload; só uma série abaixo dela.
- Corrigido: descanso 0 num exercício do plano caía no descanso padrão em vez de ficar sem cronômetro.

## [3.19.0] - 2026-10-26

- Plano → Rotação → "Ordem da volta": dias de descanso dentro da rotação e o mesmo treino mais de uma vez (A → B → descanso → C → B). No descanso, o Início mostra "Descanso da rotação" com o próximo treino e "Treinar mesmo assim"; os lembretes não tocam e a sequência não quebra.
- "Novo neste treino": no fim do treino, os exercícios acrescentados durante a sessão aparecem com um botão para levar ao dia do plano, com as séries, as repetições e a carga de hoje. Sem o toque, o plano fica como estava.
- "Salvar no plano" agora leva também as repetições por lado.

## [3.18.0] - 2026-10-26

- Tema de Halloween, de 20 a 31 de outubro: uma aranha desce da teia ao abrir o app (e foge se tocada), morcegos cruzam a tela, um gatinho preto de chapéu de bruxa senta na barra de abas e mia ao toque, e uma abóbora tímida se esconde na beira do Início (achada, acende e solta doces, uma vez por dia). No Progresso, a lua e um gatinho de vassoura; no fim do treino, o gatinho entre abóboras acesas.
- Cores de abóbora enquanto o tema vale: destaque laranja, fundo arroxeado no escuro e creme no claro; a cor escolhida volta sozinha em 1º de novembro.
- Perfil → Aparência → Temas de época: Automático, Sempre ou Desligado, com "Cores de abóbora" e "Também durante o treino" (no treino, só uma abóbora parada). Com "reduzir movimento" no celular, tudo fica parado.

## [3.17.1] - 2026-10-23

- Corrigido: com incremento de 1,25 kg a progressão sugeria 41,3 kg em vez de 41,25, e digitar 41,25 numa série gravava 41,3. As cargas agora vão até duas casas, na sugestão, nas séries e na tela.
- Corrigido: o deload de uma carga muito leve (2,5 kg, por exemplo) sugeria 0 kg; agora mantém a carga.
- Corrigido na migração do app antigo: uma única carga gravada com vírgula ("42,5") fazia o histórico inteiro ser recusado; carga negativa vira zero, repetição quebrada é arredondada e data inexistente (como mês 13) é descartada.
- Mais testes de casos-limite da progressão, do 1RM, dos recordes e da migração.

## [3.17.0] - 2026-10-23

- Perfil → Treino → "Descanso depois do aquecimento": igual às outras séries, sem cronômetro ou um tempo próprio para todos os exercícios.
- Exercício por lado: no Plano, "Entre os lados (s)" define um descanso curto entre um lado e o outro; no treino ele vira o botão "Trocar de lado".
- Progresso → Séries por grupo: os grupos sem treino no período aparecem embaixo, e tocar em qualquer grupo abre a Biblioteca com os exercícios dele.
- Perfil → Dados e backup → "Exportar o histórico em planilha (CSV)": uma linha por série, pronta para abrir no Excel ou no Google Planilhas.
- Corrigido: 14 exercícios dos modelos de plano (como "Supino Articulado (Pegada Neutra)", "Mesa/Cadeira Flexora" e "Leg Press 45º (Amplitude Parcial)") não tinham grupo muscular e ficavam fora de "Séries por grupo" e da troca pelo mesmo grupo.

## [3.16.0] - 2026-10-23

- Perfil → Dados e backup → Restaurar: agora pergunta se é para **juntar com os dados atuais** (fica o que já está no aparelho, entra o que só existe no backup e, se o mesmo registro estiver nos dois, vale o alterado por último) ou **substituir tudo**, como antes.
- Registrar peso: dá para escolher a data e anotar a pesagem de um dia anterior. O peso atual continua sendo o da pesagem mais recente.
- Modo foco: "Próximo" vai direto ao próximo exercício que falta, pulando os já concluídos.
- Exercício por tempo (prancha): quando o último descanso acaba (ou você pula), o próximo exercício que falta aparece sozinho.
- Exercício só de peso do corpo, sem carga, não mostra mais os botões de ajuste de carga.

## [3.15.0] - 2026-10-22

- Exercício criado por você ou pela IA ganha a ilustração do exercício da biblioteca com as mesmas palavras ("Supino reto com halteres" usa a do Supino Reto com Halteres). Nome que indica outro movimento ou outro equipamento fica sem ilustração, para não mostrar uma errada.
- Plano → exercício → "Repetições por lado": para afundo e exercícios unilaterais. O treino mostra "Reps/lado", o histórico mostra "3x8 por lado", o volume conta os dois lados e a progressão sobe 1 repetição por lado.
- Início → "Marcar esta semana como deload": os treinos da semana leve ficam no histórico (com a marca "deload"), mas não viram base da progressão. Durante o deload a carga sugerida não sobe; depois dele o app volta de onde você estava.
- Treino salvo e Progresso → Histórico → "Compartilhar como imagem": um cartão com o nome do treino, a data, os números (minutos, exercícios, séries, volume), os exercícios com as séries e o selo de recorde, para mandar no WhatsApp ou postar. No APK abre o compartilhar do Android; no navegador, o compartilhar do sistema ou o download do PNG. Nada sai do aparelho sem você escolher para onde.
- Perfil → Treino → "A semana começa na": segunda ou domingo. Vale para a semana do Início, a meta da semana, a refeição livre e os gráficos por semana.

## [3.14.0] - 2026-10-21

- Lembretes de treino por data: o aviso não toca mais no dia em que você já treinou, nem no dia marcado como sem treino (doente, viajando). Na rotação A/B/C, os avisos param quando a meta da semana é cumprida. Os lembretes cobrem os próximos 14 dias e são refeitos sempre que você abre o app.
- Início → "Hoje não dá: remarcar para outro dia": leva o treino de hoje para um dia livre dos próximos 6, sem mudar o plano da semana. Hoje vira descanso (não quebra a sequência), o dia novo mostra o treino com "remarcado de…" e o lembrete vai junto. Dá para desfazer no mesmo dia. Vale para a semana fixa; na rotação A/B/C o próximo treino já espera você.

## [3.13.0] - 2026-10-21

- Plano → Planos → "Revisar este plano com IA": o pedido leva o plano atual e o que você fez de verdade nas últimas semanas (cargas, repetições e quantos treinos). A IA sugere ajustes com o motivo, e o app mostra cada mudança (alterar, trocar, incluir, tirar) para você aprovar uma a uma; o que não for marcado fica como está.
- Treino → Trocar exercício: marque o equipamento que você tem aí (barra, halteres, polia, máquina, Smith, peso do corpo) e a troca mostra só o que dá para fazer. Fica salvo para as próximas trocas.
- Perfil → Dados e backup: "Onde ficam seus dados" diz onde os dados estão, se há cópia automática e quando foi o último backup (em laranja depois de 2 semanas ou se nunca houve).
- Meta de peso: com o peso já registrado e sem alvo, o app diz que falta só o peso que você quer atingir, no Início e em Progresso → Metas.

## [3.12.0] - 2026-10-21

- Plano → Biblioteca: os 153 exercícios com busca, filtro por grupo muscular e por equipamento, ilustração, favoritar e "+" para adicionar a um dia do plano. "Criar exercício" guarda um exercício seu com o grupo muscular; ele entra nas buscas e nas séries por grupo do Progresso.
- Voltar do Android: trocar de um painel para outro (por exemplo, de Planos para Montar treino com IA) gastava uma entrada do voltar, e depois de algumas trocas o voltar fechava o app em vez do painel.

## [3.11.0] - 2026-10-21

- Plano: "Importar treino feito em IA" para quem já tem um treino pronto no ChatGPT, no Gemini ou em outra IA. O app monta um pedido para colar na mesma conversa (ou leva junto o treino colado de outro lugar), a IA reescreve o treino no formato do app sem mudar nada, e a resposta entra em "2. Colar a resposta". Quando a leitura falha, o mesmo pedido aparece para copiar.
- Importação por IA: faixas de repetição ("8-12") entram como faixa no plano, e "30-45" não vira mais 3045.
- Plano: ao apagar e redigitar as repetições mínima ou máxima, o campo não pula mais para o outro número (o máximo virava 8, por exemplo); se a faixa ficar invertida, ela se acerta ao sair do campo.

## [3.10.0] - 2026-10-21

- Ilustrações novas para Desenvolvimento com Halteres, Desenvolvimento Máquina e Peck Deck (Voador).
- Biblioteca de exercícios com 76 exercícios novos, todos com ilustração (de 77 para 153): supino declinado e no Smith, crucifixo inclinado e na polia, remada alta, encolhimento com halteres, rosca Scott com halteres e na polia, rosca Zottman, tríceps francês com barra, agachamento frontal, subida no banco, afundo reverso, bom dia, ponte de glúteo, prancha lateral e outros.

## [3.9.0] - 2026-10-12

- Aba Treino: "Treino livre, sem seguir o plano" começa um treino vazio; os exercícios entram por "Adicionar exercício".
- Histórico: "Salvar no plano" transforma um treino feito em um dia do plano, e "Mudar a data" corrige a data de um treino salvo (a presença do dia vai junto).
- Perfil → Treino: "Pedir o peso do dia ao começar o treino" (desligado por padrão).

## [3.8.0] - 2026-10-12

- Plano → Planos: "Compartilhar este plano" salva um arquivo só com as rotinas (sem histórico, peso ou perfil; as cargas vão só se você quiser), e "Importar plano de um arquivo" traz o plano de outra pessoa.
- Histórico e resumo do treino: "Copiar como texto", pronto para colar no WhatsApp.
- Progresso → Metas → Pesagens: média por semana e quanto mudou da semana anterior.

## [3.7.0] - 2026-10-10

- Busca de exercícios: os que você já fez aparecem primeiro, e os nomes digitados à mão no seu histórico também são encontrados (troca, adicionar no treino e no plano).
- Gráficos de peso, medidas e evolução: período de 1 ano, além de 30 dias, 90 dias e tudo.
- Superset: no plano, "Superset com o próximo exercício" junta dois (ou mais) exercícios seguidos; no treino, a série do primeiro leva direto ao parceiro, e o descanso só começa no fim da rodada. Dá para juntar ou separar na hora pelo menu ⋯.
- Perfil → Aparência: cor de destaque (azul, roxo, rosa, laranja ou ciano), sempre com texto legível nos botões.
- Superset no modo foco (um exercício por vez): a série do primeiro também leva direto ao parceiro.
- Evolução do exercício: "Mais reps" (numa série) e "Volume" da sessão, além de 1RM e melhor carga; com o peso do corpo, abre nas repetições.
- Exercícios favoritos: "Favoritar" no menu ⋯; os favoritos aparecem primeiro na troca e nas buscas.

## [3.6.0] - 2026-10-10

- Treino: "Adicionar exercício" no fim da lista, com sugestões que combinam com o treino do dia; e "Tirar do treino de hoje" no menu ⋯. O plano continua igual.
- Treino: "Histórico do exercício" no menu ⋯ mostra as últimas sessões e a evolução sem sair do treino.
- Progresso → Histórico: "Registrar treino passado" para quem esqueceu de anotar: escolha a data, o treino, o início e a duração e marque as séries. Entra no histórico com essa data, sem virar recorde retroativo.

## [3.5.0] - 2026-10-10

- Progresso → Metas: medidas do corpo (cintura, quadril, peito, braço, coxa, panturrilha e % de gordura), com a variação desde a primeira medição e um gráfico por medida. A % de gordura mais recente também atualiza o perfil.
- Progressão nos exercícios com o peso do corpo (flexão, barra fixa, mergulho, abdominal…): fez o alvo em todas as séries, o próximo treino pede uma repetição a mais.
- Descanso padrão escolhido numa roda de minutos e segundos, no estilo do iPhone.
- Tamanho da ilustração do exercício no treino: pequena, média ou grande.
- Plano: progressão de carga "Linear" (no painel Planos) ao lado da "Dupla": completou todas as séries nas repetições do plano, a carga sobe no próximo treino.
- Primeira abertura guiada: "Montar meu plano" faz cinco perguntas (objetivo, onde treina, dias por semana, experiência e se os dias são fixos) e cria o plano a partir de um modelo pronto, já em rotação para quem treina quando dá e com progressão linear para quem está começando.
- Modelos em rotação: dias que repetem o mesmo treino (A, B, A) viram uma volta A, B, sem o mesmo treino duas vezes seguidas.
- Início: sem plano, "Comece pelo seu plano" aparece antes dos avisos.
- Trocar exercício: as sugestões levam em conta o treino do dia (mesmo grupo, sem repetir um exercício que já está no treino, o mesmo movimento primeiro).

## [3.4.0] - 2026-10-09

- Treino: um número por exercício no topo, preenchido conforme você avança; tocar leva até ele.
- Treino: a troca de exercício sugere primeiro o mesmo grupo muscular, com o mesmo equipamento no topo.
- Fim do treino: cada exercício diz se subiu, manteve ou caiu em relação à última vez, e o resumo mostra qual é o próximo treino.
- Treino: toque no número da série para marcá-la como até a falha ("F"). Se o topo da faixa só veio na falha, a progressão mantém a carga.
- Início: toque num dia sem treino da semana para anotar o motivo (doente, viajando, lesão ou outro). O dia com nota não quebra a sequência.
- Busca de exercícios tolerante: sem acento, com erro de digitação ("suplino"), plural e abreviações ("db" = halteres), na troca e no plano.

## [3.3.2] - 2026-10-07

- Treino: deslize a série para a esquerda para apagar (com "Desfazer" por alguns segundos) ou para a direita para copiar logo abaixo. A última série fica. Dá para desligar em Perfil → Treino.
- Plano: o mesmo gesto nos exercícios: esquerda remove (com "Desfazer"), direita duplica logo abaixo.
- Treino: botão "Ajustes do treino" no cabeçalho abre descanso, som, vibração, carga ao abrir, gesto, tela ligada e ilustrações sem sair do treino.
- Perfil → Sobre: "Créditos e licenças" com a atribuição das ilustrações (Everkinetic, CC BY-SA 4.0) e dos programas de código aberto.
- Rotação: o treino em andamento e o histórico mostram o nome do treino sem o dia da semana dos modelos (antes, "Segunda: A: Peito…").

## [3.3.1] - 2026-10-07

- Rotação: com os lembretes ligados, o aviso diário diz qual é o próximo treino (antes, a rotação desligava os lembretes).
- Rotação: o nome do treino aparece sem o dia da semana que os modelos colocam ("A: Peito, ombro e tríceps").
- Modelos de plano: "Usar em rotação A/B/C" cria o plano já em rotação.
- Treino: "Carga ao abrir o treino" em Perfil → Treino: sugerida pela progressão, a da última vez ou a do plano (M13).
- Treino: aviso único explicando a carga sugerida no primeiro treino em que ela aparece, com a opção de voltar a repetir a última carga.

## [3.3.0] - 2026-10-07

- Plano: rotação A/B/C ao lado da semana fixa. O próximo treino é o seguinte ao último feito, em qualquer dia; faltar um dia não bagunça o plano. Dá para reordenar, definir a meta de treinos por semana e recomeçar do A; o Início mostra o próximo e quanto da volta já foi feito.
- Progressão automática de carga: o treino abre com a carga sugerida pelo histórico e uma linha dizendo o porquê ("+2,5 kg: 12 reps nas 3 séries"); mantém quando faltou série ou repetição e sugere baixar ~10% depois de 3 treinos parados na mesma carga. No plano, faixa de repetições (mín.–máx.) e quanto subir por exercício (1, 1,25, 2,5 ou 5 kg). Dá para desligar em Perfil → Treino.
- Treino: "Última vez, há 3 dias" no lugar da data; tocar mostra a data.
- Histórico: "Repetir hoje" abre um treino passado como o treino de hoje, com os mesmos exercícios e números.
- Treino: "Anilhas na barra" no menu ⋯ dos exercícios com barra mostra quanto pôr de cada lado; dá para ajustar o peso da barra e as anilhas que a academia tem.

## [3.2.1] - 2026-10-07

- Atualização: o app procura versão nova toda vez que é aberto ou volta à tela (antes, uma vez por dia e só ao abrir do zero); a oferta não interrompe um treino em andamento.
- Aparência: tema claro e escuro (fundo preto), ou seguindo o sistema, em Perfil → Aparência; a barra de status do Android acompanha.
- Treino: depois de concluir o treino do dia, a aba Treino mostra "Feito hoje" no lugar de "Começar".

## [3.2.0] - 2026-10-05

- Início: cartão do plano com "Editar plano" e "Novo plano" (modelo pronto, do zero, com IA ou voltar a um plano salvo); sem plano, dá para criar do zero ali mesmo.
- Perfil: botão para registrar o peso no campo "Peso atual".
- Treino: "Trocar ou cancelar treino" no topo, para fazer o treino de outro dia no lugar ou desistir sem salvar.
- Versão web publicada com o app novo (https://carlosmozart.github.io/Treino-Personalizado/); no iPhone, o Início ensina a adicionar à Tela de Início.

## [3.1.0] - 2026-10-05

- Modelos de plano prontos para escolher e editar: Corpo inteiro 3×, Em casa 3× (peso do corpo), ABC 3×, Superior / Inferior 4×, Push / Pull / Legs 6× e Força 5×5, além do PPL original. Aparecem no Início, no Treino e em Plano → Planos, com a prévia dos treinos.

## [3.0.0] - 2026-10-04

App refeito do zero (React + TypeScript), no mesmo aplicativo: ao abrir pela primeira vez, ele converte sozinho os treinos, planos, peso, check-ins, XP e conquistas do 2.x. Os dados antigos não são apagados nem alterados.

- Treino: colunas Carga · Reps, botões de ajuste de carga (−5 a +10 kg), menu ⋯ com troca por qualquer exercício da biblioteca, série de aquecimento, observação e dica; ilustrações dos exercícios; modo foco (um exercício por vez); exercício concluído recolhe para uma linha; tela ligada durante o treino; conferência de carga digitada errada.
- Descanso avisa pelo alarme do Android, com o app aberto, em segundo plano ou com a tela bloqueada.
- Início com a semana, o treino de hoje (ou o próximo, no descanso), sequência, nível, peso com gráfico e água.
- Plano em cartões por dia com descanso explícito; adicionar exercício no próprio dia; editor com reservas, opcional, horário; duplicar ou criar em branco; montar treino com IA.
- Progresso: estatísticas, mapa de calor de 6 meses, volume semanal, séries por grupo muscular, evolução por exercício com 1RM estimado e calculadora, histórico com correção de registros; recordes por 1RM, carga e volume.
- Metas de peso com marcos, pesagens com gráfico, 28 conquistas com progresso e filtro.
- Perfil com saúde (IMC, metabolismo, gasto diário, água) e configurações agrupadas.
- Backup pelo seletor de arquivos, com senha opcional; backup automático em Downloads/TreinoPersonalizado; botão voltar do Android; lembretes nos dias de treino; atualização pelo próprio app; aviso discreto e registro de erros para relatar.

## [2.21.2] - 2026-10-04

- Corrige o backup no APK: o WebView do Android não tem a folha de compartilhamento e ignora links de download, então o app dizia "Backup exportado!" sem gerar arquivo nenhum (e ainda marcava o backup como feito, calando o lembrete). Agora o APK salva pelo seletor de arquivos do Android — você escolhe a pasta (Downloads, Drive...) sem precisar de permissão —, e o aviso de sucesso só aparece depois que o arquivo foi gravado. No navegador nada muda.
- TODO: registra o novo nome do app novo (Vigor Gym) e a validação da migração com um backup real.

## [2.21.1] - 2026-10-04

- Corrige a finalização do treino: antes ela gravava todas as séries exibidas como feitas, inclusive as nunca marcadas, e marcava todos os exercícios como concluídos — inflando volume, calorias e recordes e sugerindo subir carga em exercícios não realizados. Agora entram no histórico só as séries marcadas (concluir pelo botão redondo marca todas), exercício sem série feita fica de fora e cardio entra só se for marcado como feito. Registros antigos não são alterados.
- O aviso de treino incompleto informa que só as séries marcadas entram no histórico.

## [2.21.0] - 2026-10-04

- Atualização do APK pelo próprio app: consulta diária (ou pelo botão "Procurar atualização" no rodapé) da release mais recente no GitHub, download nativo restrito às releases do repositório, SHA-256 obrigatório e instalador do Android. É a única chamada de rede do app e só existe no APK.
- O workflow do APK passa a publicar a Release `vX.Y.Z` com o `.apk`, o `.apk.sha256` e as notas do CHANGELOG.
- Registra no TODO as ideias avaliadas a partir do openGym (seção M).

## [2.20.3] - 2026-09-30

- Aumenta as fontes mínimas da interface: rótulos de 9–10 px passam a 11 px, e os de 7–8 px passam a 9–10 px em selos e grades compactas.
- Define 11 classes usadas pela interface que não existiam no CSS compilado (rolagem do erro de importação da IA, cores `text-blue-200`/`text-rose-200`, foco visível no nome do exercício, entre outras).
- Corrige o corte de cargas com três dígitos nas linhas de série em telas de 375 px.
- Adiciona verificação automática que falha se alguma classe usada não tiver definição no CSS.

## [2.20.2] - 2026-09-29

- Corrige a abertura do aplicativo após a separação dos módulos de histórico.
- Preserva a rolagem entre abas após a animação de tamanho do cabeçalho.
- Separa inicialização, persistência, notificações e fluxos de treino em módulos disponíveis offline.
- Melhora metas e histórico de peso, validação de backup e recuperação de restaurações interrompidas.
- Corrige o agendamento semanal e a seleção de som/vibração das notificações no Android 8 ou superior.
- Amplia a cobertura automatizada de cadastro, treino, histórico, acessibilidade e backup.

## [2.20.1] - 2026-09-21

- O aviso de fim do descanso agora usa o canal de alarmes do Android e vibração reforçada, para ser percebido melhor durante música.

## [2.20.0] - 2026-09-20

- Histórico e backup mais robustos, com IndexedDB e opção de arquivo protegido por senha.
- Melhorias no importador de planos de IA, acessibilidade, notificações e estimativas de treino.
- Regras e dados do app começaram a ser separados em módulos locais, mantendo o funcionamento offline no APK.

## [2.19.5] - 2026-09-19

### Alterado
- Primeira etapa da migração do histórico de sessões para IndexedDB, com fallback para armazenamento local e backup compatível.

## [2.19.4] - 2026-09-19

### Adicionado
- Aviso de descanso usa alarme exato no Android quando o usuário autoriza essa configuração do sistema.
- Canal de notificações com alerta sonoro, vibração e maior destaque visual ao fim do descanso.

### Alterado
- Modais, nomes de exercícios truncados e aviso de término receberam melhorias de acessibilidade.
- O APK gerado pelo GitHub Actions agora expira automaticamente em 24 horas.

## [2.19.3] - 2026-09-07

### Adicionado
- Lembretes semanais de treino no Android, configurados pelo horário do plano e executados pelo sistema mesmo com o app fechado.
- Notificação ao fim do descanso quando o aplicativo vai para segundo plano.

### Alterado
- Lembretes usam alarmes inexatos, adequados a avisos de treino e sem exigir a permissão especial de alarmes exatos.
- Novo ícone monocromático de notificação e canal próprio para os avisos do Meu Treino.

## [2.19.2] - 2026-09-07

### Corrigido
- Cabeçalho estável durante a rolagem: os estados expandido e compacto não oscilam perto do topo.
- Importação de backup limitada a 15 MB e protegida por verificação explícita da versão do arquivo.
- Testes Android agora usam o identificador real do aplicativo.

### Alterado
- Android mantém o app em retrato e redimensiona a tela quando o teclado é aberto.
- Foco de teclado, anúncios de status e botões de ícone receberam melhorias de acessibilidade.
- O pipeline de APK valida contratos web e teste unitário Android antes de assinar a distribuição.

## [2.19.1] - 2026-09-07

### Corrigido
- Ícone oficial aplicado aos recursos usados pelo launcher Android.
- A primeira execução agora oferece a restauração de backup da versão web antes do cadastro.
- `versionCode` Android elevado para `21901`, permitindo atualizar o APK 2.19.0.

## [2.19.0] - 2026-09-07

### Adicionado
- Estrutura de empacotamento Android com Capacitor: configuração, preparação dos arquivos web e
  comandos npm para sincronizar, abrir e gerar o APK.
- Guia de publicação Android com pré-requisitos e comandos reproduzíveis.

### Alterado
- O service worker continua ativo no site/PWA, mas é desativado no contêiner nativo, que já
  recebe os arquivos locais versionados no momento do empacotamento.

## [2.18.1] - 2026-09-07

### Corrigido
- A importação de backup agora valida todas as chaves e os dados JSON antes de substituir o
  armazenamento local, impedindo uma restauração parcial com arquivo inválido ou corrompido.
- O service worker ignora requisições que não podem ser guardadas no Cache Storage e aguarda as
  gravações de cache; também passa a descartar respostas de erro.

### Alterado
- Cache offline renovado para `treino-cache-v2.18.1`, garantindo a limpeza do cache anterior na
  atualização do PWA instalado.

## [2.18.0] - 2026-09-01

Importador do plano gerado por IA. Escrito depois — e só depois — de duas respostas reais de
modelos diferentes (Claude e ChatGPT). Cada tolerância do interpretador existe porque uma
amostra a exigiu.

### Adicionado
- **Passo 2 na tela do prompt**: campo para colar a resposta da IA e botão "Ler plano".
- **Interpretador do bloco** (`extrairBlocosDoPlano`, `parseBlocoDoPlano`, `parsePlanoDaIA`):
  - `DIA` e `EX` são os delimitadores de registro, **não a quebra de linha**. Uma das amostras
    chegou com o bloco inteiro numa única linha, porque o markdown do chat colapsou as quebras;
    um `split('\n')` teria devolvido um registro só.
  - Reconhecimento tolerante dos delimitadores (`=PLANO=`, `===PLANO===`, `[PLANO]`): a mesma
    amostra veio com os sinais de igual mastigados, já que uma linha de `===` é marcação de
    título em markdown.
  - **Com mais de um bloco no texto, vence o que tem mais exercícios.** O próprio prompt carrega
    um bloco de exemplo; quem colar a conversa inteira faria um interpretador ingênuo importar o
    exemplo no lugar do plano. Verificado: colando prompt + resposta, escolhe os 36 exercícios e
    não os 4 do exemplo.
  - Campos faltando caem em padrões; tipo desconhecido vira `forca` com aviso; exercício sem dia
    ou sem nome é descartado com aviso.
- **Tela de conferência** (`aiImportOverlay`): resumo, o que foi adaptado, a lista dia a dia com
  séries e marcação de reserva, e o nome do plano. Nada é criado antes da confirmação.
- **Criação como plano novo.** `applyAIPlan()` sempre gera um `makeId('profile')`; nenhum plano
  existente é tocado e o plano ativo não muda.

### Mapeamento para as estruturas do app
- `alternativa` (6º campo) → `backups[0]`, alimentando o botão de trocar exercício que já existe.
  O tipo da reserva sai de `isCardioExerciseName()`.
- `cardio` → `type: 'cardio'` com `targetDuration` nos minutos, e **`optional: true`**: é o
  exercício que se faz quando sobra tempo, e travar a conclusão do treino por causa dele foi
  exatamente o problema resolvido na 2.17.0.
- `tempo` → `forca` com os segundos no lugar das repetições. Mandar para `cardio` somaria segundos
  como se fossem minutos e sujaria o volume e a estimativa de calorias. A adaptação é declarada na
  tela de conferência, não decidida em silêncio.
- Dias acima de `MAX_EXERCISES_PER_DAY` (10) são truncados, com aviso nomeando o dia e quantos
  ficaram de fora.

### Notas
- Verificado com as respostas reais das duas IAs, e o interpretador em JS bate exatamente com o
  protótipo em Python (`scratchpad/parser_v2.py`):
  - Claude: 6 dias, 36 exercícios, 12 com reserva, 2 exercícios em segundos adaptados.
  - ChatGPT: 6 dias, 36 exercícios, 6 com reserva, 6 cardios marcados como opcionais.
  - Conversa inteira colada (prompt + resposta): 2 blocos encontrados, escolheu o certo.
  - Zero avisos de parse nas três entradas.
- Fluxo completo verificado até o fim: plano criado → ativado → 6 cards renderizados com o selo
  "Opcional" no cardio e a reserva no botão de trocar → marcar só os 5 obrigatórios dispara o
  check-in automático e grava 5 exercícios, deixando o cardio de fora.
- Entradas inválidas (texto sem bloco, campo vazio) não abrem a tela de conferência.
- **Observação sobre as amostras:** o arquivo enviado trazia três seções, mas a primeira era o
  próprio prompt, não uma resposta. O interpretador foi validado contra duas respostas reais, de
  dois modelos distintos — o suficiente para separar formato estável de comportamento de um
  modelo só.

## [2.17.2] - 2026-08-31

Segunda rodada de ajustes a partir de uma resposta real — desta vez ao prompt da 2.17.1, que
funcionou bem no conteúdo e mal no transporte.

### O que a amostra provou
- **O bloco chegou em uma linha só.** O markdown do chat colapsou todas as quebras de linha: as
  6 linhas `DIA` e as 42 linhas `EX` viraram um parágrafo contínuo.
- **Os delimitadores foram mastigados:** `===PLANO===` chegou como `=PLANO=`, `===FIM===` como
  `=FIM=`. Uma linha de `===` em markdown é marcação de título, e parte dos sinais foi consumida.
- O conteúdo, porém, obedeceu tudo: dias da semana em vez de "Dia 1", um número único de
  repetições, `tempo | 3 | 45` para a prancha, 25 séries por sessão (exatamente a conta de 2 min
  por série + 10 de aquecimento que o prompt pediu), e "Atenção articular / Alternativa segura"
  em 13 exercícios, sem nenhuma observação ter sido preenchida.

### Alterado
- **O bloco passa a ser pedido dentro de ``` (bloco de código)**, que preserva as quebras de linha
  em qualquer chat, e os delimitadores viraram `[PLANO]` / `[FIM]` — colchetes são inertes em
  markdown, `===` não é.
- **Sexto campo em `EX`: a alternativa mais segura.** Era a informação mais valiosa da resposta e
  ficava só na prosa, perdida na importação. Vai alimentar `backups[0]` de cada exercício — o
  botão de trocar exercício que já existe.
- O prompt passou a dizer explicitamente que dias de descanso não entram no bloco. A amostra já
  tinha acertado isso sozinha (omitiu o domingo), mas era sorte, não instrução.

### Notas
- Protótipo do interpretador escrito e rodado contra a amostra real (`scratchpad/parser_proto.py`,
  amostra em `scratchpad/amostras/gemini_2.txt`). Resultado: 6 dias, 42 exercícios, 25 séries por
  dia, zero avisos, `tempo` reconhecido.
- **Requisito de projeto que a amostra impôs:** `DIA` e `EX` são os delimitadores de registro, não
  a quebra de linha, e o reconhecimento do bloco tolera qualquer quantidade de `=` ou `[` em volta
  das palavras `PLANO` e `FIM`. Um parser baseado em `split('\n')` teria devolvido um único
  registro gigante nesta amostra.
- O protótipo foi verificado nos dois formatos: a amostra achatada de 5 campos e o formato novo,
  em bloco de código, com 6 campos, `cardio` e `tempo`.
- Ainda falta uma amostra de outra IA antes de escrever o importador de verdade. As duas amostras
  que existem são do mesmo modelo.

## [2.17.1] - 2026-08-31

Ajustes no gerador de prompt a partir de um teste real: a resposta de uma IA ao prompt da 2.16.0,
com o treino atual desligado e as observações vazias.

### Adicionado
- **Bloco estruturado no fim do prompt.** A IA passa a repetir o plano em formato fixo, delimitado
  por `===PLANO===` e `===FIM===`:

      DIA | SEG | Push A | Peito, Ombros e Tríceps
      EX | Supino Reto com Barra | forca | 4 | 8 |
      EX | Prancha Abdominal | tempo | 3 | 45 |

  Campos de `EX`: nome, tipo, séries, repetições, carga. O tipo é `forca`, `tempo` (contado em
  segundos) ou `cardio` (em minutos), e nesses dois o campo de repetições recebe os segundos ou
  minutos. É o que vai permitir o importador da próxima versão ler o plano em vez de adivinhá-lo.
  O exemplo já inclui uma linha `tempo`, que é o caso que a prosa livre resolve pior.
- **Aviso na tela quando as observações estão vazias** (`aiNotesWarning`), explicando o que se
  perde. A maioria vai copiar sem preencher — o aviso é para quem olha, e a mudança abaixo é para
  quem não olha.

### Alterado
- **Regras agora são montadas e numeradas conforme o que foi enviado.** "NÃO invente cargas para
  os exercícios que eu já faço" só aparece quando o treino atual foi de fato incluído; sem isso
  era uma referência solta a dados que a IA nunca recebeu.
- **Observações vazias deixaram de significar seção ausente.** O prompt passa a dizer
  explicitamente que nenhuma limitação foi informada e a pedir que a IA aponte os exercícios mais
  exigentes para coluna, joelho e ombro, com alternativa para cada um. No teste, sem observações,
  vieram agachamento livre, passada com halteres, stiff com barra e abdominal na barra fixa — para
  um usuário cujo plano real se chama "Legs A (Adaptado ao Joelho)" e cuja descrição de perfil diz
  "adaptado a escoliose e joelho".
- Nova regra: um número único de repetições, nunca faixa. `targetReps` é um inteiro, e "8 a 10"
  exigiria escolher o piso na importação.
- Nova regra: dimensionar o dia pelo tempo informado, com a aritmética explícita (≈2 min por série
  contando descanso, 10 min de aquecimento). O teste veio com 7 exercícios e 23 séries para uma
  sessão declarada de 60 minutos.
- O plano legível passou a ser pedido com **dia da semana**, não "Dia 1..Dia 6" — as chaves do app
  são SEG..DOM.

### Notas
- `MAX_EXERCISES_PER_DAY` é 10; os 7 exercícios por dia do teste cabem sem truncar.
- Verificados os quatro estados do prompt: com e sem treino atual, com e sem observações. A
  contagem de regras cai de 7 para 6 quando o treino é omitido, com a renumeração correta, e a
  regra de observações troca de texto conforme o campo esteja preenchido ou não.
- Lacuna conhecida do modelo de dados, registrada para o importador: não existe exercício de força
  medido em tempo (a prancha do teste). Vira `forca` com o número em segundos ou `cardio`; nenhuma
  das duas é limpa, e a decisão deve aparecer na tela de conferência da importação.
- Falta uma segunda amostra, de outra IA, antes de escrever o interpretador — com uma só não dá
  para separar o que é formato estável do que era jeito do Gemini.

## [2.17.0] - 2026-08-31

### Adicionado
- **Exercício opcional** (`ex.optional`). O conceito já existia no nível do dia (`dia.optional`);
  faltava no nível do exercício. `requiredExercisesOf()` filtra os obrigatórios e
  `areAllExercisesDoneForActiveWorkout()` passou a considerar só eles.
  - Guarda-costas para um dia composto **só** de opcionais: com a lista de obrigatórios vazia,
    `every()` devolveria `true` de imediato e o check-in aconteceria sem que nada tivesse sido
    feito. Nesse caso exige-se ao menos um exercício marcado.
  - A contagem do aviso de treino incompleto ("X de Y exercícios") também ignora opcionais —
    dizer "3 de 4" por causa de um opcional pulado sugeriria um treino incompleto que está
    completo.
  - Botão no editor ao lado do seletor de tipo, selo `☆ Opcional` no card, e o campo acompanha
    a duplicação de plano (já coberto pelo `Object.assign` existente).
- **Calendário de treinos** em Perfil > Progresso (`renderWorkoutCalendar`, `changeCalendarMonth`,
  `calendarBounds`). Semana começa na segunda, igual à tira de check-in. Dias com treino de força
  em verde com o volume abreviado, dias só de cardio em azul, hoje com borda azul. Toque abre o
  `openWorkoutDay` que já existia — a camada de dados não precisou de nada novo.
  - Navegação limitada ao intervalo entre o primeiro registro e o mês atual. O clamp vive dentro
    de `changeCalendarMonth`, não só no estado `disabled` dos botões: um botão desabilitado
    impede o clique, mas não impede uma segunda chamada já engatilhada nem outro caminho que
    venha a chamar a função.
- **Gasto calórico estimado por treino** (`estimateWorkoutCalories`). Fórmula `MET × peso × horas`,
  com `MET_FORCA = 5.0` e MET de cardio derivado da velocidade quando há distância registrada
  (3,5 para caminhada até 12,5 para corrida acima de 12 km/h).
  - Aparece no detalhe do dia, no resumo copiável do dia e no relatório de finalização.
  - Sem peso cadastrado não há estimativa: devolve `null` em vez de chutar um padrão, que daria
    um número com cara de pessoal sem ser.
  - Piso de duração: o cronômetro só começa quando você mexe em algum valor, então quem marca
    tudo no fim registra 2 minutos para uma hora de treino. O tempo calculado pelas séries e
    pelo descanso é um piso físico — não dá para fazer doze séries com noventa segundos de
    intervalo em dois minutos —, então uma medição abaixo de metade dele é descartada em favor
    da estimativa, e o rótulo passa a dizer que a duração foi calculada, não medida.

### Alterado
- `workoutHistoryList` ganhou `max-h-80 overflow-y-auto`. Era a única lista longa da aba sem
  limite de altura — `weightHistoryList` já tinha `max-h-64` desde sempre.

### Corrigido
- **Três classes usadas mas ausentes do CSS purgado**, todas anteriores a esta versão:
  - `opacity-50`: séries marcadas como concluídas deveriam escurecer e nunca escureciam.
  - `opacity-30`: as setas de reordenar exercício no editor não apagavam quando não havia para
    onde mover.
  - `active:bg-rose-500`: o botão de confirmação destrutiva não tinha cor de pressionado.
- **A auditoria de CSS não enxergava metade das classes.** `audit_css2.py` lia apenas
  `class="..."` e **descartava** o conteúdo de cada `${...}` — e boa parte das classes deste app
  é escolhida por ternário dentro da interpolação. Foi assim que as três acima passaram, e foi
  assim que `ring-1`/`ring-blue-500` quase entraram nesta versão (nenhuma regra `.ring-` existe
  no CSS purgado; a marcação de "hoje" no calendário passou a usar `border-blue-500`).
  `audit_css3.py` passa a varrer também as strings dentro das interpolações, os
  `classList.add/remove/toggle` e as atribuições de `className`, filtrando por prefixos de
  utilitário. Encontrou as quatro pendências de imediato.

### Notas
- Verificado com dados controlados: conclusão do treino com o opcional pulado (check-in
  automático dispara, 3 de 4 exercícios gravados, o opcional não entra no histórico), dia
  composto só de opcionais (não se dá por concluído sozinho), calendário em três meses com
  contagens e volumes conferidos, alinhamento do primeiro dia (1/8/2026 é sábado → 5 células
  vazias), limites de navegação, e a estimativa de calorias contra o cálculo manual: 75 min →
  521 kcal (`5,0 × 83,3 × 1,25`), cardio de 4,5 km em 30 min → 375 kcal (`9,0 × 83,3 × 0,5`).
- Auditoria final: 0 classes ausentes em 437 conferidas. Nenhuma função sem uso.

## [2.16.0] - 2026-08-31

### Adicionado
- **Gerador de prompt para IA** (`aiPlanOverlay`, aberto pelo botão "Montar treino com IA" na aba
  Planos). Monta um texto com o perfil, o objetivo, a disponibilidade, o plano atual e o volume
  recente, para o usuário colar na IA que preferir. O app não faz nenhuma chamada de rede: sem
  chave de API, sem servidor, sem custo por usuário, e nenhum dado sai do aparelho por conta
  própria.
  - `buildAIPrompt()` monta o texto; `buildCurrentPlanLines()` e `buildVolumeLines()` montam as
    seções de treino e volume.
  - O plano atual usa a **carga real do histórico** (`getLastSessionForExercise` + `describeEntry`),
    não a meta cadastrada — é a diferença entre a IA propor a partir do que a pessoa levanta e
    propor a partir de um número digitado uma vez e nunca mais.
  - Exercícios sem histórico saem marcados como "(ainda não registrado)", e o texto explica a
    distinção. Dizer que tudo ali é carga real seria falso para quem acabou de montar o plano.
  - Objetivo pré-selecionado pela distância até o peso alvo (`alvo < peso - 1` → emagrecimento,
    `alvo > peso + 1` → hipertrofia, senão recomposição). É só um ponto de partida.
  - Dois interruptores: incluir dados de saúde e incluir o treino atual. Desligar o primeiro
    remove a seção inteira — verificado que peso, idade e IMC não sobram em nenhum outro ponto
    do texto.
  - A instrução pedida à IA inclui não inventar cargas para exercícios já em uso, escrever
    "definir na prática" para exercícios novos, e avisar o usuário caso algum dado indique
    procurar um profissional antes.
- **Seletor de faixa nos gráficos** (`chartRangeControls`, `applyChartRange`, `getChartRange`,
  `setChartRange`): "Mostrar 5 · 7 · Tudo" nos três gráficos de linha. A escolha é por gráfico e
  fica em `settings.chartRange`, já coberto por `BACKUP_KEYS` via `treino_settings`.

### Alterado
- O gráfico de peso passou a usar o histórico **completo**, não os 15 registros da lista abaixo
  dele. "Tudo" mostrando 15 seria mentira para quem já registrou mais que isso. A lista segue
  limitada a 15 linhas.
- No modal de evolução, a variação total ("desde a primeira sessão") continua calculada sobre a
  lista inteira mesmo com o gráfico recortado — é o que o rótulo promete, e recortar a vista não
  muda de onde a pessoa partiu.
- O rótulo central do gráfico semanal deixou de ser "8 semanas" fixo e passou a refletir a faixa.

### Corrigido
- **O controle de faixa sumia junto com o gráfico no volume semanal.** Esse gráfico só é desenhado
  quando há ao menos duas semanas com treino; com a faixa em 5 e treinos esparsos, a condição
  falhava, o bloco inteiro sumia e levava o próprio seletor junto — deixando o usuário preso na
  faixa curta sem caminho de volta para "Tudo". O controle passou a ser emitido fora do bloco
  condicional, e o vazio ganhou uma explicação ("Você treinou em menos de duas das últimas N
  semanas"), com texto diferente quando a faixa já é "Tudo" — sugerir um período maior não faz
  sentido quando não existe período maior.

### Notas
- Verificado com dados controlados: 8 registros de peso e 8 semanas de volume (faixas 5/7/8 com
  os pontos e rótulos de data corretos em cada uma), 60 sessões de um exercício, e a volta de
  "5" para "Tudo" pelo próprio controle. Prompt conferido com os dois interruptores ligados,
  desligados, com observações preenchidas e com objetivo e dias alterados.
- Duas classes precisaram ser definidas à mão no CSS purgado: `justify-end` e `mr-1`. Auditoria
  final com 0 classes órfãs.

## [2.15.1] - 2026-08-31

### Adicionado
- **Pontos consultáveis em todos os gráficos de linha.** `renderSparkline()` passa a aceitar
  `options.tips` — uma legenda por valor. Quando informada, o gráfico desenha um ponto por
  registro e responde ao toque exibindo a legenda do ponto mais próximo, com bolinha destacada
  e guia vertical marcando qual é.
- `chartHint()`: linha de apoio ("toque no gráfico para ver cada registro") emitida pelas
  chamadas, abaixo das datas. Sem ela os pontos não anunciam que são consultáveis.
- Legendas definidas em cada chamada, com o conteúdo que faz sentido para aquele gráfico:
  - peso/IMC → `01/06/2026 · 88kg · IMC 28.7`
  - volume semanal → `13/07 a 19/07 · 2.613 kg · 2 treinos` (ou `· sem treino`)
  - evolução do exercício → `02/03/2026 · 10/9 · 40kg` (via `describeEntry`)

### Alterado
- **Os pontos são elementos HTML posicionados sobre o SVG, não `<circle>`.** O gráfico usa
  `preserveAspectRatio="none"` para ocupar toda a largura disponível, o que esticaria qualquer
  círculo em elipse. Como a altura é fixa, o `y` do ponto já está em pixels e o `x` vira
  porcentagem — a posição fica exata em qualquer largura de tela. O `<circle>` do último ponto
  foi removido do SVG.
- `renderSparkline()` passou a filtrar valor e legenda em par. Descartar um valor inválido sem
  descartar a legenda correspondente deslocaria todas as datas seguintes em uma posição.
- O toque é capturado no contêiner do gráfico, não nas bolinhas: com muitos registros elas
  ficam a poucos pixels uma da outra e acertar uma delas no celular seria sorte. O índice é
  resolvido pela distância horizontal ao ponto mais próximo.
- Degradação por densidade: com `stepX < 8px` (acima de ~35 registros) só o último ponto é
  desenhado, para as bolinhas não virarem uma faixa contínua. A consulta ao toque continua
  funcionando em todos os registros.
- `positionBubble()` extraída de `showNameTooltip()` e agora compartilhada com os gráficos —
  mesma lógica de prender a bolha dentro da tela, abaixo do alvo quando cabe e acima quando não.
- `hideNameTooltip()` apaga também a marcação do ponto (`[data-sel]`, `[data-guia]`): deixá-la
  acesa apontaria para uma informação que já não está na tela.
- O `<svg>` recebeu `display:block`, e todo o posicionamento dos pontos usa estilo inline —
  sem classes novas, sem risco de regra ausente no CSS purgado.

### Notas
- `sparkSeries` guarda os pontos de cada gráfico desenhado, com o id do elemento como chave.
  Séries de gráficos que saíram da tela são descartadas no render seguinte, para o mapa não
  crescer a cada reabertura da aba.
- Verificado com dados controlados: 6 registros de peso (toque em 0%, 20%, 45%, 62%, 85% e 100%
  da largura devolveu os 6 registros na ordem correta), 8 semanas de volume e 60 sessões do
  mesmo exercício (caso denso, `stepX` 4,5px). Regressão da bolha de nome truncado conferida.
- Auditoria de CSS: 0 classes órfãs. Nenhuma função sem uso.
- O único erro de console no ambiente de teste é a recusa do painel de preview em registrar o
  service worker (`sw.js` responde HTTP 200 normalmente) — não vem do app.

## [2.15.0] - 2026-08-27
### Adicionado
- **Volume semanal** em Perfil > Progresso (`buildWeeklyVolume()`, `renderWeeklyVolume()`,
  `getMondayOf()`). O app ja tinha volume por treino e o acumulado de sempre (conquistas),
  mas faltava a escala do meio — a semana —, que e onde a progressao de carga aparece: uma
  sessao isolada oscila por sono, alimentacao e humor, enquanto a soma semanal mostra
  tendencia
- Exibe volume desta semana, da semana passada, a variacao percentual entre elas, a
  contagem de treinos de cada uma, e um grafico das ultimas 8 semanas reaproveitando
  `renderSparkline()`
- Semana vai de **segunda a domingo**, coerente com `getMondayOfCurrentWeek()` e com o
  calendario de check-ins. `getMondayOf()` resolve a segunda de qualquer data com
  `T12:00:00`, para o fuso nao empurrar para o dia anterior — o caso critico e o domingo,
  que pertence a semana iniciada na segunda **anterior** (verificado)
- Semanas sem treino aparecem como zero em vez de sumirem: uma pausa e informacao sobre o
  treino, nao ausencia de dado. O grafico so e desenhado com duas ou mais semanas treinadas

### Notas
- Casos de borda tratados e verificados: sem nenhum treino (mensagem explicativa em vez de
  zeros), primeira semana de uso (**sem** comparacao — "retomada" so aparece se houve treino
  em alguma semana anterior, senao nao ha o que retomar), semana atual ainda sem treino
  (aviso proprio), e treino so de cardio (conta como treino, volume fica em "--")
- Recalculado ao abrir a aba, ao finalizar um treino, ao concluir pelo check-in automatico e
  apos correcoes no historico
- Desempenho: 2,5 ms com 400 sessoes cobrindo dois anos
- `CACHE_NAME`: `treino-cache-v37` -> `treino-cache-v38`

## [2.14.1] - 2026-08-27
### Alterado
- **`RELEASE_NOTES` podado de 32 para 8 versoes** (22,6 KB -> 7,8 KB). O array e baixado
  junto com o app a cada atualizacao, mas `RELEASE_NOTES_NA_TELA` exibe apenas 5 entradas —
  as demais eram texto que nunca chegava a tela. As 8 mantidas dao folga para quem passou
  algumas versoes sem atualizar. O historico completo permanece **neste arquivo**, que e
  onde ele deve viver
- Ao publicar novas versoes, remover as entradas mais antigas do array para ele nao voltar a
  crescer indefinidamente
- `CACHE_NAME`: `treino-cache-v36` -> `treino-cache-v37`

## [2.14.0] - 2026-08-26

### Alterado
- **Card do exercicio enxugado.** Medido antes: cards de 643 a 737px numa tela de 812px, com
  a pagina inteira em 4.292px — 5,3 telas de rolagem para um treino de 4 exercicios. Depois:
  555 a 582px e 3.834px, ou 4,7 telas. Reducao de 123px por card
- **Aviso unico no lugar de dois.** O card exibia `getPersistentLoadBadge()` (referencia da
  ultima sessao) e logo abaixo `getProgressionAlert()` (avaliacao das repeticoes atuais),
  somando 100px. Como a 2.11.0 passou a pre-preencher as repeticoes com as da sessao
  anterior, os dois avaliavam o mesmo numero e concluiam a mesma coisa. Agora e um bloco so
  (54px), e a sugestao usa o estado **atual** do card: alterar as repeticoes durante o treino
  muda a recomendacao, comportamento que antes pertencia ao segundo bloco.
  `getProgressionAlert()` ficou sem uso e foi removida
- **Dica do exercicio recolhida por padrao** (`hintsOpen`, `toggleExerciseHint()`): ocupava
  50px fixos em todo card que tem uma, com texto que se le uma vez e se decora. Vira um botao
  de 15px que abre sob demanda. Exercicios sem dica nao mostram nada
- **Campo de observacao sob demanda** (`notesOpen`, `openExerciseNote()`): 38px permanentes
  para algo raramente usado durante o treino. Agora um botao de 15px abre o campo e ja
  posiciona o cursor. Observacao ja preenchida continua visivel sem precisar abrir, e
  sobrevive a recolher e reabrir o card
- Ambos os estados sao reiniciados ao trocar de dia ou de treino

### Alterado (interno)
- `CACHE_NAME`: `treino-cache-v35` -> `treino-cache-v36`

## [2.13.1] - 2026-08-25
### Corrigido
- **Treino nao entrava em "Treinos realizados" — causa real.** As correcoes de 2.9.1, 2.10.1
  e 2.13.0 atacaram problemas legitimos de renderizacao e ordenacao, mas nao este, que e o
  que o usuario estava vivendo. `recordSession()` era chamada de **um unico lugar**: dentro
  de `finalizeWorkout()`. Concluir todos os exercicios disparava o check-in automatico em
  `toggleDone()`, que gravava `checkins`, concedia XP cheio, marcava o calendario e exibia
  "Treino completo! Check-in automatico realizado" — **sem escrever nada no `sessionLog`**.
  Quem considerava o treino encerrado ao marcar a ultima serie, sem tocar em "Finalizar
  Treino", ficava com check-in e XP mas historico vazio.
  Reproduzido em teste: apos marcar todas as series, `checkins` presente, XP 100, calendario
  marcado, **sessoes gravadas: 0**
- `recordWorkoutSessions()` extraida de `finalizeWorkout()` e chamada tambem pelo check-in
  automatico. `recordSession()` mantem um registro por exercicio por dia, entao acionar os
  dois caminhos atualiza em vez de duplicar (verificado). A opcao `apenasConcluidos` faz o
  check-in automatico registrar so o que foi realmente marcado, enquanto o botao Finalizar
  segue gravando o treino inteiro
- A duracao do treino tambem passa a ser fechada pelo check-in automatico
- O botao "Finalizar Treino" continua gerando o resumo copiavel, mas deixou de ser condicao
  para o treino existir no historico

### Notas
- Treinos de dias anteriores concluidos sem o botao Finalizar **nao sao recuperaveis**: eles
  nunca chegaram a ser gravados. O teste de migracao da 2.11.0 para a 2.13.0 mostrou os dados
  intactos justamente porque naquele teste o botao havia sido acionado — o que mascarou este
  caminho
- `CACHE_NAME`: `treino-cache-v34` -> `treino-cache-v35`

## [2.13.0] - 2026-08-25
### Corrigido
- **Treino de hoje nao aparecia em Perfil > Progresso** (relatado em uso real, com a lista
  parada em 18/08). `renderWorkoutHistory()` so era chamada por `renderPerfilView()`, ou seja,
  ao **entrar** na aba Perfil. Navegar entre as sub-abas Dados / Saude / Progresso apenas
  alternava a visibilidade dos blocos e reexibia a lista montada anteriormente, e
  `finalizeWorkout()` nao avisava nenhuma tela. Reproduzido em teste: apos finalizar um
  treino, o contador seguia marcando 5 de 6 dias existentes.
  Agora `switchPerfilSubTab('progresso')` remonta a lista, o grafico de peso e o roadmap;
  `finalizeWorkout()` invalida `workoutHistoryCache` e redesenha se a aba estiver visivel; e
  o retorno do segundo plano (`visibilitychange`) faz o mesmo, cobrindo o app que fica dias
  aberto sem recarregar

### Adicionado
- **Conquistas por volume acumulado**: Kaioken (10.000 kg), Kaioken x3 (30.000 kg),
  Kaioken x10 (100.000 kg) e Super Saiyajin (1.000.000 kg). `getTotalVolume()` percorre todo
  o `sessionLog` somando `sessionVolume()` de cada sessao, entao registros nos dois formatos
  contam igual e o historico ja existente vale desde a instalacao desta versao
- O total e memorizado em `volumeTotalCache` porque as conquistas sao verificadas com
  frequencia: medido 3,7 ms para 6.000 entradas na primeira chamada e leitura imediata nas
  seguintes. **A invalidacao mora dentro de `saveJSON()`** — a primeira versao espalhava
  `invalidateVolumeCache()` por cada ponto de gravacao, o que dependia de lembrar de chama-la
  e teria deixado o cache velho no dia em que um caminho novo esquecesse
- **Bolha com o nome completo do exercicio** (`showNameTooltip()`): nomes longos sao cortados
  no card, porque os botoes de trocar, concluir e recolher ocupam a largura a direita. Tocar
  no titulo abre uma bolha com o texto inteiro. So aparece quando o nome **esta** truncado
  (`scrollWidth > clientWidth`), usa `stopPropagation()` para nao recolher o card junto, e a
  posicao e presa dentro da tela nos dois eixos — sem o limite vertical, tocar num card
  abaixo da dobra colocava a bolha fora da area visivel. Fecha ao rolar, ao tocar fora ou
  sozinha apos 3,5s. Vale tambem no detalhe do dia, onde os nomes tambem sao truncados

### Alterado
- `CACHE_NAME`: `treino-cache-v33` -> `treino-cache-v34`

## [2.12.0] - 2026-08-25
### Adicionado
- **Correcao de registros do historico** (`openEditEntry()`, `saveEditedEntry()`,
  `deleteEditedEntry()`). Ate aqui **nada** do que fosse gravado podia ser alterado: uma carga
  digitada errada virava recorde pessoal permanente e achatava o grafico de evolucao, sem
  saida. Reproduzido em teste: um registro de 600kg entre valores de 40-45kg elevava o
  recorde para 600kg e o volume do dia para 6.810kg; apos a correcao, 45kg e 1.260kg
- O editor abre pelo lapis em cada linha do historico do exercicio (modal de evolucao) e em
  cada exercicio do detalhe do dia. Permite ajustar repeticoes e carga de cada serie,
  adicionar e remover series, e mostra o volume recalculado ao vivo
- **Registros no formato antigo sao convertidos ao serem editados.** Diferente da conversao
  automatica — que a 2.11.0 evitou de proposito —, aqui os valores foram exibidos e
  confirmados pelo usuario, entao gravar como `series[]` reflete o que ele declarou
- **Apagar um registro isolado**, preservando o restante do treino daquele dia
- **Desfazer um treino inteiro** (`undoWorkoutDay()`): remove as sessoes da data em todas as
  chaves do log, o check-in, o `dailyCompletion`, o `workoutMeta`, e **devolve o XP** via
  `revokeCheckinXP()` (verificado: 0 -> 50 ao finalizar -> 0 ao desfazer). Sendo o dia de
  hoje, limpa o rascunho e reabre os exercicios na tela. Registros de outras datas ficam
  intactos
- **Apagar entrada do historico de peso** (`deleteWeightEntry()`), pelo mesmo motivo: um peso
  digitado errado distorcia o grafico e o calculo de progresso rumo a meta
- `syncExerciseHistoryFor()` mantem `exerciseHistory` — que alimenta os badges de "ultima
  vez" — apontando para o registro mais recente depois de qualquer edicao ou remocao
- `refreshHistoryViews()` redesenha o que estiver aberto apos uma correcao, usando os
  contextos `progressContext` e `workoutDayContext` introduzidos para isso

### Notas
- No modal de evolucao, o lapis so aparece em registros da propria chave. Sessoes trazidas de
  outro plano pela unificacao por nome (2.8.0) pertencem a outra trilha e devem ser corrigidas
  no contexto delas, para a edicao nao gravar no lugar errado
- `CACHE_NAME`: `treino-cache-v32` -> `treino-cache-v33`

## [2.11.0] - 2026-08-25
### Adicionado
- **Registro por serie (etapa 2)**. Ate aqui um exercicio era gravado com um unico valor para
  todas as series (`{ sets: 3, reps: 10, weight: 40 }`), entao um treino em piramide 12/10/8
  virava "3x10" — numero que nao correspondia a nenhuma serie executada. Agora cada serie tem
  repeticoes e carga proprias (`series: [{reps,weight}, ...]`)
- **Os dois formatos convivem.** `getEntrySeries()` normaliza a leitura: registro novo devolve
  as series como estao, registro antigo e representado como N series identicas apenas para
  calculo. **Nada e convertido no disco** — transformar "3x10" em tres series iguais
  inventaria uma uniformidade que talvez nunca tenha existido. `describeEntry()` resume
  qualquer um dos dois ("3x10 · 40kg" quando uniforme, "12/10/8 · 42.5-40kg" quando varia)
- **Pre-preenchimento serie a serie** (`buildSeriesFromHistory()`): a sessao anterior e
  reproduzida na ordem — quem fez 12/10/8 encontra 12/10/8 sugerido, nao tres series iguais.
  Series alem do historico herdam a ultima conhecida
- **Protecao contra erro de digitacao** (`isSuspiciousWeight()`, `confirmSuspiciousWeight()`):
  uma carga acima de 2,5x o maior registro daquele exercicio abre confirmacao antes de ser
  aceita, sugerindo o valor com um digito a menos quando ele fica proximo do historico
  (600 -> "Voce quis dizer 60kg?"). Calibrado para nao atrapalhar progressao real: com
  historico de 40kg, os valores 45, 60, 85 e 100 passam sem perguntar; 400 e 600 alertam.
  Sem historico algum, so barra acima de 500kg. Existe porque hoje **nao ha como corrigir um
  registro** — um valor errado vira recorde pessoal permanente e achata o grafico de evolucao
  (medido: uma curva de 52px de amplitude cai para 1,2px com um unico outlier)
- `adjustSeries()` e `updateSeriesField()` editam uma serie isolada; `syncLegacyFields()`
  mantem `sets`/`reps`/`weight` coerentes com as series, porque badges, resumo e o formato
  gravado ainda os utilizam

### Alterado
- **Volume total passou a somar serie a serie** em vez de multiplicar media por quantidade.
  Com cargas diferentes entre series o resultado antigo nao correspondia ao trabalho feito:
  12x40 + 10x40 + 8x37.5 = 1.180kg, e nao 3 x 10 x 40 = 1.200kg
- **Recorde pessoal considera a melhor serie** da sessao (`bestSeriesOf()`), nao mais um valor
  unico do exercicio. `getPersonalRecordFromList()` devolve a sessao com a serie recordista
  destacada em `recordSeries`
- **Card do exercicio** passa a mostrar uma linha por serie — numero, repeticoes, carga e o
  botao de concluir — com a linha esmaecendo ao ser concluida. Adicionar e remover series
  passou para o cabecalho do bloco
- **Bloco antigo de Series/Reps/Carga deixou de existir como estava.** Com a lista por serie,
  ele passou a editar exatamente os mesmos valores num segundo lugar: o card ficou com dois
  controles concorrentes e 812px de altura. Em vez de remove-lo, virou "Carga para todas as
  series" — o gesto de quem decide subir tudo de uma vez, que a lista sozinha faria em tres
  edicoes. Quantidade de series e repeticoes saíram dali porque agora pertencem a cada linha.
  Card voltou para 639px. `applyWeightToAll()` e `setWeightForAll()` cuidam do lote;
  `updateWeightDirectly()` ficou sem uso e foi removida, e `adjustValue()` perdeu os ramos de
  `reps` e `weight`, que apontavam para elementos que nao existem mais
- A conquista "Os Pesos de Rock Lee" (salto de 10kg de uma vez) passou a ser observada no
  ajuste em lote, que e onde esse gesto acontece agora
- `state.seriesDone` (array de booleanos da 2.7.0) foi absorvido por `state.series[i].done`.
  `getSeriesDone()` detecta rascunhos no formato anterior e migra uma unica vez, para quem
  estivesse no meio de um treino ao atualizar nao perder as series ja marcadas
- Badges, resumo do treino, historico por data, detalhe do dia e modal de evolucao passaram a
  usar `describeEntry()`, funcionando igual com registros de qualquer um dos formatos
- `CACHE_NAME`: `treino-cache-v31` -> `treino-cache-v32`

### Notas
- A tela de Novidades abre pedindo que o usuario exporte um backup antes de seguir. Nao ha
  conversao de dados nesta versao, mas e a maior mudanca de formato ate hoje e ha usuarios de
  teste com dados proprios em outros aparelhos

## [2.10.1] - 2026-08-25
### Corrigido
- **Treino finalizado nao entrava no historico** (relatado em uso real). `recordSession()`
  ordenava a lista com `a.date.localeCompare(b.date)`; bastava **uma** entrada antiga sem
  `date` no log daquele exercicio para o comparador receber `undefined` e lancar TypeError.
  A excecao subia pelo `forEach` de `finalizeWorkout()` e abortava a funcao **antes** dos
  `saveJSON()` — reproduzido em teste: com 4 entradas corrompidas, apenas 1 dos 4 exercicios
  foi processado, `treino_session_log` nao foi gravado no disco e o relatorio nem chegou a
  ser exibido. Do lado do usuario, o treino aparecia concluido na tela mas sumia do historico
- **Treinos fora de ordem na lista** — mesma origem. `entryDateKey()` normaliza a data
  (aceita string ou `Date`, descarta o resto) e `compareByDate()` substitui `localeCompare`
  por comparacao direta de string, que e o correto para datas ISO e nao quebra com valores
  inesperados. Aplicado tambem ao historico de peso corporal, que tinha a mesma fragilidade
- `finalizeWorkout()` passou a isolar cada exercicio em `try/catch`: uma falha pontual nao
  impede os demais de serem gravados, e os nomes afetados sao informados por toast em vez de
  o treino desaparecer em silencio
- `sanitizeSessionLog()` remove uma unica vez os registros sem data ja existentes, que nunca
  apareciam no historico e so serviam para quebrar a ordenacao e a finalizacao

### Alterado
- **Toast centralizado** (relatado como "ora aparece a esquerda, ora a direita"). O elemento
  era ancorado por `right-6`, entao a posicao visual dependia da largura do texto: mensagens
  curtas ficavam no canto direito e mensagens longas se esticavam quase ate a borda esquerda.
  Passa a ser fixado no centro por CSS proprio (`left: 50%` + `translateX(-50%)`), com
  `width: max-content` e `max-width` limitado. A animacao de entrada usa a classe `toast-in`,
  que anima apenas o eixo Y — as classes utilitarias `translate-y-*` sobrescreveriam o
  `translateX` da centralizacao
- `CACHE_NAME`: `treino-cache-v30` -> `treino-cache-v31`

## [2.10.0] - 2026-08-24
### Alterado
- **Badge da ultima sessao agora aparece sempre** (`getPersistentLoadBadge()`). A condicao
  `if (isNaN(r) || r <= 10) return ''` limitava a referencia aos casos acima de 10
  repeticoes, entao na faixa de 6 a 10 — a mais usada em hipertrofia — o card nao exibia
  nada. A carga vinha pre-preenchida, mas as **repeticoes** da sessao anterior ficavam
  invisiveis, e e esse numero que indica progresso. O badge passa a mostrar
  series x reps x carga com a data formatada, variando apenas o tom e a sugestao: acima de
  10 sugere subir a carga, de 8 a 10 sugere somar uma repeticao, abaixo de 8 sugere
  consolidar antes de subir. Exercicios de cardio continuam com o badge proprio

### Adicionado
- **Troca avulsa por qualquer exercicio da biblioteca** (`openSwapPicker()`,
  `renderSwapPickerList()`, `applySwapPick()`). `swapExercise()` so ciclava entre reservas
  cadastradas; sem nenhuma, a mensagem mandava editar o plano — no meio do treino, com o
  aparelho ocupado. Agora o card tem uma lupa que abre a biblioteca com busca, e o botao de
  ciclo tambem cai nela quando nao ha reservas. As reservas do proprio slot aparecem no topo
  da lista, destacadas
- A troca **nao altera o plano**: vive no rascunho do dia (`state.customName`), e
  `initializeWorkoutData()` preserva esse nome ao restaurar, em vez de sobrescrever com o do
  plano. `getHistoryKey()` ganhou um terceiro parametro e passa a devolver `custom__<nome>`
  nesses casos, dando trilha propria ao exercicio avulso em vez de misturar o registro com o
  historico do slot. Como a leitura casa por nome desde a 2.8.0, a evolucao dele continua
  reunida com a dos outros planos
- **Duracao do treino** (`markWorkoutStart()`, `markWorkoutEnd()`, `formatDuration()`,
  `treino_workout_meta`). O inicio e marcado na primeira acao real — ajustar um valor ou
  concluir uma serie — e nao na abertura do app, para que consultar o treino de amanha nao
  inicie cronometragem. Sessoes acima de 8h sao descartadas como app esquecido aberto.
  Exibida no resumo do treino, na lista de treinos realizados e no detalhe do dia

### Removido
- `countSeriesDone()` e `getPersonalRecord()`: declaradas nas versoes 2.7.0 e 2.8.0 e nunca
  chamadas — a primeira porque a contagem acabou feita inline, a segunda por ter sido
  substituida por `getPersonalRecordFromList()`

### Notas
- Auditoria de CSS nao utilizado refeita: 50 classes sem referencia, somando **2,8 KB de
  39,8 KB**. Numero pequeno demais para justificar a remocao manual, entao nada foi mexido
- `CACHE_NAME`: `treino-cache-v29` -> `treino-cache-v30`

## [2.9.3] - 2026-08-24
### Corrigido
- **`registration.update()` gerava uma promise rejeitada sem tratamento quando offline.** O
  `.catch()` existente cobria apenas `navigator.serviceWorker.register()`; a promise devolvida
  por `update()` dentro do `.then()` nao era retornada nem tratada, entao sem rede o console
  registrava `Uncaught (in promise) TypeError: Failed to update a ServiceWorker`. O app
  continuava funcionando normalmente — mas uma rejeicao nao tratada pode acionar handlers
  globais de erro e, num app instalado, ruido de console e a unica pista quando algo de fato
  quebra. Agora `update()` tem `.catch()` proprio

### Notas — verificacao de funcionamento offline
- Auditoria estatica: **nenhum recurso externo**. Zero `src`/`href` apontando para http(s),
  zero `fetch`/`XMLHttpRequest`, nenhum `@import` ou `url()` remoto no CSS. Tailwind, fontes,
  icones e graficos sao todos locais ou gerados em tempo de execucao (SVG por
  `renderSparkline()`, som por WebAudio)
- Teste com o servidor **desligado**: o app carrega, mantem perfil, check-ins, XP e sessoes,
  e permanecem funcionais o registro de carga, o rascunho, a marcacao de series, o cronometro
  de descanso, o audio, a finalizacao de treino, os graficos de evolucao e de peso, o
  historico por data, o resumo do dia, as confirmacoes e a geracao do arquivo de backup
  (`Blob`/`URL.createObjectURL` sao APIs locais)
- Estrategia do service worker permanece adequada: network-first para o documento (busca
  versao nova quando ha rede, cai para o cache quando nao ha) e cache-first para manifest e
  icones
- **`cache.addAll()` podia gravar uma versao antiga do app no cache offline.** Descoberto
  durante a verificacao: apos publicar uma versao nova, o cache do service worker continha o
  `index.html` anterior. A causa e que `addAll()` faz requisicoes comuns, sujeitas ao cache
  HTTP do proprio navegador — entao o cache offline nascia com o que o navegador ja tinha
  guardado, nao com o que o servidor estava entregando. Com rede o problema ficava invisivel
  (a estrategia e network-first), mas **sem rede o usuario receberia a versao antiga**, que e
  justamente quando o cache importa. Os assets passam a ser buscados com
  `new Request(url, { cache: 'reload' })`, que ignora o cache HTTP ao popular
- `CACHE_NAME`: `treino-cache-v27` -> `treino-cache-v29`

## [2.9.2] - 2026-08-22
### Adicionado
- **Dias opcionais no plano** (`toggleEditorDayOptional()`, `renderEditorDayOptional()`,
  campo `optional` por dia do schedule). A 2.8.0 fez `isRestDay()` reconhecer descanso, mas
  pelo unico criterio disponivel na epoca: dia **sem exercicios**. O plano padrao traz
  "Domingo: Extra (Opcional)" **com** exercicios cadastrados, entao quem nao treina domingo
  continuava tendo a sequencia zerada — relatado em uso real. Agora um dia nao quebra a
  sequencia quando esta vazio **ou** quando foi marcado como opcional, o que separa "nao ha
  nada para fazer" de "ha, mas e dispensavel"
- O editor mostra a consequencia da escolha em texto direto ("Se voce nao treinar neste dia,
  sua sequencia sera zerada" x "Nao fazer este treino nao vai quebrar sua sequencia"), e a
  barra de dias marca o dia com "(Opcional)"
- `migrateOptionalDays()`: marca uma unica vez os dias cujo proprio nome ou foco ja se
  declara opcional, o que conserta planos existentes sem exigir acao do usuario. A sequencia
  e derivada dos check-ins a cada render, entao o contador se recupera sozinho
- `duplicateProfile()` passou a copiar `optional` junto com o resto do dia

### Corrigido
- **Exercicios sem nome no detalhe do dia** (relatado em uso real: "mostra apenas o volume de
  carga e series/peso"). Entradas do log gravadas sem `name` — exercicio adicionado ao plano
  sem preencher o nome, ja que `addExerciseRow()` cria com `name: ''` — renderizavam um
  paragrafo vazio ao lado dos numeros. Reproduzido em teste antes da correcao.
  `resolveExerciseName()` recupera o nome consultando os planos pelo ID contido na chave do
  log (inclusive o sufixo `__vN` das reservas, e varrendo **todos** os perfis, ja que o
  registro pode ser de outro plano). Sem correspondencia, exibe "Exercicio sem nome" em
  italico esmaecido, em vez de uma linha muda
- `finalizeWorkout()` passou a garantir um nome no momento da gravacao, para o problema nao
  se repetir em registros novos

### Alterado
- `CACHE_NAME`: `treino-cache-v26` -> `treino-cache-v27`

## [2.9.1] - 2026-08-22
### Corrigido
- **Historico exibia o dia da semana errado** (relatado em uso real: treino de sabado
  aparecendo como domingo). `resolveWorkoutName()` devolve o nome da rotina registrada em
  `checkins[data]`, e `finalizeWorkout()` grava ali o `activeWorkoutKey` — que e o dia
  **selecionado no seletor**, nao necessariamente o dia de hoje. Abrir a rotina de domingo
  num sabado e finalizar gravava `DOM`, e a lista passava a exibir "Domingo: Extra
  (Opcional)" numa entrada datada de sabado, sem nenhuma pista da data real.
  Reproduzido em teste antes da correcao.
  Agora `weekdayOf()` e `formatDateWithWeekday()` derivam o dia da semana **sempre da
  data** (instanciada com `T12:00:00`, para o fuso nao empurrar para o dia anterior), e a
  lista e o modal passam a mostrar "sabado, 22/08/2026". Quando a rotina registrada nao
  corresponde ao dia da data, o modal exibe um aviso explicando qual rotina foi treinada,
  em vez de deixar a tela parecer errada. O resumo copiado leva a data completa
- **Dias do calendario nao abriam o resumo** (relatado junto: "somente a terca mostra").
  `openWorkoutDay()` so reconstruia `workoutHistoryCache` quando ele estava **vazio**, entao
  bastava ter visitado Perfil > Progresso uma vez para o cache congelar: qualquer treino
  finalizado depois nao constava, e tocar nesse dia no calendario nao produzia efeito algum,
  sem erro nem aviso. Passa a reconstruir a cada abertura — a agregacao custa poucos
  milissegundos mesmo com anos de historico (medido: 2,9 ms para 3.120 sessoes) — e, quando
  realmente nao ha registro para a data, exibe um toast em vez de falhar em silencio

### Alterado
- `CACHE_NAME`: `treino-cache-v25` -> `treino-cache-v26`

## [2.9.0] - 2026-08-22
### Corrigido
- **Cronometro de descanso aparecia atras dos cards de exercicio** (relatado em uso real). A
  causa nao estava no widget: o CSS do Tailwind deste projeto foi gerado a partir do HTML de
  uma versao anterior, entao `z-\[60\]` — classe introduzida junto com o cronometro — **nunca
  existiu na folha de estilo**. Sem z-index efetivo, os cards venciam o empilhamento por
  criarem contexto proprio atraves do `transform` da animacao de entrada (`card-enter`).
- Auditoria completa das classes usadas contra o CSS compilado revelou **36 classes sem
  definicao**, todas silenciosamente inertes. Entre as consequencias visiveis: `z-\[110\]`
  (a confirmacao generica podia ficar sob outros overlays), `left-0.5` e `left-\[1.375rem\]`
  (o "polegar" dos botoes de liga/desliga em Perfil > Dados nao deslizava), `bg-rose-600`
  (botao de confirmacao destrutiva sem cor de fundo), `tabular-nums` (digitos do cronometro
  mudando de largura a cada segundo), alem de `h-10`, `w-16`, `min-w-\[40px\]`, `italic`,
  `text-left`, `ml-auto`, sombras e variantes `active:`. Todas definidas a mao ao final do
  bloco `<style>`, sem depender de recompilar o Tailwind
- `value="${ex.name}"` no campo de nome do editor de planos ainda era interpolado sem escape;
  so a versao dos exercicios reserva havia sido corrigida na 2.5.0

### Adicionado
- **Tempo de descanso por exercicio** (`updateExerciseRest()`, `getRestSecondsFor()`): campo
  opcional no editor. Vazio mantem o padrao global, entao nada muda para quem nao mexer.
  Aplicado nos tres caminhos que iniciam o cronometro — botao do card, conclusao de serie e
  auto-descanso de cardio
- **Busca na biblioteca via `<datalist>`** (`buildExerciseDatalist()`): o editor montava tres
  `<select>` de 77 opcoes por linha (231 por exercicio, ate 2.310 num dia cheio), recriados a
  cada alteracao. Agora existe **um unico datalist** de 77 opcoes no documento e os campos de
  nome ganham busca por digitacao. A deteccao automatica de cardio, que era feita pelos
  seletores, migrou para `updateExerciseField()` — que so redesenha quando o tipo realmente
  muda, para nao roubar o foco durante a digitacao. `applyLibraryPick()` e
  `applyBackupLibraryPick()` ficaram sem uso e foram removidas
- **Reordenar exercicios** (`moveExerciseRow()`): setas para cima/baixo em cada linha do
  editor, desabilitadas nos extremos
- **Duplicar plano** (`duplicateProfile()`): copia dias, exercicios e reservas. Os IDs de
  exercicio sao **regerados** — o historico e indexado por esse ID, e uma copia que os
  mantivesse faria os dois planos gravarem no mesmo lugar, misturando cargas. Como o
  historico tambem casa por nome desde a 2.8.0, a evolucao continua visivel na copia
- **Resumo do treino a partir do calendario**: dias passados com exercicios registrados
  deixam de ser marcadores inertes e passam a abrir o resumo daquele dia, sinalizados com
  "ver". Marcar e desmarcar continua exclusivo do dia de hoje, entao nenhum gesto existente
  mudou de significado. `openWorkoutDay()` passou a montar o cache sob demanda, ja que agora
  pode ser chamada sem a aba Progresso ter sido aberta antes

### Alterado
- **Redesenho pontual dos cards** (`buildExerciseCard()`, `renderExerciseCard()`): marcar
  concluido, recolher, trocar por reserva, marcar serie e alterar o numero de series
  reescreviam os ~16 KB de HTML de todos os exercicios. Agora so o card afetado e
  substituido, preservando foco e rolagem. A animacao de entrada e suprimida no redesenho
  pontual, para o card nao reanimar sozinho ao ser tocado
- A tela de Novidades passa a listar apenas as `RELEASE_NOTES_NA_TELA` (5) versoes mais
  recentes. O historico completo permanece neste arquivo; sem o corte, a lista embutida
  crescia indefinidamente dentro do HTML que o app baixa
- `CACHE_NAME`: `treino-cache-v24` -> `treino-cache-v25`

## [2.8.0] - 2026-08-22
### Corrigido
- **Dias de descanso quebravam a sequencia** (`calculateStreak()`): a funcao percorria dias
  corridos de calendario e encerrava a contagem no primeiro dia sem check-in. Quem treinava
  de segunda a sexta via o contador zerar todo sabado — testado: 4 semanas sem falhar um
  unico treino planejado resultavam numa sequencia de **5**. Como consequencia, as conquistas
  `streak_7`, `streak_14`, `streak_30` e `streak_100` eram matematicamente inalcancaveis para
  qualquer pessoa com descanso no plano, e `checkStreakBonus()` quase nunca disparava.
  Agora `isRestDay()` identifica dias sem exercicios no plano ativo e a varredura os pula sem
  contar e sem quebrar. A sequencia passa a significar "treinos seguidos sem falhar"
- O laco ganhou teto de `STREAK_MAX_LOOKBACK_DAYS` (730). Sem ele, um plano composto apenas
  de dias de descanso faria a varredura correr indefinidamente, ja que nenhum dia quebraria
- Textos ajustados para refletir o novo significado: rotulo do cabecalho, toast de bonus e as
  quatro descricoes de conquista passaram de "dias seguidos" para "treinos seguidos"

### Adicionado
- **Aviso de divergencia entre `daysPerWeek` e o plano montado** (`countScheduledTrainingDays()`,
  `renderDaysPerWeekWarning()`, `applyDaysPerWeekFromSchedule()`): o campo e digitado a mao mas
  calibra quatro calculos — XP por check-in (`getFullCheckinXP`), meta semanal
  (`renderWeeklyProgress`), limiar da Refeicao Livre (`checkFreeMealReward`) e o multiplo do
  bonus de sequencia (`checkStreakBonus`). Divergir deixava tudo descalibrado em silencio.
  O editor agora compara o valor informado com a contagem real de dias que tem exercicios,
  explica a consequencia especifica de cada direcao (meta inatingivel x XP menor) e oferece
  ajuste num toque. Reavaliado ao abrir o editor, ao digitar no campo e ao adicionar ou
  remover exercicios. **Nada e alterado automaticamente** — mudar `daysPerWeek` sozinho
  reescreveria a economia de XP de quem ja usa o app
- **Historico que acompanha o exercicio entre perfis** (`normalizeExerciseName()`,
  `collectSessionsForExercise()`, `getLastSessionForExercise()`): o log e indexado por ID de
  exercicio e cada perfil gera IDs proprios, entao o mesmo "Supino Reto" em dois planos tinha
  dois historicos isolados — o segundo comecava sem carga sugerida, sem grafico e sem recorde.
  A **gravacao continua indo para a chave propria** de cada exercicio; o que mudou foi a
  leitura, que reune sessoes de mesmo nome (comparacao sem acentos, sem diferenca de caixa e
  com espacos normalizados). Quando ha sessoes do mesmo dia em planos diferentes, prevalece a
  de maior carga. Usado na sugestao de carga inicial, nos badges de ultima sessao (marcados
  com "de outro plano") e no modal de evolucao, que exibe um aviso quando esta reunindo
  mais de um plano
- `getPersonalRecordFromList()` extraida de `getPersonalRecord()`, para o recorde poder ser
  calculado sobre a lista agregada e nao apenas sobre uma chave do log

### Alterado
- `getPersistentLoadBadge()` e `getCardioHistoryBadge()` passaram a receber o nome do
  exercicio como segundo parametro e a escapar os valores que interpolam
- `CACHE_NAME`: `treino-cache-v23` -> `treino-cache-v24`

## [2.7.0] - 2026-08-22
### Adicionado
- **Marcação de séries concluídas** (`getSeriesDone()`, `countSeriesDone()`, `toggleSerie()`,
  `renderSeriesRow()`): cada exercício de força ganha uma fileira de botões, um por série,
  derivada de `state.sets`. Marcar uma série dispara `startRestTimer()` — o descanso real
  acontece **entre** séries, não depois do exercício inteiro, que era quando o cronômetro
  disparava até agora
- Primeira etapa do registro por série. Deliberadamente **não** altera o formato de dados:
  `seriesDone` vive apenas em `formData`, ou seja, no rascunho do dia. `sessionLog` e
  `exerciseHistory` seguem intactos, então nada do histórico existente é afetado e a mudança
  é reversível. Registrar carga/reps por série é a etapa 2, a ser decidida depois de uso real
- Os botões de série têm 40px de altura, dimensionados para acerto de primeira durante o
  treino, e carregam `aria-pressed`/`aria-label`

### Alterado
- `toggleDone()` passou a aceitar um segundo parâmetro `seriesJaAjustadas`. Sem ele, a função
  sincroniza a fileira com o estado do exercício (concluir marca todas, reabrir limpa todas),
  que é o comportamento do botão redondo. Com ele — usado por `toggleSerie()` — a fileira é
  preservada, porque já reflete o toque do usuário
- O descanso automático em `toggleDone()` ficou restrito a exercícios de **cardio**. Os de
  força já disparam o cronômetro série a série; sem essa restrição, concluir a última série
  iniciaria dois cronômetros em sequência
- `adjustValue()` re-renderiza o card ao alterar o número de séries, para a fileira crescer ou
  encolher junto. `getSeriesDone()` normaliza o array contra `state.sets` a cada leitura, então
  mudar de 4 para 3 séries no meio do treino não deixa estado órfão
- `CACHE_NAME`: `treino-cache-v22` -> `treino-cache-v23`

### Corrigido
- Durante o desenvolvimento desta versão: na primeira implementação, desmarcar uma série do
  meio de um exercício já concluído apagava todas as outras. A causa era `toggleSerie()`
  chamar `toggleDone()`, que preenchia `seriesDone` inteiro com o novo valor de `state.done`.
  Resolvido com o parâmetro `seriesJaAjustadas`

## [2.6.0] - 2026-08-22
### Adicionado
- **Histórico de treinos por data** (`buildWorkoutHistory()`, `renderWorkoutHistory()`,
  `openWorkoutDay()`): nova seção em Perfil > Progresso. O `sessionLog` é indexado por
  exercício, então responder "o que fiz no dia X" exige inverter o índice — a agregação
  percorre todo o log e agrupa por data, somando o volume de cada dia. Roda sob demanda,
  apenas ao abrir a aba Perfil, e não a cada render
- `resolveWorkoutName()` resolve o nome do treino a partir de `checkins[data]` contra o
  perfil ativo, com dois fallbacks: nome do dia da semana pelo `DAY_FULL_NAMES` e, por
  último, o dia da semana derivado da própria data (instanciada com `T12:00:00` para o fuso
  não empurrar para o dia anterior). Necessário porque o plano pode ter sido alterado ou o
  dia registrado sob outro perfil
- **Modal de detalhe do dia**: exercícios separados em Força e Cardio, volume por exercício,
  observações registradas e um botão que remonta o mesmo formato de resumo do
  `finalizeWorkout()` para copiar
- Paginação simples da lista (`workoutHistoryLimit`, 10 iniciais + 15 por toque em "Ver mais")

### Alterado
- **`askConfirm()`**: confirmação genérica baseada em Promise, para substituir o `confirm()`
  nativo — que em PWA standalone exibe o domínio no diálogo (visível sobretudo no iOS) e
  destoa do resto da interface. Aceita título, texto em HTML, ícone, rótulos e variante
  `danger`; fecha por toque no fundo e por Escape, sempre removendo os listeners que
  registrou. `deleteProfile()` passou a ser `async` para usá-la
- `deleteProfile()` agora informa quantos dias de treino serão perdidos e deixa explícito que
  o histórico de sessões e os check-ins **não** são apagados junto
- `CACHE_NAME`: `treino-cache-v21` -> `treino-cache-v22`

### Corrigido
- **`removeExerciseRow()` apagava um exercício do plano sem qualquer confirmação**: um toque
  no ✕ removia o exercício e as duas reservas de imediato, sem desfazer. Agora passa por
  `askConfirm()`, informando quantas reservas serão removidas junto

## [2.5.0] - 2026-08-22
### Adicionado
- **Backup completo dos dados** (`BACKUP_KEYS`, `buildBackupObject()`, `exportBackup()`,
  `handleImportFile()`, `confirmImport()`): exporta todas as chaves do `localStorage` num
  único JSON com envelope de metadados (`app`, `backupVersion`, `appVersion`, `exportedAt`).
  A exportação tenta primeiro `navigator.share({ files })` — único caminho que funciona no
  iOS, onde `<a download>` apenas abre o JSON como texto — e cai para o download via Blob
  quando a folha de compartilhamento não está disponível. `copyBackupToClipboard()` é a
  terceira alternativa para WebViews restritas. A importação valida o campo `app`, mostra
  um resumo do conteúdo (check-ins, sessões, nível) antes de confirmar, e **substitui**
  todas as chaves — as ausentes no arquivo são removidas para o estado final ser
  exatamente o do backup
- **Status e lembrete de backup** (`treino_last_backup_at`, `renderBackupStatus()`,
  `maybeSuggestBackup()`): a aba Perfil > Dados mostra há quantos dias foi o último backup,
  com destaque âmbar acima de 14 dias. O lembrete no boot só dispara com 5+ check-ins e no
  máximo uma vez a cada 7 dias (`treino_last_backup_nag`)
- **Rascunho do treino em andamento** (`DRAFT_KEY`, `saveDraft()`, `saveDraftNow()`,
  `loadDraftFor()`, `clearDraft()`): `formData` passa a ser persistido a cada alteração
  (debounce de 400ms em `adjustValue`/`updateWeightDirectly`/`updateObs`; gravação imediata
  em `swapExercise` e `toggleDone`). O rascunho é validado por data + perfil + treino, e
  limpo em `finalizeWorkout()` e na virada do dia
- **Histórico completo de sessões** (`SESSIONS_KEY`, `recordSession()`, `sessionVolume()`,
  `getPersonalRecord()`, `checkPersonalRecord()`): cada `finalizeWorkout()` grava uma entrada
  por exercício por dia (regravar o mesmo dia atualiza em vez de duplicar), limitado a
  `MAX_SESSIONS_PER_EXERCISE = 200` por chave. `migrateHistoryToSessionLog()` semeia o log
  a partir do `exerciseHistory` antigo no primeiro boot da versão, e é idempotente
- **Recordes pessoais**: `checkPersonalRecord()` compara a sessão nova com o melhor
  resultado anterior (carga, desempate por reps) e dispara um toast. A primeira sessão de
  um exercício nunca conta como recorde
- **Modal de evolução por exercício** (`openExerciseProgress()`): gráfico da carga ao longo
  do tempo, variação desde a primeira sessão, recorde pessoal, contagem de sessões, melhor
  marca e histórico com volume por sessão
- **Gráfico de linha em SVG puro** (`renderSparkline()`): sem biblioteca externa, para o app
  seguir sendo um único arquivo offline. Usado na evolução dos exercícios e no histórico de
  peso corporal. Trata série constante (divisão por zero) e exige ao menos 2 pontos
- **Cronômetro de descanso entre séries** (`restTimer`, `startRestTimer()`,
  `adjustRestTimer()`, `finishRestTimer()`): widget flutuante com anel de progresso. O tempo
  restante é derivado de `Date.now()` contra `endsAt`, **nunca de contagem de ticks** — iOS e
  Android congelam timers em segundo plano e uma contagem por ticks atrasaria exatamente
  quando o cronômetro importa. `visibilitychange` recalcula ao voltar do background. Início
  automático opcional ao concluir um exercício, suprimido quando o treino já está completo
- **Áudio do cronômetro via WebAudio** (`unlockAudio()`, `playBeep()`): oscilador gerado em
  tempo real, sem arquivo de som. O `AudioContext` é destravado no primeiro `touchend`/`click`
  porque o iOS só permite áudio iniciado dentro de um gesto real do usuário
- **Configurações de descanso** na aba Perfil > Dados: tempo padrão, início automático, som
  e vibração (`SETTINGS_KEY`). A linha de vibração é ocultada quando `navigator.vibrate` não
  existe — caso do iOS — em vez de exibir um botão inerte
- **Volume total** (séries x reps x carga) somado no resumo do treino

### Corrigido
- **Exercício reserva não sobrevivia ao recarregar o app**: `variantIndex` era definido em
  `swapExercise()` mas nunca persistido, e `initializeWorkoutData()` lia sempre
  `exerciseHistory[ex.id]` (variante 0). Agora a variante vai no rascunho e é restaurada; se
  a reserva escolhida foi apagada do plano, o card cai de volta no exercício base
- **Nomes com aspas quebravam a interface** (`escapeHtml()`, `escapeJs()`): um nome como
  `Supino "pegada fechada"` fechava o atributo `value=` no editor de planos. Aplicado nos
  nomes de exercício, observações, dica `alt` e nome do arquivo importado. `escapeJs()` cobre
  os nomes que entram dentro de `onclick="fn('...')"`, escapando aspas simples e barras
- **`saveJSON()` engolia `QuotaExceededError` em silêncio**: passa a retornar boolean e
  avisar por toast uma vez por sessão. Sem isso o app continuava aparentando salvar
- **Cópia do resumo falhava no iOS**: `document.execCommand('copy')` não funciona com campo
  `readonly` no Safari. `copyTextToClipboard()` usa `navigator.clipboard` quando disponível e
  cai para o método antigo com seleção via `Range`, que é o que o iOS exige
- **Rascunho sobrescrevia o nome do exercício**: renomear um exercício no plano com um
  rascunho aberto deixava o card preso no nome antigo. O rascunho passa a guardar apenas os
  valores; o nome vem sempre da definição atual do plano

### Alterado
- **Suporte a iOS/iPadOS**: metatags `apple-mobile-web-app-capable`,
  `apple-mobile-web-app-status-bar-style` e `apple-mobile-web-app-title` (o Safari ignora o
  `manifest.json` para instalação na tela de início); `viewport-fit=cover` mais
  `env(safe-area-inset-*)` no header, na navegação inferior e no cronômetro para respeitar o
  entalhe e a barra de gestos; `overscroll-behavior-y: contain` para bloquear o
  puxar-para-atualizar dentro do PWA; `-webkit-tap-highlight-color: transparent`.
  Campos de formulário recebem `font-size: 16px` **apenas** dentro de
  `@supports (-webkit-touch-callout: none)`, que isola a regra a WebKit em iOS — abaixo de
  16px o Safari dá zoom automático ao focar o campo. Android e desktop ficam inalterados
- `PLATFORM` (`isIOS`, `isAndroid`, `isStandalone`) centraliza a detecção de plataforma,
  incluindo o iPadOS que se identifica como `MacIntel` com `maxTouchPoints > 1`
- `#appHeader` ganhou a classe `header-compact`, sincronizada por `updateHeaderOnScroll()`,
  para o padding com safe-area acompanhar o estado retraído
- `CACHE_NAME` do service worker: `treino-cache-v20` -> `treino-cache-v21`

### Notas
- **Lembrete de treino por notificação foi avaliado e não implementado.** Não existe API
  confiável de notificação agendada em PWA: `Notification Triggers` segue atrás de flag no
  Chrome, e no iOS notificações exigem o app instalado na tela de início (16.4+) e não podem
  ser agendadas para disparar com o app fechado. Entregar isso hoje resultaria num lembrete
  que só funciona com o app aberto. É candidato natural para quando o projeto virar app
  nativo

## [2.4.0] - 2026-08-21
### Adicionado
- **Cabeçalho retrátil ao rolar** (`updateHeaderOnScroll()`, listener em `window` no evento
  `scroll`, passive): acima de `scrollY > 40`, aplica classes compactas (`py-2`, ícone e
  título menores, subtítulo com `opacity-0 max-h-0`, barra de nível com menos margem) via
  `transition-all duration-300` nos elementos; abaixo do limiar, reverte. Chamado também
  logo após a restauração de scroll em `switchView()` para refletir o estado correto
  imediatamente ao trocar de aba
- **Filtro na aba Conquistas** (Todas / Desbloqueadas / Bloqueadas): `achievementsFilter`
  + `setAchievementsFilter()`, aplicado dentro de `renderAchievementsView()` antes do
  mapeamento para HTML; estado vazio (`#achievementsEmptyState`) exibido quando o filtro
  não retorna nenhum item
- **Dicas de descoberta** (`treino_hints_seen` no localStorage, `{ swipe, swap }`):
  - Banner dispensável (`#swipeHintBanner`) explicando a navegação por swipe, mostrado uma
    única vez (ao concluir o onboarding ou, para quem já tinha perfil, no carregamento),
    auto-oculto após 6s ou ao ser tocado ou ao usuário realizar um swipe real
  - Pulso visual (`pulse-glow`, reaproveitando a animação já existente) no botão de trocar
    exercício reserva, aplicado apenas quando `hasBackups && !hintsSeen.swap`; removido
    permanentemente assim que `swapExercise()` é usado com sucesso pela primeira vez
### Corrigido
- Durante o desenvolvimento desta versão, identificado e corrigido um bug onde a dica de
  swipe nunca aparecia para usuários novos: `maybeShowSwipeHint()` só era chamada no
  `DOMContentLoaded` inicial, momento em que `isProfileComplete()` ainda era `false` para
  quem está passando pelo onboarding pela primeira vez. Adicionada chamada equivalente ao
  final de `submitOnboarding()`

## [2.3.4] - 2026-08-20
### Adicionado
- **Modal de confirmação ao finalizar treino incompleto**: `finalizeWorkout()` foi extraída
  do handler de clique do `btnGenerate` para uma função própria; o handler agora checa
  `areAllExercisesDoneForActiveWorkout()` antes — se completo, finaliza direto; se
  incompleto, mostra `#confirmFinishOverlay` com contagem de exercícios feitos/total e o
  XP que seria perdido, só chamando `finalizeWorkout()` após confirmação explícita
  (`confirmFinishWorkout()`)/cancelamento (`cancelFinishWorkout()`)
### Alterado
- **Aba Perfil reorganizada em 3 sub-abas** (Dados / Saúde / Progresso), navegáveis por
  uma pílula interna no topo da view (`switchPerfilSubTab()`). Reduz a rolagem vertical
  que antes empilhava 7+ seções numa página só. A sub-aba selecionada é lembrada em
  memória (`perfilSubTab`) enquanto o app está aberto, inclusive ao sair e voltar pra
  aba Perfil. Nenhum ID de elemento interno mudou — apenas o agrupamento/contêineres —
  então todas as funções de render (`renderIMCCard`, `renderWaterCard`,
  `renderMetabolismCard`, `renderGoalRoadmap`, `renderWeightHistory`) continuam
  funcionando sem alteração

## [2.3.3] - 2026-08-20
### Corrigido
- **Sistema de toast reescrito com fila** (`toastQueue`/`toastActive`/`processToastQueue()`):
  antes, chamadas consecutivas de `showToast()` (comum quando check-in + bônus de
  sequência + conquista disparam quase juntos) reiniciavam o timeout do toast anterior,
  cortando a mensagem antes do usuário conseguir ler. Agora cada chamada entra numa fila
  e é exibida em sequência, com um intervalo de 250ms entre uma e outra
### Alterado
- **Área de toque dos botões de ação nos cards de exercício** (trocar reserva, marcar
  concluído, recolher/expandir) aumentada de 32-36px para 44px (`w-11 h-11`), alinhando
  com a recomendação de acessibilidade de alvo mínimo de toque (WCAG 2.5.5)

## [2.3.2] - 2026-08-20
### Corrigido (bug crítico de fuso horário)
- **Todas as chaves de data do app usavam `Date.toISOString().slice(0, 10)`**, que
  converte para UTC antes de extrair a data. Em fusos atrás de UTC (Brasil, UTC-3), a
  partir de ~21h-22h no horário local a data em UTC já tinha virado o dia seguinte,
  fazendo `todayKey()` e todas as funções dependentes dela retornarem a data de amanhã
  horas antes da meia-noite real — o sintoma relatado foi consumo de água resetando
  sozinho por volta das 22h
- Criado `formatLocalDateKey(date)`, que monta a string `YYYY-MM-DD` a partir de
  `getFullYear()`/`getMonth()`/`getDate()` (fuso horário local do aparelho, não UTC).
  Substituído em todos os pontos que usavam `toISOString()` para gerar chaves de data:
  `todayKey()`, `renderCheckinGrid()`, `calculateStreak()`, `calculateMonthlyCount()`,
  `getCurrentWeekKey()`, `calculateWeeklyCheckinCount()`
- Bug reproduzido e confirmado em teste automatizado simulando 22h no fuso
  `America/Sao_Paulo` (UTC-3): antes da correção, a chave de data já apontava para o dia
  seguinte às 22h; depois da correção, permanece correta até a meia-noite local

## [2.3.1] - 2026-08-19
### Adicionado
- Nova convenção de versionamento a partir de agora: patch (terceiro dígito, ex 2.3.1)
  para melhorias/correções pequenas; minor/major para funcionalidades grandes
### Corrigido
- **Histórico de exercícios reserva isolado do exercício base**: ao trocar para uma
  reserva via `swapExercise()`, séries/reps/carga (ou tempo/distância) agora são salvos
  numa chave de histórico própria (`${exId}__v${variantIndex}`) em vez de sobrescrever
  `exerciseHistory[exId]`. Cada variante (original, reserva 1, reserva 2) mantém sua
  própria progressão; ao trocar de volta para uma variante já usada antes, os valores
  salvos dela são recarregados automaticamente
### Adicionado
- **Auto-retração de cards ao concluir**: `toggleDone()` agora adiciona o exercício a
  `collapsedIds` ~550ms depois de marcado como concluído (dá tempo da animação do check
  rodar antes); desmarcar remove imediatamente do `collapsedIds`, reabrindo o card.
  `initializeWorkoutData()` também pré-popula `collapsedIds` com exercícios já concluídos
  no dia ao trocar de dia/perfil
- **Persistência de scroll por aba**: novo objeto `scrollPositions` guarda `window.scrollY`
  de cada aba ao sair dela (dentro de `switchView()`); ao entrar numa aba, restaura via
  `window.scrollTo()` dentro de dois `requestAnimationFrame()` aninhados (garante que o
  layout já foi recalculado antes de rolar)
### Alterado
- **Menu inferior**: opacidade do fundo reduzida (`bg-slate-900/80`) com blur mais forte
  (`backdrop-blur-xl`), borda sutil translúcida (`border-white/10`) e sombra customizada
  em camadas (`shadow-[0_8px_32px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.06)]`)
  para efeito de vidro fosco com mais contraste sobre o conteúdo rolando por trás

## [2.3.0] - 2026-08-19
### Adicionado
- **Tela de "Novidades"** (para testadores): modal acionável manualmente pelo rodapé
  ("🆕 Ver Novidades") ou exibido automaticamente na primeira abertura do app após uma
  atualização de versão. Mostra os destaques da versão atual em linguagem 100% focada em
  experiência do usuário — nenhum termo técnico, isso continua só neste CHANGELOG.md
- **Histórico de Versões** dentro da tela de Novidades: seção retrátil listando os
  destaques de todas as versões anteriores relevantes (a partir da 1.0.0), na mesma
  linguagem acessível
- Nova constante `RELEASE_NOTES` no código, com uma entrada por versão (`version`, `date`,
  `highlights[]`) — toda futura versão deve adicionar uma entrada aqui além da entrada
  técnica neste CHANGELOG.md
- Rastreamento de `treino_last_seen_version` no localStorage para saber quando mostrar a
  tela automaticamente (só dispara para quem já tinha uma versão anterior registrada —
  instalações novas não veem a tela na primeira abertura, só o onboarding)

## [2.2.0] - 2026-08-19
### Adicionado
- **Rotina de virada de dia**: o app agora verifica a cada minuto (e sempre que volta a
  ficar em primeiro plano) se a data mudou; quando muda, a água consumida, o check-in do
  dia e os exercícios concluídos são atualizados na tela automaticamente, sem precisar
  recarregar o app manualmente. Os dados já eram armazenados por data — essa rotina
  garante que a interface reflita isso em tempo real, inclusive à meia-noite
- **Horário de Treino** no editor de Perfil de Treino (aba Planos): novo campo para
  registrar em que horário você costuma treinar, exibido como referência no topo da tela
  de treino (substituindo o valor fixo "12h00 - 13h30" que existia antes)
### Alterado
- **Datas na aba Conquistas** agora exibidas no padrão brasileiro (DD/MM/AAAA) em vez do
  formato ISO (AAAA-MM-DD)
- **Layout da aba Perfil reorganizado**: a seção "Consumo de Água" (botões +100ml/-100ml)
  foi movida para logo abaixo dos cards de IMC e Água do dia, antes das seções
  explicativas
- **Menu de navegação movido para uma barra flutuante inferior** (padrão de apps mobile),
  com ícones e rótulos, mantendo a navegação por swipe funcionando normalmente. Todas as
  telas ganharam espaçamento inferior extra para o menu não sobrepor o conteúdo

## [2.1.0] - 2026-08-18
### Adicionado
- **3 fórmulas validadas de TMB** com seletor visual na aba Perfil:
  - **Mifflin-St Jeor** (padrão/recomendada) — considerada a mais precisa para a
    população em geral pela literatura atual
  - **Harris-Benedict** (revisão de 1984) — padrão histórico em nutrição clínica
  - **Katch-McArdle** — baseada em massa magra, a mais precisa para quem treina
    musculação e tem baixo percentual de gordura; exige o campo opcional de % de
    gordura corporal (novo campo no perfil), com aviso quando não preenchido
  - Cada fórmula tem uma explicação própria, escrita para ser compreensível a um
    usuário comum mas tecnicamente precisa, trocando automaticamente ao alternar
    a fórmula selecionada
  - A escolha de fórmula é salva no perfil e persiste entre sessões
### Alterado
- **Todos os blocos de texto explicativos mais longos do app agora usam alinhamento
  justificado** (`text-align: justify`): explicação do IMC, aviso sobre limitação do
  IMC, explicação da TMB/TDEE, nota sobre sexo não alterar o cálculo do IMC, texto de
  boas-vindas do onboarding, nota de privacidade do perfil, e dicas de exercícios
  alternativos

## [2.0.0] - 2026-08-18
### Corrigido (bug crítico)
- **Perda de progresso ao fechar o app**: exercícios marcados como "concluído" só eram
  salvos ao clicar em "Finalizar Treino" — se você fechasse o app antes disso, o estado
  de conclusão era perdido. Agora cada toque no check de conclusão é persistido
  imediatamente (`treino_daily_completion`), sobrevive a fechar/reabrir o app. Testado
  simulando um reinício completo do app
### Adicionado
- **Retrair/expandir cards de exercício**: toque no card ou no ícone de seta para
  esconder os campos e deixar a tela mais organizada durante o treino
- **Exercício reserva (substituição)**: botão de troca (🔄) em cada card, com animação,
  para substituir o exercício atual por uma reserva cadastrada — útil quando o
  equipamento está ocupado. Cadastro de até 2 reservas por exercício no editor de perfil
  (aba Planos), com busca rápida na base de exercícios. A substituição vale só para a
  sessão atual; o plano salvo não é alterado
- **Botões de ajuste de carga ±10kg**, além dos ±5kg e ±0,5kg já existentes
- **Navegação por swipe**: arraste o dedo horizontalmente para alternar entre as abas
  Treino → Planos → Perfil → Conquistas, na direção do gesto
- **Force update**: o app agora verifica atualização toda vez que é aberto (com
  internet) e recarrega sozinho quando uma versão nova está disponível; o service worker
  passou a usar estratégia "network-first" para o HTML principal, priorizando sempre
  buscar a versão mais recente antes de usar cache
- **8 novas conquistas com referências pop**: "É de mais de 8000!" (8.000 XP total),
  "Kurohitsugi" (nível 90), "Que a Força Esteja Com Você" (check-in em 4 de maio),
  "Eu Sou a Vingança, Eu Sou a Noite" (check-in entre 21h–7h), "Os Pesos de Rock Lee"
  (+10kg de uma vez no botão de ajuste), "A Vontade do Fogo" (30 check-ins totais),
  "One For All: 100%" (sequência de 100 dias)
### Alterado
- Conquistas de nível renomeadas com referências pop: nível 10 "Posso Fazer Isso O Dia
  Todo", nível 25 "Vá Além... Plus Ultra!", nível 50 "Bankai!", nível 100 "Uma Repetição
  Para Todos Governar"
- Conquista de segundo perfil renomeada para "Com Grandes Poderes, Vem Grandes
  Responsabilidades" e sua condição mudou de "criar" para "criar E equipar/ativar" um
  segundo perfil

## [1.9.0] - 2026-08-17
### Revertido
- **Voltamos ao modelo de arquivo único.** A divisão em `css/app.css` + `js/*.js` da
  v1.8.0 foi desfeita a pedido — o projeto agora é novamente um único `index.html`
  autocontido (~144KB). A divisão só volta a acontecer se pedida explicitamente no
  futuro. Durante a remesclagem, um bug foi encontrado e corrigido: o `re.sub` do
  Python usado no script de remesclagem estava interpretando `\n` dentro do JS como
  escape de regex e inserindo quebras de linha reais no meio de uma string — corrigido
  trocando para concatenação direta de texto; sintaxe e testes funcionais revalidados
### Adicionado
- **Onboarding obrigatório no primeiro acesso**: tela cheia, não-dispensável, pedindo
  nome, data de nascimento, altura, peso, sexo (opcional) e nível de atividade antes de
  liberar o app. Reaproveita a lógica de `saveProfile()` para não duplicar código
- **Data de nascimento** substitui o campo de idade — idade agora é sempre calculada
  automaticamente a partir da data cadastrada, exibida junto ao campo
- **Detecção de aniversário**: no dia do aniversário do usuário, mostra uma mensagem de
  parabéns e desbloqueia a conquista "Mais um Ano de Treino" (uma vez por ano)
- **Taxa Metabólica Basal (TMB) e Gasto Total Estimado (TDEE)**: novo card na aba Perfil,
  usando a fórmula de Mifflin-St Jeor (peso, altura, idade, sexo) multiplicada pelo nível
  de atividade cadastrado, com aviso de que é uma estimativa

## [1.8.0] - 2026-08-17
### Alterado
- **Código dividido em múltiplos arquivos** para facilitar manutenção. Estrutura nova:
  - `css/app.css` — todo o CSS (antes embutido no `<style>` do index.html)
  - `js/01-data.js` — versão do app e banco de dados semente do perfil padrão
  - `js/02-state.js` — persistência (localStorage), estado global, camada de dados dos
    perfis de treino, base de exercícios
  - `js/03-profiles.js` — listagem e editor de perfis de treino
  - `js/04-checkin-nav.js` — check-in semanal, navegação entre abas, notificações toast
  - `js/05-gamification.js` — XP, níveis e conquistas
  - `js/06-health.js` — IMC, água, roadmap de peso, perfil de saúde
  - `js/07-workout.js` — renderização dos exercícios do dia, ajuste de valores, geração
    do resumo do treino, inicialização do app
  - `index.html` caiu de ~132KB para ~27KB, referenciando os arquivos acima em ordem
- `sw.js` atualizado para colocar todos os novos arquivos em cache (funciona offline
  exatamente como antes)
- Nenhuma mudança de comportamento — a divisão foi 100% mecânica; toda a suíte de testes
  funcionais (perfis, check-in, XP, conquistas, água, IMC) foi reexecutada contra a versão
  dividida servida via HTTP local e passou sem erros, idêntica à versão anterior

## [1.7.0] - 2026-08-16
### Adicionado
- **Sistema de Conquistas estilo Steam** (nova aba 🏆): 16 conquistas cobrindo check-ins
  totais, sequências, níveis, hidratação, perfis criados, registros de peso e refeições
  livres. Bloqueadas mostram barra de progresso (ex: "23/50"), desbloqueadas mostram a
  data
- **Bônus de sequência**: +30% do XP de check-in cheio toda vez que o streak completa um
  ciclo inteiro dos dias/semana do perfil ativo
- **Prêmio de Refeição Livre**: ao completar 80% dos dias de treino planejados na semana
  atual, libera o direito a uma refeição livre no fim de semana — com barra de progresso
  semanal visível na tela de treino
- Suporte a peso fracionado: incrementos de ±0,5kg, além de ±5kg, e digitação livre de
  decimais nos campos de carga (treino e editor de perfil)
### Alterado
- Bônus de água mudou de valor fixo (+2 XP) para **10% do XP de check-in cheio**, escalando
  com o perfil ativo
- **Ícone do app trocado** pela imagem fornecida pelo usuário, com nome de arquivo
  versionado (v3) para forçar atualização em quem já instalou
### Corrigido
- Campo de nome do exercício no editor de perfil estourava a largura do card em telas
  estreitas (bug clássico de flexbox — faltava `min-width: 0` no input `flex-1`)

## [1.6.0] - 2026-08-16
### Adicionado
- **Exercícios de cárdio agora têm campos próprios**: tempo (min) e distância (km) no
  lugar de séries/reps/carga. Ao escolher um exercício do grupo "Cardio" na base (Esteira,
  Bicicleta Ergométrica, Elíptico, Escada, Remo), o tipo é detectado automaticamente; dá
  para trocar manualmente entre Força/Cardio em qualquer exercício, inclusive customizados
- Histórico e resumo do treino formatados de forma diferente para cárdio (ex: "Esteira:
  30min | 5km") em vez do formato de séries/carga
### Alterado
- **Ícone do app redesenhado**: trocado o ícone de halteres por um ícone de barras
  ascendentes com destaque dourado (tema de progresso/XP), mais legível em tamanhos
  pequenos
- Arquivos de ícone renomeados (`icon-192.png`/`icon-512.png` → `icon-192-v2.png`/
  `icon-512-v2.png`) — essa troca de nome é proposital: é o que força o Android/Chrome a
  buscar o ícone novo em quem já instalou o app, já que ícones de PWA instalados ficam
  fortemente cacheados pelo sistema e raramente atualizam sozinhos com o mesmo nome de
  arquivo

## [1.5.0] - 2026-08-16
### Adicionado
- Campo "Sexo" no perfil (opcional, "prefiro não informar" disponível) — nota explícita
  na UI de que a fórmula/classificação do IMC (OMS) é a mesma independente do sexo; o
  campo existe para completude do perfil e possíveis métricas futuras
- Campo "Peso Alvo (kg)" no perfil
- **Roadmap de progresso** na aba Perfil: mostra peso inicial (primeiro registro do
  histórico), peso atual e peso alvo, com barra de progresso e "faltam Xkg" — funciona
  tanto para objetivos de perda quanto de ganho de peso

## [1.4.0] - 2026-08-16
### Adicionado
- **Gestão de múltiplos Perfis de Treino** (aba "Planos"): criar, editar e excluir perfis
  completos, cada um com nome, descrição, dias de treino por semana e ciclo semanal
  próprio (Segunda a Domingo)
- **Base de exercícios pré-cadastrados** (~70 exercícios em 10 grupos musculares) para
  compor os dias de cada perfil por seleção rápida, além de campo livre para exercícios
  personalizados
- Limite de 10 exercícios por dia, com contador visual no editor
- Seleção de perfil ativo, sempre lembrado entre sessões (mantém o último selecionado)
- XP de check-in agora é calculado dinamicamente a partir dos dias/semana do perfil ativo
  (pool semanal de 600 XP dividido pelos dias definidos)
- Painel de IMC expandido: texto explicativo por faixa, tabela de referência (OMS) e
  cálculo da faixa de peso "ideal" para a altura cadastrada, com aviso sobre a limitação
  do IMC para quem treina musculação
### Alterado
- Removidos os placeholders com dados pessoais reais dos campos de perfil (idade, altura,
  peso), substituídos por exemplos genéricos — o app foi pensado para ser compartilhado
### Segurança / Anti-trapaça
- Check-in agora só pode ser marcado/desmarcado no dia de hoje — dias passados e futuros
  ficam bloqueados na grade semanal, prevenindo XP obtido de forma retroativa ou antecipada

## [1.3.0] - 2026-08-15
### Adicionado
- **Sistema de XP e Níveis (1 a 100)**: barra de nível fixa no cabeçalho, XP calculado por
  check-in de treino
- **Check-in automático**: marcar todos os exercícios do dia como concluídos gera check-in
  automático com XP cheio (100 XP)
- **Check-in manual parcial**: usar "Finalizar Treino" sem ter concluído todos os exercícios
  concede metade do XP (50 XP); desmarcar um check-in no calendário revoga o XP concedido
- **Aba "Perfil"**: dados pessoais (nome, idade, altura, peso, nível de atividade)
- Cálculo de IMC com classificação (OMS) e indicador visual
- Meta de água diária calculada a partir do peso e nível de atividade, com botões de
  +100ml/-100ml e bônus de +2 XP ao bater a meta do dia
- Histórico de peso e IMC por data, registrado automaticamente ao salvar o perfil
### Observação
- Gestão de múltiplos perfis de treino (dias/semana configuráveis, exercícios customizados,
  limite de 10 por dia) fica para a próxima versão — é uma reestruturação maior do banco de
  dados de treinos


### Adicionado
- Sistema de versionamento e este changelog
- Número da versão exibido no rodapé do app

## [1.1.1] - 2026-08-14
### Corrigido
- Cache do service worker (`chassi-cache-v1` → `treino-cache-v2`) para garantir que
  atualizações publicadas no GitHub Pages realmente cheguem ao app já instalado

## [1.1.0] - 2026-08-14
### Alterado
- Renomeado de "Projeto Chassi 80kg" para "Treino Personalizado - Hipertrofia e Emagrecimento"
- Removidos termos de jargão militar/mecânico ("chassi", "torque", "blindagem", "extração",
  "diário de bordo", "combate", "tático") por linguagem padrão de musculação
- Grade de check-in mudou de vertical/6 dias para horizontal 4+3, incluindo domingo
  como dia extra opcional
### Adicionado
- Carregamento automático do treino correspondente ao dia da semana atual
- Contador de dias treinados no mês corrente
- Checkbox de "concluído" em cada card de exercício
- Botão de -5kg (simétrico ao +5kg já existente)
- Animações de entrada nos cards, pulso no dia atual do check-in, pop ao marcar
  check-in/exercício concluído

## [1.0.0] - 2026-08-07
### Adicionado
- Primeira versão como PWA instalável (manifest.json + service worker)
- Persistência via localStorage (histórico de séries/reps/carga por exercício)
- Sistema de check-in semanal com contador de sequência (streak)
- Marcador persistente de "hora de subir carga" baseado na última sessão registrada
- Plano de treino PPL 2x/semana adaptado (ênfase em peitoral inferior, restrições de
  joelho/escoliose, alternativas de exercício por limitação de equipamento)
