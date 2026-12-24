// Y21: os ajustes do Perfil, para a busca achar qualquer um pelo nome ou por outras palavras e
// levar até ele (abre o bloco e destaca a linha). O teste settings-index.test.ts confere que toda
// chave do SettingsSection está aqui.

export interface SettingEntry {
  label: string;
  /** O caminho que a pessoa vê, com "›". */
  where: string;
  /** Bloco que abre e fecha (SettingsGroup) onde o ajuste mora. */
  group?: string;
  /** data-help do cartão (sem bloco). */
  anchor?: string;
  /** Como achar a linha na tela: data-ajuste (das chaves) ou aria-label. Ausente = o label. */
  find?: string;
  keywords?: string;
}

const T = 'Perfil › Treino';
export const SETTINGS_INDEX: readonly SettingEntry[] = [
  // Treino › Descanso
  { label: 'Descanso padrão', where: `${T} › Descanso`, group: 'descanso', keywords: 'tempo cronômetro minutos timer' },
  { label: 'Descanso depois do aquecimento', where: `${T} › Descanso`, group: 'descanso', keywords: 'aquecimento' },
  { label: 'Iniciar o descanso ao marcar a série', where: `${T} › Descanso`, group: 'descanso', keywords: 'automático cronômetro' },
  { label: 'Som no fim do descanso', where: `${T} › Descanso`, group: 'descanso', keywords: 'alarme barulho toque' },
  { label: 'Vibrar no fim do descanso', where: `${T} › Descanso`, group: 'descanso', keywords: 'vibração' },
  { label: 'Contagem na barra de notificações (−15s, +15s e Pular sem abrir o app)', where: `${T} › Descanso`, group: 'descanso', keywords: 'notificação tela bloqueada' },
  // Treino › Carga e progressão
  { label: 'Carga ao abrir o treino', where: `${T} › Carga e progressão`, group: 'carga', keywords: 'progressão automática última vez plano sugestão kg' },
  { label: 'Aquecimento automático nos exercícios compostos (supino, agachamento, terra, remada…)', where: `${T} › Carga e progressão`, group: 'carga', keywords: 'aquecimento rampa' },
  { label: 'Rampa do aquecimento', where: `${T} › Carga e progressão (com o aquecimento automático ligado)`, group: 'carga', keywords: 'aquecimento porcentagem passos séries de aquecimento' },
  { label: 'Botões de ajuste de carga no treino', where: `${T} › Carga e progressão`, group: 'carga', keywords: 'kg mais menos' },
  { label: 'Halteres que você tem', where: `${T} › Carga e progressão`, group: 'carga', find: 'Halteres que você tem', keywords: 'halter halteres dumbbell pesos casa academia passo carga' },
  { label: 'Exercício novo começa com', where: `${T} › Carga e progressão`, group: 'carga', find: 'Séries de exercício novo', keywords: 'séries repetições padrão' },
  { label: 'Sugerir deload quando as cargas caem ou o check-in anda ruim', where: `${T} › Carga e progressão`, group: 'carga', keywords: 'semana leve recuperação' },
  { label: 'Sugerir deload a cada', where: `${T} › Carga e progressão`, group: 'carga', keywords: 'semanas deload' },
  // Treino › Durante o treino
  { label: 'Deslizar para apagar (esquerda) ou copiar (direita): séries, exercícios do plano, pesagens e treinos do histórico', where: `${T} › Durante o treino`, group: 'durante', keywords: 'gesto swipe arrastar' },
  { label: 'Comparar cada série com a última vez (↑ = ↓)', where: `${T} › Durante o treino`, group: 'durante', keywords: 'seta comparação' },
  { label: 'Abrir o treino numa prévia, com Começar embaixo', where: `${T} › Durante o treino`, group: 'durante', keywords: 'prévia' },
  { label: 'Prancha e isometrias começam sozinhas (3, 2, 1) depois do descanso', where: `${T} › Durante o treino`, group: 'durante', keywords: 'cronômetro prancha' },
  { label: 'Ir ao próximo exercício quando o descanso da última série acabar', where: `${T} › Durante o treino`, group: 'durante', keywords: 'automático próximo' },
  { label: 'Oferecer os exercícios que ficaram para trás no treino anterior', where: `${T} › Durante o treino`, group: 'durante', keywords: 'pendentes faltou' },
  { label: 'Perguntar se ainda está treinando depois de', where: `${T} › Durante o treino`, group: 'durante', keywords: 'esquecido minutos' },
  { label: 'Anotar o esforço de cada série', where: `${T} › Durante o treino`, group: 'durante', keywords: 'rir rpe esforço' },
  { label: 'Manter a tela ligada no treino', where: `${T} › Durante o treino`, group: 'durante', keywords: 'tela apagar bateria' },
  { label: 'Pedir o peso do dia ao começar o treino', where: `${T} › Durante o treino`, group: 'durante', keywords: 'pesagem balança' },
  { label: 'Check-in do dia ao começar o treino (sono, energia, dor, estresse)', where: `${T} › Durante o treino`, group: 'durante', keywords: 'sono energia dor' },
  // Treino › Recordes e volume
  { label: 'Troféu na série que bate um recorde', where: `${T} › Recordes e volume`, group: 'recordes', keywords: 'recorde troféu' },
  { label: 'Mostrar quanto falta para o recorde na próxima série', where: `${T} › Recordes e volume`, group: 'recordes', keywords: 'recorde dica' },
  { label: 'Contar o aquecimento no volume', where: `${T} › Recordes e volume`, group: 'recordes', keywords: 'volume toneladas' },
  { label: 'Contar o peso do corpo no volume de barra fixa e paralelas', where: `${T} › Recordes e volume`, group: 'recordes', keywords: 'volume peso corporal' },
  // Treino › Ilustrações
  { label: 'Mostrar ilustrações dos exercícios', where: `${T} › Ilustrações`, group: 'ilustracoes', keywords: 'desenho figura imagem' },
  { label: 'Tamanho da ilustração', where: `${T} › Ilustrações`, group: 'ilustracoes', keywords: 'desenho grande pequeno' },
  // Treino › Avisos e semana
  { label: 'Alarme do descanso pelo Android', where: `${T} › Avisos e semana`, group: 'avisos', keywords: 'tela bloqueada permissão alarme exato' },
  { label: 'Lembrete nos dias de treino', where: `${T} › Avisos e semana`, group: 'avisos', keywords: 'notificação lembrar horário' },
  { label: 'A semana começa na', where: `${T} › Avisos e semana`, group: 'avisos', keywords: 'segunda domingo sábado semana' },
  { label: 'Dia com atividade registrada (corrida, futebol…) não quebra a sequência', where: `${T} › Avisos e semana`, group: 'avisos', keywords: 'sequência atividade corrida' },
  // Aparência
  { label: 'Tema', where: 'Perfil › Aparência', anchor: 'aparencia', keywords: 'escuro claro noturno modo' },
  { label: 'Tamanho do texto', where: 'Perfil › Aparência', anchor: 'aparencia', keywords: 'fonte letra grande pequena' },
  { label: 'Cor de destaque', where: 'Perfil › Aparência', anchor: 'aparencia', keywords: 'cor azul roxo rosa laranja dourado' },
  { label: 'Temas de época', where: 'Perfil › Temas de época', anchor: 'temas-de-epoca', keywords: 'natal halloween enfeite calendário do advento portas presentes' },
  { label: 'Cores da época (abóbora no Halloween, vermelho no Natal)', where: 'Perfil › Temas de época', anchor: 'temas-de-epoca', keywords: 'natal halloween cor' },
  { label: 'Também durante o treino (só um enfeite parado)', where: 'Perfil › Temas de época', anchor: 'temas-de-epoca', keywords: 'enfeite treino época' },
  { label: 'Menos movimento (sem animações nem neve)', where: 'Perfil › Aparência', anchor: 'aparencia', keywords: 'animação neve parado' },
  { label: 'Sacudir o celular faz nevar (globo de neve, no Natal)', where: 'Perfil › Temas de época', anchor: 'temas-de-epoca', keywords: 'natal neve sacudir globo' },
  { label: 'Resumo da semana e do mês no Início', where: 'Perfil › Aparência', anchor: 'aparencia', keywords: 'resumo início' },
  { label: 'Gorrinho de Natal na sequência do Início (presente do advento)', where: 'Perfil › Temas de época', anchor: 'temas-de-epoca', keywords: 'natal gorro presente' },
  // Dados e backup
  { label: 'Fazer backup', where: 'Perfil › Dados e backup', anchor: 'backup', keywords: 'salvar cópia exportar celular novo' },
  { label: 'Restaurar backup', where: 'Perfil › Dados e backup', anchor: 'backup', keywords: 'importar recuperar celular novo' },
  { label: 'Proteger o backup com senha', where: 'Perfil › Dados e backup', anchor: 'backup', keywords: 'senha segurança' },
  { label: 'Backup automático', where: 'Perfil › Dados e backup', anchor: 'backup', keywords: 'automático downloads' },
  { label: 'Senha no backup automático', where: 'Perfil › Dados e backup', anchor: 'backup', keywords: 'proteger cópia automática downloads privacidade' },
  { label: 'Cópia na conta Google', where: 'Perfil › Dados e backup', anchor: 'backup', keywords: 'nuvem android automático celular novo privacidade internet' },
  { label: 'Exportar o histórico em planilha (CSV)', where: 'Perfil › Dados e backup', anchor: 'backup', keywords: 'excel planilha csv' },
  { label: 'Importar treinos do Strong ou do Hevy', where: 'Perfil › Dados e backup', anchor: 'backup', keywords: 'importar outro app strong hevy csv histórico trocar' },
  // Sobre
  { label: 'Procurar atualização', where: 'Perfil › Sobre', anchor: 'sobre', keywords: 'versão nova atualizar' },
  { label: 'Novidades', where: 'Perfil › Sobre', anchor: 'sobre', keywords: 'versão o que mudou' },
  { label: 'Créditos e licenças', where: 'Perfil › Sobre', anchor: 'sobre', keywords: 'ilustrações licença' },
  { label: 'Gerar relatório', where: 'Perfil › Sobre', anchor: 'sobre', keywords: 'log diagnóstico exportar conferir erro teste' },
  { label: 'Registro de erros', where: 'Perfil › Sobre', anchor: 'sobre', keywords: 'erro bug problema' },
  { label: 'Relatar um problema', where: 'Perfil › Sobre', anchor: 'sobre', keywords: 'bug erro github' },
  // Seus dados e Saúde
  { label: 'Nome, nascimento, sexo, altura e atividade', where: 'Perfil › Seus dados', anchor: 'seus-dados', keywords: 'perfil idade peso meta' },
  { label: 'Minha meta de água', where: 'Perfil › Saúde', anchor: 'saude', keywords: 'hidratação litros ml beber' },
  { label: 'Fórmula do metabolismo', where: 'Perfil › Saúde', anchor: 'saude', keywords: 'tmb calorias gasto' },
  { label: 'Protocolo: hormônios, peptídeos e medicamentos', where: 'Perfil › Saúde', anchor: 'protocolo-ligar', keywords: 'hormônio peptídeo medicamento dose' }
];

const normalize = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Todas as palavras precisam aparecer no nome, no caminho ou nas outras palavras; até 8 achados. */
export function searchSettings(query: string, index: readonly SettingEntry[] = SETTINGS_INDEX, max = 8): SettingEntry[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return index
    .map(e => ({ e, label: normalize(e.label), all: normalize(`${e.label} ${e.where} ${e.keywords ?? ''}`) }))
    .filter(x => words.every(w => x.all.includes(w)))
    // o que bate no nome vem primeiro
    .sort((a, b) => Number(words.every(w => b.label.includes(w))) - Number(words.every(w => a.label.includes(w))))
    .slice(0, max)
    .map(x => x.e);
}
