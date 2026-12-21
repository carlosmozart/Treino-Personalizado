import type { ReactNode } from 'react';
import { HELP_TOPICS } from '../../data/help-topics';
import { useUiStore } from '../../store/ui-store';

/** Link "Como funciona" de um bloco: abre a Ajuda já no tópico, em vez de um parágrafo longo na tela. */
export function HelpTopicLink({ topic, children = 'Como funciona' }: { topic: string; children?: ReactNode }) {
  const t = HELP_TOPICS.find(x => x.id === topic);
  if (!t) return null;
  return (
    <button type="button" onClick={() => useUiStore.setState({ help: t.area, helpTopic: t.id })}
      className="h-11 text-sm font-semibold text-info underline-offset-2 hover:underline">
      {children}
    </button>
  );
}

/** O "?" ao lado do título de cada tela: abre a Ajuda já na área desta aba. */
export function HelpButton() {
  return (
    <button type="button" data-help="ajuda" aria-label="Ajuda: onde fica cada função"
      onClick={() => useUiStore.setState({ help: useUiStore.getState().tab })}
      className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-base font-black text-muted">
      ?
    </button>
  );
}

/** Título da tela com o botão de Ajuda ao lado. */
export function ScreenTitle({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-2 pt-6">
      <h1 className="min-w-0 truncate text-3xl font-black tracking-tight">{children}</h1>
      <HelpButton />
    </div>
  );
}
