// O roteiro de aparelho (docs/testes-em-aparelho.md) que o app consegue conferir sozinho: cada item
// fica feito quando as marcas dele aparecem no diário. Assim ninguém precisa anotar o que testou.
export interface ChecklistItem { label: string; needs: readonly string[] }

export const CHECKLIST: readonly ChecklistItem[] = [
  { label: 'Concluir um treino', needs: ['workout.done'] },
  { label: 'Concluir um treino sem internet', needs: ['workout.offline'] },
  { label: 'Tocar em −15s, +15s e Pular no aviso com a tela bloqueada', needs: ['rest.minus.locked', 'rest.plus.locked', 'rest.skip.locked'] },
  { label: 'Deixar um descanso acabar com a tela bloqueada', needs: ['rest.end.locked'] },
  { label: 'Deixar um descanso acabar com música tocando', needs: ['rest.end.music'] },
  { label: 'Deixar um descanso acabar sem a permissão de alarme exato', needs: ['rest.end.inexact'] },
  { label: 'Fechar o app no meio do descanso e abrir de novo', needs: ['rest.adopt'] },
  { label: 'Abrir o seletor de backup e cancelar', needs: ['file.cancel'] },
  { label: 'Salvar um backup por cima de um antigo', needs: ['file.over'] },
  { label: 'Restaurar um backup', needs: ['restore'] },
  { label: 'Salvar um backup com "Não manter atividades" ligado', needs: ['file.dontkeep'] },
  { label: 'Cópia automática sem senha (dentro do app)', needs: ['copy.app'] },
  { label: 'Cópia automática com senha (em Downloads)', needs: ['copy.downloads'] },
  { label: 'Tirar e devolver a permissão de notificação', needs: ['permission.back'] },
  { label: 'Receber um lembrete de treino', needs: ['reminder.seen'] },
  { label: 'Reiniciar o aparelho com lembretes marcados', needs: ['reminder.reboot'] },
  { label: 'Ver os batimentos do relógio num treino', needs: ['watch.heart'] },
  { label: 'Tocar em "Não são deste treino" e depois em "Voltar a buscar"', needs: ['watch.off', 'watch.again'] },
  { label: 'Abrir as cinco abas com a fonte do Android ampliada', needs: ['font.inicio', 'font.plano', 'font.treino', 'font.progresso', 'font.perfil'] },
  { label: 'Fazer um treino com a fonte do Android ampliada', needs: ['font.session'] },
  { label: 'Usar o app com o TalkBack ligado', needs: ['screen-reader'] },
  { label: 'Passar para o banco novo (Perfil, Sobre)', needs: ['base.room'] },
  { label: 'Concluir um treino no banco novo', needs: ['base.room.workout'] },
  { label: 'Abrir a tela Sobre nova e voltar (Perfil, Sobre)', needs: ['screen.sobre'] },
  { label: 'Trocar o tema na tela Sobre nova', needs: ['screen.theme'] },
  { label: 'Abrir o Histórico novo e voltar (Progresso, Histórico)', needs: ['screen.historico'] },
  { label: 'Abrir as Estatísticas novas e voltar (Progresso, Estatísticas)', needs: ['screen.estatisticas'] },
  { label: 'Instalar uma versão por cima da anterior', needs: ['update'] }
];

/** Chave e hora (ms) da última vez. */
export type Marks = Readonly<Record<string, number>>;
export interface ChecklistState { label: string; done: boolean; at: number | null; seen: number; of: number }

export function checklist(marks: Marks): ChecklistState[] {
  return CHECKLIST.map(({ label, needs }) => {
    const times = needs.map(k => marks[k]).filter((t): t is number => typeof t === 'number');
    const done = times.length === needs.length;
    return { label, done, at: done ? Math.max(...times) : null, seen: times.length, of: needs.length };
  });
}
