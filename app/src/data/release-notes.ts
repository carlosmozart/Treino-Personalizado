// Novidades por versão, mostradas uma vez depois de atualizar (e em Perfil → Sobre).
export interface ReleaseNote { version: string; date: string; items: string[] }

export const RELEASE_NOTES: readonly ReleaseNote[] = [
  {
    version: '3.43.0',
    date: '2026-12',
    items: [
      'Relógio: sono, passos e os batimentos de cada treino (Perfil › Relógio).',
      'Corrida, elíptico e outras atividades do relógio entram com um toque.',
      'Sono e passos no Progresso, e o treino depois de noites curtas e boas.',
      'Back-off, falha nas séries que você escolher e segurar cada repetição.',
      'Halteres que você tem: a progressão anda nos pesos que existem.',
      'Tela do treino mais limpa e mais treinos numa data.',
      'O backup não fecha mais o app, e nada passa por baixo da barra de status.'
    ]
  },
  {
    version: '3.42.0',
    date: '2026-12',
    items: [
      'Registrar falta (doente, feriado, viagem) sem quebrar a sequência.',
      'O plano aprende com o treino: leve ao plano o que saiu diferente.',
      'Recuperação por músculo, com aviso no treino de hoje.',
      '5/3/1 no plano e equilíbrio entre os exercícios principais.',
      'Dois treinos no mesmo dia e juntar treinos (o do dia + abdômen).',
      'Plano em PDF, com as figuras, para imprimir.'
    ]
  },
  {
    version: '3.41.0',
    date: '2026-12',
    items: [
      'Fotos de progresso: tire, guarde e compare lado a lado.',
      'Importe seus treinos do Strong ou do Hevy.',
      'Registrar treino passado digitando: "Supino reto 3x10 60".',
      'Histórico em calendário: cada dia com o treino e o volume.',
      'Organize o Início e busque qualquer ajuste no Perfil.',
      'Drop-set no plano e, no Natal, sacuda o celular para nevar.'
    ]
  },
  {
    version: '3.40.0',
    date: '2026-12',
    items: [
      'Calendário do advento: os sábados trazem um presente que fica para sempre.',
      'Pulou versões? Agora você vê as novidades de todas.',
      'Porta 24: um agradecimento com os números do seu ano.',
      'Natal: neve na borda dos cartões.'
    ]
  },
  {
    version: '3.39.1',
    date: '2026-11',
    items: [
      'Plano: "Trocar exercício" troca um exercício por outro sem apagar e montar de novo.',
      'Trocou no treino? O app pergunta se vale para o plano também.'
    ]
  },
  {
    version: '3.39.0',
    date: '2026-11',
    items: [
      'Ajuda: toque no ? ao lado do título de qualquer tela para ver onde fica e o que faz cada função.',
      'Tour guiado de 1 minuto pelas abas (convite no Início, e refaça pela Ajuda).',
      'Ao ligar o Protocolo, o app mostra onde ele fica e leva até lá.'
    ]
  },
  {
    version: '3.38.0',
    date: '2026-11',
    items: [
      'Pesagem muito diferente da anterior pede confirmação antes de salvar.',
      'Biblioteca: adicione um exercício em vários dias de uma vez.',
      'Perfil: "Relatar um problema" com a versão e o aparelho preenchidos.'
    ]
  },
  {
    version: '3.37.0',
    date: '2026-11',
    items: [
      'Cadeado no exercício com a carga travada.',
      'Anilhas: cada exercício com a sua barra (olímpica, feminina, W ou hexagonal).',
      'Drop-set, rest-pause e esforço em RIR ou RPE, no menu da série.',
      'Barra fixa e paralela assistidas: menos ajuda é progresso.',
      'Deslize para apagar pesagens e treinos do histórico.'
    ]
  },
  {
    version: '3.36.1',
    date: '2026-11',
    items: [
      'Correção: some o aviso "Algo deu errado" que aparecia ao abrir a 3.36.0.'
    ]
  },
  {
    version: '3.36.0',
    date: '2026-11',
    items: [
      'Descanso na barra de notificações, com −15s, +15s e Pular sem abrir o app.',
      'Protocolo: cartão Estoque, com quanto resta no frasco e até quando dá.',
      'Modo foco: deslize o cartão para ir ao próximo exercício ou voltar.'
    ]
  },
  {
    version: '3.35.0',
    date: '2026-11',
    items: [
      'Protocolo: corrija uma dose ou um registro do diário pelo lápis.',
      'Protocolo: lembrete para refazer os exames de sangue, no cartão Exames.',
      'App do celular mais leve.'
    ]
  },
  {
    version: '3.34.0',
    date: '2026-11',
    items: [
      'Nova seção opcional Protocolo, para quem já usa hormônios, peptídeos ou medicamentos ter histórico e controle. Liga em Perfil → Saúde.',
      'Doses de hoje, lembrete na hora (discreto), ml de cada dose, diário de sintomas, pressão e exames, e resumo para a consulta.',
      'O app não incentiva o uso nem indica doses: tudo vem de você, e o acompanhamento é com o seu médico.'
    ]
  },
  {
    version: '3.33.0',
    date: '2026-11',
    items: [
      'Registre atividades direto da semana no Início.',
      'Com o texto grande, o nome do treino aparece em duas linhas.',
      'O app abre mais leve: as telas carregam quando você usa.'
    ]
  },
  {
    version: '3.32.0',
    date: '2026-11',
    items: [
      'Registre corrida, futebol, sauna e outras atividades no Histórico; elas aparecem na semana do Início.',
      'Tamanho do texto em quatro passos, em Perfil → Aparência.',
      'O aviso de fim do descanso diz qual é a próxima série.',
      'Plano mais curto: descanso numa linha e treinos que recolhem.'
    ]
  },
  {
    version: '3.31.1',
    date: '2026-11',
    items: [
      'Tema de Natal revisado: gatinho visível no tema claro e enfeites que não cobrem mais os cartões.',
      'Cartões de Feliz Natal no dia 25 e do seu ano em números no dia 31.'
    ]
  },
  {
    version: '3.31.0',
    date: '2026-11',
    items: [
      'Perfil mais curto: os ajustes do treino ficaram em blocos que abrem e fecham.',
      'Progresso: "Organizar esta tela" esconde e reordena os cartões.',
      'A atualização do app mostra o download em qualquer aba.',
      'Descanso com anel, e a barra do treino com uma marca por série.',
      'Corrigido: o cronômetro da prancha não passa mais de um treino para o outro.'
    ]
  },
  {
    version: '3.30.0',
    date: '2026-11',
    items: [
      'Prancha com cronômetro: 3, 2, 1, conta o tempo e marca a série sozinha.',
      'O histórico mostra quantos minutos cada exercício levou.',
      'Pilha da máquina no plano: a carga anda de pino em pino.',
      'Nível na bicicleta, remo e elíptico; e a carga em relação ao seu peso no Progresso.'
    ]
  },
  {
    version: '3.29.0',
    date: '2026-11',
    items: [
      'Na aba Treino: monte o treino de hoje escolhendo os grupos e o tempo.',
      'O app sugere uma semana de deload quando as cargas caem ou o cansaço aparece.',
      'Dê outros nomes aos exercícios na Biblioteca, e junte nomes repetidos do mesmo exercício no Progresso.',
      'Escolha com quantas séries e repetições um exercício novo começa (Perfil → Treino).'
    ]
  },
  {
    version: '3.28.0',
    date: '2026-11',
    items: [
      'Desafios do mês no Progresso: três metas feitas para você, com XP e duas conquistas novas.',
      'Na evolução do exercício: o seu nível de força e os recordes de 1 a 12 repetições.',
      'Em Metas: o ritmo do seu peso nas últimas 3 semanas, comparado com a meta.',
      'Treino salvo sozinho pode ser reaberto. E Menos movimento em Perfil → Aparência.'
    ]
  },
  {
    version: '3.27.0',
    date: '2026-11',
    items: [
      'Pausar o treino: o relógio e o descanso param, e a pausa não conta na duração.',
      'Bateu um recorde? A série ganha um troféu na hora, e antes da próxima o app diz quanto falta.',
      'Esqueceu o treino aberto? O app pergunta e, sem resposta, salva terminando na última série.',
      'Terminou cedo? O próximo treino oferece os exercícios que ficaram para trás. E mais opções em Perfil → Treino.'
    ]
  },
  {
    version: '3.26.0',
    date: '2026-11',
    items: [
      'Trave a carga de um exercício: o treino abre sempre com ela e a progressão não mexe.',
      'Mudou séries, repetições ou aquecimento no treino? O app pergunta se salva no plano ou se é só hoje.',
      'Use um treino que você já fez para criar um plano novo ou um dia do plano.',
      'Check-in do dia (Perfil → Treino): num dia puxado, o app oferece um treino mais leve, fora da progressão.'
    ]
  },
  {
    version: '3.25.0',
    date: '2026-11',
    items: [
      'Criar um plano do zero agora é guiado: escolha os dias e se é semana fixa ou rotação, e os treinos já nascem com nome.',
      'Adicionar exercício: escolha pelo grupo muscular e ponha vários de uma vez.',
      'Aquecimento automático nos compostos (Perfil → Treino): barra, 40%, 60% e 80% até a carga do dia.',
      'Descanso só de uma série, pelo número da série. E opções para contar aquecimento e peso do corpo no volume.'
    ]
  },
  {
    version: '3.24.0',
    date: '2026-11',
    items: [
      'Novo modo RPG, opcional: ligue em Perfil e seus treinos viram a evolução de um personagem, com classe, nível, missões e atributos.',
      'Dois temas: Clássico (Espadachim, Mago…) ou Maromba (Gladiador Marombeiro, Rato de Academia, Ninja do HIIT…).',
      'Monte o seu personagem: pele, cabelo, olhos, rosto e barba. A roupa muda com a classe.',
      'Level up animado a cada nível de classe. Tudo vem do seu histórico; desligar não apaga nada.'
    ]
  },
  {
    version: '3.23.0',
    date: '2026-11',
    items: [
      'Progresso → Séries da semana: quantas séries cada grupo levou na semana, contra a faixa que costuma fazer crescer.',
      'Sua semana e Seu mês: um resumo no Início quando a semana ou o mês viram, para compartilhar.',
      'No treino, o volume até agora no topo; no Progresso, o total que você já levantou.',
      'Menu ⋯ do exercício → Ver a execução no YouTube. E apagar uma pesagem agora tem Desfazer.'
    ]
  },
  {
    version: '3.22.0',
    date: '2026-11',
    items: [
      'Cada série feita mostra ↑, = ou ↓ comparando com a mesma série da última vez, no treino e no histórico.',
      'Toque no número da série para anotar ("senti o ombro") ou marcar até a falha.',
      'Em dezembro chega a Retrospectiva do seu ano: treinos, toneladas, recordes e o seu jeito de treinar, para compartilhar. Já dá para ver em Progresso.'
    ]
  },
  {
    version: '3.21.0',
    date: '2026-11',
    items: [
      'Em dezembro o app entra no clima: neve, pisca-pisca, um gatinho de gorro e um presente escondido no Início para achar todo dia.',
      'Calendário do advento de 1º a 24 de dezembro: uma porta por dia, com dicas, desafios, piadas e números do seu ano.',
      'Perfil → Aparência → Temas de época: Halloween e Natal no automático, ou desligue quando quiser.'
    ]
  },
  {
    version: '3.20.0',
    date: '2026-11',
    items: [
      'Descanso de cada exercício à vista no treino (⏱ 1:30): toque para mudar e guardar no plano.',
      'Faixa de 8 a 12? O treino agora abre no 8; o 12 é a meta.',
      'Carga sugerida mais gradual: no máximo uma subida por semana em cada exercício, e de 1 kg em cargas leves.'
    ]
  },
  {
    version: '3.19.0',
    date: '2026-10',
    items: [
      'Plano → Rotação → "Ordem da volta": ponha dias de descanso na rotação e repita um treino (A → B → descanso → C → B).',
      'No descanso da rotação, o Início avisa quando é o próximo treino, e dá para treinar mesmo assim.',
      'Acrescentou um exercício no treino? No fim, "Novo neste treino" leva ele para o plano com um toque.'
    ]
  },
  {
    version: '3.18.0',
    date: '2026-10',
    items: [
      'Halloween até 31 de outubro: aranha, morcegos, teias e um gatinho de chapéu de bruxa na barra de abas (toque nele!).',
      'Tem uma abóbora escondida no Início: ache e ganhe uma surpresa, uma vez por dia.',
      'Perfil → Aparência → Temas de época: deixe no automático, ligue o ano todo ou desligue; as cores de abóbora e o treino têm botão próprio.'
    ]
  },
  {
    version: '3.17.1',
    date: '2026-10',
    items: [
      'Cargas com anilhas de 1,25 kg: a sugestão e as séries agora ficam em 41,25 kg, e não mais em 41,3.',
      'Carga muito leve parada há alguns treinos não recebe mais a sugestão de 0 kg.'
    ]
  },
  {
    version: '3.17.0',
    date: '2026-10',
    items: [
      'Perfil → Treino: escolha o descanso depois do aquecimento (igual, sem ou um tempo próprio).',
      'Exercício por lado: "Entre os lados" no Plano vira o botão "Trocar de lado" no treino.',
      'Progresso → Séries por grupo: veja os grupos sem treino e toque para abrir os exercícios na Biblioteca.',
      'Perfil → Dados e backup: exporte o histórico em planilha (CSV). E exercícios dos modelos agora contam no grupo muscular certo.'
    ]
  },
  {
    version: '3.16.0',
    date: '2026-10',
    items: [
      'Restaurar backup: agora dá para juntar com os dados do aparelho, sem perder o que foi feito depois do backup.',
      'Registrar peso: escolha a data para anotar a pesagem de um dia anterior.',
      'Modo foco: "Próximo" pula os exercícios já feitos, e depois da prancha o próximo aparece sozinho.',
      'Exercícios só com o peso do corpo não mostram mais os botões de carga.'
    ]
  },
  {
    version: '3.15.0',
    date: '2026-10',
    items: [
      'Treino salvo → "Compartilhar como imagem": um cartão com o treino, os números e os recordes para mandar no WhatsApp ou postar.',
      'Plano → exercício → "Repetições por lado", para afundo e exercícios unilaterais.',
      'Início → "Marcar esta semana como deload": a semana leve não conta para a progressão.',
      'Perfil → Treino: a semana pode começar no domingo. E exercícios criados por você ou pela IA ganham ilustração pelo nome.'
    ]
  },
  {
    version: '3.14.0',
    date: '2026-10',
    items: [
      'Lembretes de treino: não tocam mais no dia em que você já treinou nem no dia marcado como sem treino; na rotação, param quando a meta da semana é cumprida.',
      'Início → "Hoje não dá: remarcar para outro dia": leve o treino de hoje para um dia livre sem mudar o plano; a sequência não quebra e o lembrete vai junto.'
    ]
  },
  {
    version: '3.13.0',
    date: '2026-10',
    items: [
      'Plano → Planos → "Revisar este plano com IA": a IA olha o que você fez de verdade e sugere ajustes com o motivo; você aprova cada mudança.',
      'Trocar exercício: marque o equipamento que você tem aí e veja só o que dá para fazer.',
      'Perfil → Dados e backup: veja onde ficam seus dados e quando foi o último backup.'
    ]
  },
  {
    version: '3.12.0',
    date: '2026-10',
    items: [
      'Plano → Biblioteca: os 153 exercícios com filtro por grupo muscular e por equipamento, ilustração e "+" para adicionar a um dia do plano.',
      'Biblioteca → "Criar exercício": guarde um exercício seu, com o grupo muscular; ele aparece nas buscas e no Progresso.',
      'Voltar do Android: trocar de um painel para outro não faz mais o voltar fechar o app.'
    ]
  },
  {
    version: '3.11.0',
    date: '2026-10',
    items: [
      'Já tem um treino pronto no ChatGPT, no Gemini ou em outra IA? Plano → "Importar treino feito em IA": copie o pedido, cole na conversa da IA e traga a resposta de volta.',
      'Plano: apagar e redigitar as repetições mínima e máxima não faz mais o número pular para o outro.'
    ]
  },
  {
    version: '3.10.0',
    date: '2026-10',
    items: [
      'Biblioteca de exercícios com 76 exercícios novos, de 77 para 153, todos com ilustração: supino declinado e no Smith, remada alta, rosca Scott com halteres, agachamento frontal, afundo reverso, prancha lateral e muitos outros.',
      'Desenvolvimento com Halteres, Desenvolvimento Máquina e Peck Deck ganharam ilustração.'
    ]
  },
  {
    version: '3.9.0',
    date: '2026-10',
    items: [
      'Treino livre: na aba Treino, comece sem seguir o plano e vá adicionando os exercícios.',
      'Histórico: "Salvar no plano" transforma um treino feito em um dia do plano, e "Mudar a data" corrige a data de um treino.',
      'Perfil → Treino: o app pode pedir o peso do dia ao começar o treino.'
    ]
  },
  {
    version: '3.8.0',
    date: '2026-10',
    items: [
      'Compartilhe o seu plano: Plano → Planos → "Compartilhar este plano" salva um arquivo só com as rotinas; quem recebe importa no mesmo lugar.',
      '"Copiar como texto" no histórico e no fim do treino, pronto para o WhatsApp.',
      'Pesagens com a média de cada semana e quanto mudou.'
    ]
  },
  {
    version: '3.7.0',
    date: '2026-10',
    items: [
      'Superset: no plano, "Superset com o próximo exercício"; no treino, o descanso só começa no fim da rodada.',
      'Favoritos: "Favoritar" no menu ⋯; eles aparecem primeiro na troca e nas buscas, seguidos dos que você já fez.',
      'Perfil → Aparência: escolha a cor de destaque.',
      'Gráficos com período de 1 ano, e a evolução do exercício mostra também mais reps e volume.'
    ]
  },
  {
    version: '3.6.0',
    date: '2026-10',
    items: [
      'Treino: "Adicionar exercício" no fim da lista, e "Tirar do treino de hoje" no menu ⋯.',
      'Treino: "Histórico do exercício" no menu ⋯, com as últimas sessões e a evolução.',
      'Esqueceu de anotar? Progresso → Histórico → "Registrar treino passado".'
    ]
  },
  {
    version: '3.5.0',
    date: '2026-10',
    items: [
      '"Montar meu plano": cinco perguntas e o app escolhe o modelo certo para você.',
      'Medidas do corpo (cintura, braço, % de gordura…) com gráfico, em Progresso → Metas.',
      'Progressão linear por plano, e exercícios com o peso do corpo sobem as repetições.',
      'Trocar exercício sugere o que faz sentido no treino do dia, sem repetir exercício.',
      'Descanso padrão numa roda de minutos e segundos, e tamanho da ilustração do exercício.'
    ]
  },
  {
    version: '3.4.0',
    date: '2026-10',
    items: [
      'Treino: um número por exercício no topo; toque para ir até ele.',
      'Fim do treino: subiu, manteve ou caiu em relação à última vez, e qual é o próximo treino.',
      'Trocar exercício sugere o mesmo grupo muscular, e a busca entende erro de digitação e falta de acento.',
      'Toque no número da série para marcá-la como até a falha (F).',
      'Início: toque num dia sem treino para anotar o motivo (doente, viajando…); o dia não quebra a sequência.'
    ]
  },
  {
    version: '3.3.2',
    date: '2026-10',
    items: [
      'Deslize a série para a esquerda para apagar (com Desfazer) ou para a direita para copiar. No plano, o mesmo vale para os exercícios.',
      'Botão de ajustes no treino: descanso, som, vibração e carga sem sair da sessão.',
      'Perfil → Sobre → Créditos e licenças.',
      'Rotação: o treino aparece com o nome certo, sem o dia da semana.'
    ]
  },
  {
    version: '3.3.1',
    date: '2026-10',
    items: [
      'Rotação: com os lembretes ligados, o aviso diário diz qual é o próximo treino.',
      'Modelos de plano: "Usar em rotação A/B/C" já cria o plano em rotação.',
      'Perfil → Treino: escolha a carga ao abrir o treino (sugerida, a da última vez ou a do plano).'
    ]
  },
  {
    version: '3.3.0',
    date: '2026-10',
    items: [
      'Progressão automática de carga: o treino abre com a carga sugerida e o porquê ("+2,5 kg: 12 reps nas 3 séries"). No plano, faixa de reps e quanto subir por exercício. Dá para desligar em Perfil → Treino.',
      'Rotação A/B/C: em Plano, troque a semana fixa pela rotação. O próximo treino é o seguinte ao último feito, em qualquer dia.',
      'Anilhas na barra: no menu ⋯ dos exercícios com barra, quanto pôr de cada lado.',
      'Histórico: "Repetir hoje" refaz um treino passado com os mesmos números.',
      'Treino: "Última vez, há 3 dias" no lugar da data.'
    ]
  },
  {
    version: '3.2.1',
    date: '2026-10',
    items: [
      'Tema claro e escuro (fundo preto), ou seguindo o celular: Perfil → Aparência.',
      'Depois de concluir o treino do dia, a aba Treino mostra "Feito hoje" no lugar de "Começar".',
      'O app procura versão nova sempre que é aberto, sem interromper um treino.'
    ]
  },
  {
    version: '3.2.0',
    date: '2026-10',
    items: [
      'Início: cartão do plano com "Editar plano" e "Novo plano" (modelo pronto, do zero ou com IA).',
      'Perfil: registre o peso direto no campo "Peso atual".',
      'Treino: "Trocar ou cancelar treino" para fazer o treino de outro dia ou desistir sem salvar.',
      'Versão web para iPhone, com instruções para adicionar à Tela de Início.'
    ]
  },
  {
    version: '3.1.0',
    date: '2026-10',
    items: [
      'Modelos de plano prontos: Corpo inteiro, Em casa (peso do corpo), ABC, Superior / Inferior, Push / Pull / Legs e Força 5×5. Em Plano → Planos → "Novo plano a partir de um modelo".',
      'Cada modelo mostra o nível, os dias por semana e os treinos antes de escolher; depois dá para editar tudo.'
    ]
  },
  {
    version: '3.0.0',
    date: '2026-10',
    items: [
      'App refeito do zero, mais rápido e com a mesma cara em qualquer celular. Seus treinos, planos, peso e conquistas vieram junto.',
      'Treino: colunas Carga · Reps, botões de ajuste de carga, menu ⋯ com troca por qualquer exercício, ilustrações dos exercícios e tela ligada durante o treino.',
      'Descanso avisa pelo alarme do Android, com o app aberto ou a tela bloqueada.',
      'Início com a semana, o treino de hoje, peso com gráfico e água.',
      'Plano em cartões por dia, com descanso explícito; montar treino com IA.',
      'Progresso com mapa de calor, volume semanal, evolução por exercício, metas e conquistas.',
      'Backup automático em Downloads/TreinoPersonalizado e botão voltar do Android.'
    ]
  }
];

/** "3.0.0-dev" e "3.0.1" contam como a mesma série de novidades da "3.0". */
export const notesKey = (version: string) => version.replace(/^v/, '').split(/[.-]/).slice(0, 2).join('.');

/** "3.39.1" → [3, 39, 1]; o sufixo ("-dev") conta como a própria versão. */
const versionParts = (v: string) => v.replace(/^v/, '').split('-')[0]!.split('.').map(n => Number(n) || 0);
export function compareVersions(a: string, b: string): number {
  const x = versionParts(a), y = versionParts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

/**
 * Y16: as novidades que a pessoa ainda não viu, da mais nova para a mais antiga. Quem pulou
 * versões (da 3.38.0 direto para a 3.39.1) vê as de todas; sem versão anterior, só a atual.
 */
export function notesToShow(lastSeen: string | undefined, current: string): ReleaseNote[] | null {
  if (!lastSeen) {
    const note = RELEASE_NOTES.find(n => notesKey(n.version) === notesKey(current));
    return note ? [note] : null;
  }
  const list = RELEASE_NOTES.filter(n => compareVersions(n.version, lastSeen) > 0 && compareVersions(n.version, current) <= 0);
  return list.length ? list : null;
}

/**
 * As principais novidades, no máximo `max`: primeiro o item de cima de cada versão (a mais nova
 * antes), depois o segundo de cada uma, e assim por diante. Volta agrupado por versão.
 */
export function topNotes(notes: readonly ReleaseNote[], max = 5): { notes: ReleaseNote[]; hidden: number } {
  const picked = notes.map(() => 0);
  let total = 0;
  for (let round = 0; total < max; round++) {
    let any = false;
    notes.forEach((n, i) => {
      if (total < max && n.items[round] !== undefined) { picked[i]!++; total++; any = true; }
    });
    if (!any) break;
  }
  const all = notes.reduce((t, n) => t + n.items.length, 0);
  return { notes: notes.map((n, i) => ({ ...n, items: n.items.slice(0, picked[i]) })).filter(n => n.items.length), hidden: all - total };
}
