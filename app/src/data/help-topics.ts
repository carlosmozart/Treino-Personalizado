// Ajuda do app: onde fica e o que faz cada função, por aba. "go" leva até ela (ver help-nav.ts).
import type { HelpTarget } from '../features/help/help-nav';
import type { Tab } from '../store/ui-store';

/** Seções opcionais: escondidas até a pessoa ligar. */
export type HelpNeeds = 'protocol';

export interface HelpTopic {
  id: string;
  area: Tab;
  title: string;
  /** O caminho até a função, com "›" entre os passos. */
  where: string;
  what: string;
  /** Outras palavras que a pessoa pode buscar. */
  keywords?: string;
  go?: HelpTarget;
  needs?: HelpNeeds;
}

export const HELP_AREAS: readonly { id: Tab; label: string; intro: string }[] = [
  { id: 'inicio', label: 'Início', intro: 'O resumo do dia: o treino de hoje, a semana, o peso e a água.' },
  { id: 'plano', label: 'Plano', intro: 'Onde se monta e se edita o plano de treino.' },
  { id: 'treino', label: 'Treino', intro: 'O treino em andamento, série por série.' },
  { id: 'progresso', label: 'Progresso', intro: 'Gráficos, metas, histórico e o protocolo (quando ligado).' },
  { id: 'perfil', label: 'Perfil', intro: 'Seus dados, as seções opcionais, os ajustes e o backup.' }
];

/** Como ligar cada seção opcional, para a Ajuda explicar quando ela está desligada. */
export const HELP_NEEDS: Record<HelpNeeds, { off: string; go: HelpTarget }> = {
  protocol: { off: 'Está desligado. Ligue em Perfil › Saúde › Protocolo.', go: { tab: 'perfil', anchor: 'protocolo-ligar' } }
};

export const HELP_TOPICS: readonly HelpTopic[] = [
  // ---------- Início ----------
  {
    id: 'hoje', area: 'inicio', title: 'Treino de hoje',
    where: 'Início › cartão do treino de hoje',
    what: 'Mostra o treino do dia pelo seu plano e o botão para começar. Se um músculo do treino ainda se recupera de um treino recente, aparece um aviso. Depois do treino feito, "Fazer mais um treino hoje" abre outro dia do plano. Sem plano, é por aqui que se cria o primeiro.',
    keywords: 'começar iniciar dia recuperação dois treinos manhã tarde', go: { tab: 'inicio', anchor: 'hoje' }
  },
  {
    id: 'semana', area: 'inicio', title: 'Semana e dias sem treino',
    where: 'Início › faixa da semana',
    what: 'Os dias treinados ficam verdes. Toque num dia sem treino para registrar falta com o motivo (doente, feriado, viagem, lesão, trabalho): vale para um dia que passou ou que ainda vem, e o dia não quebra a sequência nem toca o lembrete. No cartão de hoje há "Hoje não vou treinar: registrar falta". Também dá para registrar outra atividade: o ponto laranja é atividade (corrida, futebol) e o roxo é recuperação (alongamento, yoga, sauna, massagem). Hoje e os dias que vêm aceitam "Mais treinos neste dia": outro treino do plano só naquela data (ponto azul), que aparece no Início e no lembrete.',
    keywords: 'sequência motivo falta faltei feriado doente atividade corrida recuperação sauna mais treinos dois treinos data extra', go: { tab: 'inicio', anchor: 'semana' }
  },
  {
    id: 'remarcar', area: 'inicio', title: 'Remarcar o treino do dia',
    where: 'Início › cartão do treino de hoje › Hoje não dá: remarcar para outro dia',
    what: 'Passa o treino de hoje para outro dia da semana, sem mexer no plano. Dá para desfazer.',
    keywords: 'mover trocar dia adiar', go: { tab: 'inicio', anchor: 'hoje' }
  },
  {
    id: 'peso', area: 'inicio', title: 'Registrar o peso',
    where: 'Início › Peso › + Registrar (ou Perfil › Seus dados)',
    what: 'Cada pesagem entra no gráfico de peso. Um valor muito diferente do anterior pede confirmação, para pegar dígito trocado. Ao pesar, aparecem as últimas pesagens e há quanto tempo foram; uma de mais de duas semanas fica em destaque.',
    keywords: 'pesagem balança kg', go: { tab: 'inicio', anchor: 'peso' }
  },
  {
    id: 'agua', area: 'inicio', title: 'Água do dia',
    where: 'Início › Água',
    what: 'Toque em + Copo ou + Garrafa para somar o que bebeu. A meta vem do seu peso e da sua atividade (preencha em Perfil › Seus dados).',
    keywords: 'hidratação copo litros', go: { tab: 'inicio', anchor: 'agua' }
  },
  {
    id: 'organizar-inicio', area: 'inicio', title: 'Organizar o Início',
    where: 'Início › Organizar o Início (no fim da tela)',
    what: 'Escolha o que aparece no Início e em que ordem: esconda o que não usa (água, peso, plano…) e suba o que mais olha. Esconder não apaga nada. Logo abaixo do treino de hoje, "Feito hoje" lista cada treino já feito no dia; tocar abre o resumo.',
    keywords: 'esconder ordem cartões personalizar organizar feito hoje', go: { tab: 'inicio', anchor: 'organizar-inicio' }
  },
  {
    id: 'deload', area: 'inicio', title: 'Semana de deload',
    where: 'Início › Plano de treino › Marcar esta semana como deload',
    what: 'Uma semana leve para recuperar: cerca de 60% da carga. Esses treinos não contam para a progressão. O app também sugere um deload quando as cargas caem.',
    keywords: 'descanso recuperação leve', go: { tab: 'inicio', anchor: 'plano-inicio' }
  },

  // ---------- Plano ----------
  {
    id: 'novo-plano', area: 'plano', title: 'Criar um plano',
    where: 'Início › Plano de treino › Novo plano (ou Plano › Planos)',
    what: 'Escolha um modelo pronto (corpo inteiro, ABC, em casa…), responda cinco perguntas em "Montar meu plano", comece do zero ou peça a uma IA e cole a resposta.',
    keywords: 'modelo montar ia chatgpt novo', go: { tab: 'plano', anchor: 'planos' }
  },
  {
    id: 'editar-dia', area: 'plano', title: 'Editar os exercícios de um dia',
    where: 'Plano › cartão do dia',
    what: 'Toque num exercício para mudar séries, repetições, carga e descanso, e para fazer as últimas séries em drop-set ou rest-pause, e para ligar o 5/3/1 pela carga máxima de treino (TM), num ciclo de quatro treinos deste exercício. "Depois da primeira série" deixa as outras mais leves (back-off, numa % da primeira, com as próprias repetições; só a primeira decide quando a carga sobe). "Até a falha" vale para nenhuma, a última, todas ou as séries que você escolher. "Segurar cada rep" põe uma pausa em cada repetição, com um guia que conta no treino. "Adicionar exercício" no fim do dia busca na biblioteca. No lápis do dia fica a "Observação do treino", que aparece no topo quando o treino começa, e o "Segundo treino no mesmo dia", que o Início oferece depois do primeiro.',
    keywords: 'séries repetições carga descanso adicionar drop rest pause técnica observação nota falha amrap 531 wendler tm segundo treino dois por dia backoff back-off principal top set segurar isometria reabilitação', go: { tab: 'plano', anchor: 'dias' }
  },
  {
    id: 'biblioteca', area: 'plano', title: 'Biblioteca de exercícios',
    where: 'Plano › Biblioteca',
    what: 'Todos os exercícios, com ilustração. Dá para favoritar, criar o seu, fazer uma cópia sua de um exercício (mesmo grupo e equipamento, outro nome e histórico novo) e adicionar um exercício em vários dias de uma vez ("Em vários dias…"). Na busca, "um braço", "uma perna" e "unipodal" também acham os unilaterais.',
    keywords: 'exercício favorito criar ilustração copiar duplicar cópia buscar unilateral', go: { tab: 'plano', anchor: 'biblioteca' }
  },
  {
    id: 'rotacao', area: 'plano', title: 'Dias da semana ou rotação A/B/C',
    where: 'Plano › Como o plano anda',
    what: 'Por dia da semana, cada treino tem o seu dia. Na rotação, o próximo treino é o seguinte ao último feito, em qualquer dia. Fez um fora de ordem? Em "Ordem da volta", toque no que deve ser o próximo.',
    keywords: 'abc sequência ordem', go: { tab: 'plano', anchor: 'como-anda' }
  },
  {
    id: 'progressao', area: 'plano', title: 'Progressão de carga',
    where: 'Plano › Planos › Progressão de carga (e Perfil › Treino › Carga e progressão)',
    what: 'O treino abre com a carga sugerida pelo histórico e uma linha dizendo o porquê. Se você anota o esforço (RIR ou RPE), ele conta: com 3 ou mais repetições de reserva em todas as séries a carga sobe dois degraus, e sem reserva nenhuma (RIR 0) ela fica. A carga sobe no máximo uma vez por semana, e os treinos mais leves não contam. Depois de quatro semanas sem um exercício, ele abre com a carga de antes e você escolhe manter, ir mais leve ou subir. Prefere repetir a última carga ou a do plano? Mude em Perfil. Com "Halteres que você tem" (Perfil › Treino › Carga e progressão), a carga dos exercícios com halteres sobe e desce nos halteres que existem.',
    keywords: 'aumentar carga sugestão automática dupla linear rir rpe reserva esforço halteres halter', go: { tab: 'plano', anchor: 'planos' }
  },
  {
    id: 'trocar', area: 'plano', title: 'Trocar um exercício por outro',
    where: 'Plano › toque no exercício › Trocar exercício (ou no treino: ⋯ do exercício › Trocar exercício)',
    what: 'Troca, por exemplo, a Remada Cavalinho pela Remada Curvada sem apagar e montar de novo: ficam as séries, as repetições e o descanso, e o antigo vira reserva. Trocou durante o treino? O app pergunta se vale só para hoje ou para o plano também.',
    keywords: 'substituir mudar exercício trocar reserva', go: { tab: 'plano', anchor: 'dias' }
  },
  {
    id: 'travar', area: 'plano', title: 'Travar a carga',
    where: 'Plano › toque no exercício › Travar a carga (ou no treino, nos ⋯ do exercício)',
    what: 'O exercício abre sempre com a mesma carga, sem a progressão mexer. O cadeado aparece no cartão.',
    keywords: 'cadeado fixar carga', go: { tab: 'plano', anchor: 'dias' }
  },
  {
    id: 'superset', area: 'plano', title: 'Superset',
    where: 'Plano › toque no exercício › Superset com o próximo exercício',
    what: 'Liga dois exercícios para fazer um atrás do outro; o descanso vem só depois do segundo. Se quiser respirar entre os dois, escolha uma "Pausa antes do próximo" (15 s a 90 s) no exercício.',
    keywords: 'bi-set conjugado pausa transição', go: { tab: 'plano', anchor: 'dias' }
  },
  {
    id: 'compartilhar-plano', area: 'plano', title: 'Compartilhar o plano',
    where: 'Plano › Planos › Compartilhar este plano (arquivo)',
    what: 'Gera um arquivo só com o plano para mandar a outra pessoa. As cargas (com a TM do 5/3/1) e as suas observações e dicas só vão se você marcar, e dá para ler os textos antes. Na importação, o app mostra o que precisou adaptar e pergunta se você quer usar os pesos das máquinas de quem mandou. Quem recebe usa "Importar plano de um arquivo", no mesmo lugar, e escolhe: como um plano novo ou juntando ao plano atual (os treinos do arquivo entram nos dias vazios e, nos outros, os exercícios que faltam vão para o fim). Se você já tem um plano com o mesmo nome, o novo ganha um número ("ABC 3× (2)"). "Plano em PDF, com as figuras" faz o plano para imprimir ou mandar, com as mesmas escolhas.',
    keywords: 'enviar arquivo amigo personal importar juntar mesclar pdf imprimir papel', go: { tab: 'plano', anchor: 'planos' }
  },

  // ---------- Treino ----------
  {
    id: 'comecar', area: 'treino', title: 'Começar um treino',
    where: 'Treino › escolha o dia (ou Início › Começar)',
    what: 'Abre o treino do plano. Embaixo dos dias: "Montar o treino de hoje pelos grupos" e "Treino livre, sem seguir o plano". Com o treino aberto, Opções do treino › "Trocar ou cancelar treino" também junta outro dia do plano, ou de outro plano, no fim (ex.: o de abdômen), e cada exercício continua ligado ao seu dia.',
    keywords: 'iniciar livre juntar combinar abdômen', go: { tab: 'treino' }
  },
  {
    id: 'serie', area: 'treino', title: 'Marcar uma série',
    where: 'Treino › linha da série › ✓',
    what: 'Ajuste carga e repetições e toque no ✓. O descanso começa sozinho. A seta ao lado compara com a última vez.',
    keywords: 'concluir série repetição carga check', go: { tab: 'treino' }
  },
  {
    id: 'menu-serie', area: 'treino', title: 'Opções da série',
    where: 'Treino › toque no número da série',
    what: 'Marca até a falha, drop-set ou rest-pause, anota o esforço (RIR ou RPE, quando ligado em Perfil) e uma nota na série.',
    keywords: 'falha drop rest pause rir rpe esforço nota', go: { tab: 'treino' }
  },
  {
    id: 'menu-exercicio', area: 'treino', title: 'Opções do exercício',
    where: 'Treino › ⋯ no cartão do exercício',
    what: 'Adicionar ou tirar séries e aquecimento, calculadora de anilhas, trocar o exercício, ver o histórico dele, travar a carga ou tirar do treino.',
    keywords: 'trocar anilhas histórico aquecimento remover', go: { tab: 'treino' }
  },
  {
    id: 'anilhas', area: 'treino', title: 'Calculadora de anilhas',
    where: 'Treino › ⋯ do exercício › Anilhas na barra',
    what: 'Diz quanto pôr de cada lado. Cada exercício guarda a sua barra (olímpica, W, hexagonal…), e você marca as anilhas que a academia tem.',
    keywords: 'barra peso lado placas', go: { tab: 'treino' }
  },
  {
    id: 'descanso', area: 'treino', title: 'Descanso e alarme',
    where: 'Treino › barra do descanso (embaixo)',
    what: 'Conta o descanso e avisa no fim, inclusive com a tela bloqueada no Android. Na notificação dá para fazer −15s, +15s e Pular. Quando o tempo acaba, a barra mostra "Pronto" e continua contando o que passou (+0:23), até a próxima série ou "Ok". O tempo padrão fica em Perfil › Treino › Descanso.',
    keywords: 'timer cronômetro notificação alarme som passou atrasado', go: { tab: 'perfil', anchor: 'descanso' }
  },
  {
    id: 'foco', area: 'treino', title: 'Um exercício por vez',
    where: 'Treino › Opções do treino (⋯, ao lado de Concluir)',
    what: 'Mostra só o exercício atual. Deslize o cartão para a esquerda ou a direita para passar de exercício.',
    keywords: 'foco modo deslizar', go: { tab: 'treino' }
  },
  {
    id: 'adicionar-no-treino', area: 'treino', title: 'Adicionar exercício no meio do treino',
    where: 'Treino › fim da lista › Adicionar exercício',
    what: 'Inclui um exercício só no treino de hoje. Depois você decide se ele vai para o plano.',
    keywords: 'incluir extra', go: { tab: 'treino' }
  },
  {
    id: 'gestos', area: 'treino', title: 'Deslizar para apagar ou copiar',
    where: 'Treino › deslize a linha da série',
    what: 'Para a esquerda apaga, para a direita copia. Funciona também nos exercícios do plano, nas pesagens e no histórico. Dá para desligar em Perfil › Treino › Durante o treino.',
    keywords: 'gesto swipe arrastar', go: { tab: 'perfil', anchor: 'durante' }
  },
  {
    id: 'concluir', area: 'treino', title: 'Concluir ou cancelar o treino',
    where: 'Treino › Concluir (no topo)',
    what: 'Salva o treino no histórico e mostra o resumo. Se o treino saiu diferente do plano (mais séries, outra carga, um exercício trocado ou que ficou de fora), o resumo lista as diferenças: marque o que deve ficar assim e toque em "Levar ao plano". Para descartar ou trocar de dia, use "Trocar ou cancelar treino", logo abaixo do tempo.',
    keywords: 'finalizar terminar salvar descartar diferente atualizar plano', go: { tab: 'treino' }
  },

  // ---------- Progresso ----------
  {
    id: 'estatisticas', area: 'progresso', title: 'Estatísticas e gráficos',
    where: 'Progresso › Estatísticas',
    what: 'Volume semanal, séries por grupo muscular, mapa de calor, a evolução de cada exercício, a recuperação de cada músculo e o equilíbrio entre supino, remada, agachamento, terra e desenvolvimento. Fixe até 8 exercícios principais para tê-los como atalho na evolução. Ao lado do 1RM estimado, entre parênteses, a faixa de outras fórmulas nessas repetições. "Organizar esta tela" escolhe o que aparece e em que ordem.',
    keywords: 'gráfico volume evolução calor principais fixar recuperação cansaço equilíbrio proporção', go: { tab: 'progresso', view: 'stats', anchor: 'progresso-vistas' }
  },
  {
    id: 'metas', area: 'progresso', title: 'Metas, peso e medidas',
    where: 'Progresso › Metas',
    what: 'Meta de peso com o gráfico das pesagens e as medidas do corpo (cintura, braço, % de gordura…). As últimas medidas também aparecem num cartão do Início.',
    keywords: 'meta peso medidas cintura gordura', go: { tab: 'progresso', view: 'goals', anchor: 'progresso-vistas' }
  },
  {
    id: 'fotos', area: 'progresso', title: 'Fotos de progresso',
    where: 'Progresso › Metas › Fotos de progresso',
    what: 'Tire ou escolha fotos do corpo (frente, lado, costas) e compare duas datas lado a lado ou deslizando, com zoom nas duas. As fotos não vão para o backup comum; para trocar de celular, use "Salvar cópia das fotos". Dá para ligar um lembrete a cada 2, 4 ou 8 semanas.',
    keywords: 'foto corpo antes depois comparar câmera espelho', go: { tab: 'progresso', view: 'goals', anchor: 'fotos' }
  },
  {
    id: 'historico', area: 'progresso', title: 'Histórico dos treinos',
    where: 'Progresso › Histórico',
    what: 'Todos os treinos feitos, numa lista por mês ou num calendário (cada dia com o treino e o volume; num dia sem treino, "Registrar treino neste dia"). Em cada um: corrigir, mudar a data, reabrir, copiar como texto ou salvar como imagem (o resumo ou com todas as séries).',
    keywords: 'treinos feitos passado corrigir whatsapp imagem calendário mês dia', go: { tab: 'progresso', view: 'history', anchor: 'progresso-vistas' }
  },
  {
    id: 'treino-passado', area: 'progresso', title: 'Registrar um treino passado ou outra atividade',
    where: 'Progresso › Histórico › Registrar treino passado / Registrar atividade',
    what: 'Para o treino que ficou sem registro: pelo plano, marcando as séries, ou digitando um exercício por linha ("Supino reto 3x10 60"). E para uma corrida, futebol, sauna… que entra na semana.',
    keywords: 'esqueci atividade corrida digitar escrever texto', go: { tab: 'progresso', view: 'history', anchor: 'progresso-vistas' }
  },
  {
    id: 'protocolo', area: 'progresso', title: 'Protocolo: doses, diário e exames',
    where: 'Progresso › Protocolo (e as doses de hoje no Início)',
    what: 'Para quem já faz uso de hormônios, peptídeos ou medicamentos: o histórico de doses, sintomas, pressão, exames e o estoque do frasco. O app só registra; não incentiva o uso nem indica doses.',
    keywords: 'hormônio peptídeo medicamento dose frasco exame', needs: 'protocol', go: { tab: 'progresso', view: 'protocol', anchor: 'progresso-vistas' }
  },

  // ---------- Perfil ----------
  {
    id: 'dados', area: 'perfil', title: 'Seus dados e saúde',
    where: 'Perfil › Seus dados e Saúde',
    what: 'Nome, nascimento, altura, peso e atividade. Com eles o app calcula IMC, metabolismo basal, gasto diário e a meta de água.',
    keywords: 'imc metabolismo calorias altura nome', go: { tab: 'perfil' }
  },
  {
    id: 'ligar-protocolo', area: 'perfil', title: 'Ligar o Protocolo',
    where: 'Perfil › Saúde › Protocolo',
    what: 'Liga a aba Protocolo no Progresso e o cartão das doses no Início. Desligar só esconde: nada é apagado.',
    keywords: 'hormônio peptídeo ativar habilitar', go: { tab: 'perfil', anchor: 'protocolo-ligar' }
  },
  {
    id: 'rpg', area: 'perfil', title: 'Modo RPG',
    where: 'Perfil › Modo RPG (depois do backup)',
    what: 'Seus treinos viram a evolução de um personagem: classes, missões e atributos. Toque no personagem para abrir a ficha. Aparece depois dos primeiros treinos.',
    keywords: 'personagem jogo classe nível', go: { tab: 'perfil', anchor: 'rpg' }
  },
  {
    id: 'buscar-ajustes', area: 'perfil', title: 'Buscar nos ajustes',
    where: 'Perfil › Buscar nos ajustes (no topo)',
    what: 'Digite o que procura ("tela", "alarme", "backup") e toque no resultado: o app abre o bloco certo e destaca o ajuste.',
    keywords: 'procurar configuração opção achar', go: { tab: 'perfil', anchor: 'buscar-ajustes' }
  },
  {
    id: 'relogio', area: 'perfil', title: 'Relógio (Redmi Watch, Mi Band e outros)',
    where: 'Perfil › Treino › Relógio (Health Connect), só no app do Android',
    what: 'O relógio grava no Health Connect do Android pelo app dele: no Mi Fitness (Redmi Watch, Mi Band), em Perfil › Health Connect, ligue o compartilhamento de batimentos, sono e passos. Com "Ler do relógio", o app mostra a média e a máxima dos batimentos de cada treino (no histórico e em Feito hoje), o sono da noite e os passos no Início, e já marca o Sono do check-in. O app também lembra, no começo do treino, de iniciar no relógio (dá para desligar). Com "Gravar os treinos", cada treino terminado vira uma sessão de musculação no Health Connect (aparece no Google Fit, Samsung Health e outros). Se você grava a musculação no relógio, os batimentos vêm do horário que ele gravou. Corrida, caminhada, bicicleta e outras atividades gravadas no relógio aparecem no Início para registrar com um toque. Em Progresso › Estatísticas, o cartão Sono e passos mostra as últimas 4 semanas e compara o volume do treino depois de noites curtas e boas. Os batimentos chegam quando o relógio sincroniza com o celular, não ao vivo. Os dados ficam no aparelho.',
    keywords: 'smartwatch relógio xiaomi redmi watch mi band mi fitness health connect google fit samsung health batimentos frequência cardíaca sono passos'
  },
  {
    id: 'passo-carga', area: 'treino', title: 'De quanto em quanto a carga sobe',
    where: 'No treino: ⋯ do exercício › Carga sobe de quanto em quanto. No Plano: abra o exercício › Subir (kg)',
    what: 'Cada máquina sobe de um jeito: escolha 1, 1,25, 2,5, 5 ou 10 kg, ou digite outro valor. Os botões de carga do treino passam a andar nesse passo, e a sugestão de subir a carga também. Vale para o exercício em todos os planos. Se a máquina tem pesos irregulares, informe a pilha dela no Plano.',
    keywords: 'incremento máquina passo aumentar peso 2,5 5 kg polia placa'
  },
  {
    id: 'ajustes-treino', area: 'perfil', title: 'Ajustes do treino',
    where: 'Perfil › Treino (ou Opções do treino › Ajustes do treino, durante o treino)',
    what: 'Descanso, aquecimento automático (com a rampa que você escolher), carga ao abrir o treino, botões de ajuste de carga, os halteres que você tem, esforço por série (RIR ou RPE), check-in do dia e mais.',
    keywords: 'configurações opções aquecimento rir rpe', go: { tab: 'perfil', anchor: 'ajustes-treino' }
  },
  {
    id: 'lembretes', area: 'perfil', title: 'Lembretes e começo da semana',
    where: 'Perfil › Treino › Avisos e semana',
    what: 'Lembrete nos dias de treino, som e vibração do descanso e se a semana começa na segunda, no domingo ou no sábado.',
    keywords: 'notificação lembrete alarme domingo segunda sábado', go: { tab: 'perfil', anchor: 'avisos' }
  },
  {
    id: 'aparencia', area: 'perfil', title: 'Tema, cor e tamanho do texto',
    where: 'Perfil › Aparência',
    what: 'Claro, escuro ou do sistema, a cor de destaque, o tamanho do texto e os temas de época.',
    keywords: 'escuro claro cor fonte letra grande natal halloween dourado presente advento neve globo sacudir', go: { tab: 'perfil', anchor: 'aparencia' }
  },
  {
    id: 'backup', area: 'perfil', title: 'Backup dos dados',
    where: 'Perfil › Dados e backup',
    what: 'Os dados ficam no aparelho. Faça um backup antes de trocar de celular; dá para pôr senha. No Android há uma cópia automática dentro do app (com senha, ela vai para Downloads) e, se você aceitar, uma cópia na sua conta Google.',
    keywords: 'salvar exportar importar restaurar celular novo senha', go: { tab: 'perfil', anchor: 'backup' }
  },
  {
    id: 'importar', area: 'perfil', title: 'Trazer o histórico do Strong ou do Hevy',
    where: 'Perfil › Dados e backup › Importar treinos do Strong ou do Hevy',
    what: 'Exporte os treinos em CSV no outro app e escolha o arquivo: o app mostra quantos treinos e quais exercícios entram antes de importar. Os nomes viram os da biblioteca, e a progressão de carga continua de onde você parou.',
    keywords: 'importar strong hevy csv outro app trocar histórico', go: { tab: 'perfil', anchor: 'backup' }
  },
  {
    id: 'atualizar', area: 'perfil', title: 'Atualizações, novidades e problemas',
    where: 'Perfil › Sobre',
    what: 'Procura versão nova, mostra as novidades, os créditos, o registro de erros e "Relatar um problema". "Gerar relatório" junta num arquivo o que o app sugeriu, o que você fez e a conferência dos dados, sem nome, peso, saúde nem notas.',
    keywords: 'versão atualizar erro bug relatar relatório log', go: { tab: 'perfil', anchor: 'sobre' }
  }
];

const normalize = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Busca sem acento nem caixa: todas as palavras precisam aparecer no título, no caminho, no texto ou nas palavras-chave. */
export function searchHelp(query: string, topics: readonly HelpTopic[] = HELP_TOPICS): HelpTopic[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [...topics];
  return topics.filter(t => {
    const text = normalize(`${t.title} ${t.where} ${t.what} ${t.keywords ?? ''}`);
    return words.every(w => text.includes(w));
  });
}
