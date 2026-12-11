import { useState } from 'react';
import type { Plan } from '../../domain/model';
import { shareImage } from '../../platform/share-image';
import { useAppStore } from '../../store';
import { Icon } from '../../ui/Icon';
import { SheetAction } from '../../ui/Sheet';
import { ACCENTS } from '../../ui/theme';
import { APP_NAME } from '../progress/ShareImageButton';

const fileName = (name: string) =>
  `plano-${name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'treino'}.pdf`;

/** V18: o plano em PDF, com a figura de cada exercício, para imprimir ou mandar. */
export function PlanPdfAction({ plan, onMessage }: { plan: Plan; onMessage: (m: string) => void }) {
  const accentId = useAppStore(s => s.data?.settings.accent ?? 'azul');
  const [busy, setBusy] = useState(false);
  const make = async () => {
    setBusy(true);
    onMessage('');
    try {
      // carregado só quando usado: o desenho das páginas não pesa na abertura do app
      const { planPdfBlob } = await import('./plan-pdf');
      const accent = ACCENTS.find(a => a.id === accentId)?.hex ?? ACCENTS[0]!.hex;
      const today = new Date().toLocaleDateString('pt-BR');
      const blob = await planPdfBlob(plan, accent, APP_NAME, today);
      const r = await shareImage(blob, fileName(plan.name), plan.name);
      if (r === 'saved') onMessage('PDF do plano salvo nos downloads.');
    } catch {
      onMessage('Não foi possível gerar o PDF.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <SheetAction onClick={() => { if (!busy) void make(); }}>
      <Icon name="mais" /> {busy ? 'Gerando o PDF…' : 'Plano em PDF, com as figuras (para imprimir)'}
    </SheetAction>
  );
}
