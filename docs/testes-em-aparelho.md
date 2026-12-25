# Roteiro de teste em aparelho — Treino Personalizado

Execute este roteiro em pelo menos um Android físico antes de enviar o APK a novos testadores.
Use uma instalação nova e, se possível, um aparelho que já tenha o app com dados para a etapa de backup.

Não é preciso anotar. O app registra sozinho o que foi testado e em que condição (tela bloqueada, música, permissões, fonte, TalkBack). No APK de teste, **Perfil › Sobre › Gerar relatório** mostra o que falta do roteiro; no fim, salve o relatório e mande o arquivo.

O registro não percebe três coisas: se o som foi mesmo ouvido e quantas vezes, se a fala do TalkBack fez sentido e se algo ficou feio sem passar da borda. Escreva essas em **Aconteceu algo estranho?**.

## Instalação e primeira abertura

- Instale o APK e confirme o nome, ícone e tela de abertura.
- Em **Perfil › Dados e backup**, toque em **Restaurar**, escolha um backup válido e confirme que o perfil, os planos e o histórico aparecem.
- Repita com um arquivo que não seja backup e confirme que ele é recusado sem apagar os dados atuais.
- Abra o teclado em campos de Perfil, Planos e observação de exercício. O campo em foco deve continuar visível acima do teclado.

## Treino e navegação

- Navegue por Início, Plano, Treino, Progresso e Perfil.
- Durante um treino, role a tela: o cabeçalho deve encolher uma vez, sem tremer, e nada deve passar por baixo da barra de status.
- Altere uma repetição, carga e observação; feche e reabra o app. Os valores devem continuar salvos.
- Conclua um treino, verifique o relatório, o check-in, o histórico e o calendário.
- Inicie o cronômetro de descanso, deixe o app em segundo plano e volte; confirme que o tempo continua correto.

## Dados, arquivos e atualização

- Exporte o backup e guarde-o no Drive ou em Downloads. Importe-o de volta em uma instalação de teste.
- Atualize o APK por cima da mesma instalação. Android deve oferecer **Atualizar**, não uma segunda instalação, e os dados devem permanecer.
- Salve a cópia das fotos de progresso (de preferência com mais de 60) e restaure em outra instalação.
- Sem senha no backup automático, registre uma pesagem: nada novo deve aparecer em Downloads/TreinoPersonalizado, e a cópia do dia deve aparecer em **Cópias guardadas no app**, no Perfil, e restaurar. Registre outra pesagem no mesmo dia: continua uma cópia só.
- Ponha uma senha no backup automático, registre uma pesagem e restaure a cópia que saiu em Downloads/TreinoPersonalizado.
- Responda à pergunta sobre a conta Google no Início, feche e abra o app: a chave em **Perfil › Dados e backup** deve guardar a resposta.
- Teste sem internet: abra o app, registre uma série e exporte um backup.

- No APK de teste, com um backup de verdade restaurado e pelo menos uma foto de progresso, gere o relatório. A linha **Ensaio do banco novo** deve dizer que a cópia ficou igual. Repita sem internet, e uma vez com um treino aberto.
- No APK de teste, com o banco novo em uso, um treino aberto e o descanso contando, abra **Perfil › Sobre › Abrir a tela Sobre nova**. Troque o tema e volte pela seta, pelo gesto e pelo ícone do app. O tema deve continuar trocado, e o treino, o descanso e a rolagem, como estavam. Repita com a fonte ampliada, com o TalkBack e com "Não manter atividades" ligado.
- Com o banco novo em uso, abra **Progresso › Histórico › Abrir o Histórico novo**. Compare dois ou três treinos com a lista de sempre: séries, setas, troféus e batimentos. Role até o fim e veja se trava. Toque em **Calendário**, volte alguns meses e abra um dia com treino.
- Ainda com o banco novo, abra **Progresso › Estatísticas › Abrir as Estatísticas novas**. Compare os números, o volume, as séries e a recuperação com a tela de sempre. Veja se demora a abrir.
- Gere o relatório de novo e feche o app antes de ele aparecer. Abra e gere outra vez: a cópia deve ficar igual.

## Serviços nativos

- Comece um descanso, bloqueie a tela e use −15s, +15s e Pular no aviso. Cada toque deve valer uma vez, e a tela do app deve mostrar o mesmo tempo ao voltar.
- Deixe um descanso acabar com a tela bloqueada e música tocando. O aviso toca uma vez só. Depois gere o relatório em **Perfil › Sobre** e veja a linha **Último alarme do descanso**.
- Repita sem a permissão de alarme exato (Android 12 ou mais novo). O relatório deve dizer que faltou a permissão.
- Feche o app no meio do descanso (deslize dos recentes) e abra de novo: a contagem volta no mesmo treino.
- Ao salvar um backup, cancele o seletor: não pode aparecer mensagem de sucesso. Depois salve por cima de um backup antigo e restaure o arquivo.
- Com "Não manter atividades" ligado nas opções do desenvolvedor, salve um backup: o arquivo deve sair completo.
- Com lembretes ligados, tire a permissão de notificação, abra o app, devolva a permissão e volte ao app. Os lembretes devem chegar, sem repetição. Repita depois de reiniciar o aparelho.
- Com o relógio ligado, abra o treino em **Progresso › Histórico**: deve aparecer de que app vieram os batimentos. Toque em **Não são deste treino**, feche e abra o app: eles não voltam até tocar em **Voltar a buscar**.

## Acessibilidade e visual

- Navegue com teclado físico ou leitor de tela, quando disponível. O controle em foco deve ter contorno visível e os botões de fechar devem ter nome compreensível.
- Confira em telas pequenas e grandes; o app opera apenas em retrato por projeto.
- Registre para cada falha: modelo do aparelho, versão do Android, passo a passo, captura de tela e, se possível, o backup anonimizado.

## Critério para distribuição

Não distribua a versão se houver perda de dados, impossibilidade de importar/exportar backup, travamento, erro ao atualizar por cima do APK anterior ou bloqueio do teclado sobre o campo em uso.
