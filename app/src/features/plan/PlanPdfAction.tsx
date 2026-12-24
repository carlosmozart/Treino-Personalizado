import { useState } from 'react';
import type { Plan } from '../../domain/model';
import { shareImage } from '../../platform/share-image';
import { useAppStore } from '../../store';
import { Icon } from '../../ui/Icon';
import { planForSharing } from '../../domain/plan-share';
import { Sheet, SheetAction } from '../../ui/Sheet';
import { ShareOptionsFields } from './ShareOptionsFields';
import { ACCENTS } from '../../ui/theme';
import { APP_NAME } from '../progress/ShareImageButton';

const fileName = (name: string) =>
  `plano-${name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'treino'}.pdf`;

/** V18: o plano em PDF, com a figura de cada exercício, para imprimir ou mandar. */
export function PlanPdfAction({ plan, onMessage }: { plan: Plan; onMessage: (m: string) => void }) {
  const accentId = useAppStore(s => s.data?.settings.accent ?? 'azul');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState({ loads: false, notes: false });
  const make = async () => {
    setBusy(true);
    onMessage('');
    try {
      // carregado só quando usado: o desenho das páginas não pesa na abertura do app
      const { planPdfBlob } = await import('./plan-pdf');
      const accent = ACCENTS.find(a => a.id === accentId)?.hex ?? ACCENTS[0]!.hex;
      const today = new Date().toLocaleDateString('pt-BR');
      const blob = await planPdfBlob(planForSharing(plan, options), accent, APP_NAME, today);
      const r = await shareImage(blob, fileName(plan.name), plan.name);
      if (r === 'saved') onMessage('PDF do plano salvo nos downloads.');
    } catch {
      onMessage('Não foi possível gerar o PDF.');
    } finally {
      setBusy(false);
      setOpen(false);
    }
  };
  return (
    <>
      <SheetAction onClick={() => { onMessage(''); setOptions({ loads: false, notes: false }); setOpen(true); }}>
        <Icon name="mais" /> Plano em PDF, com as figuras (para imprimir)
      </SheetAction>
      <Sheet title="Plano em PDF" open={open} onClose={() => setOpen(false)}>
        <div className="space-y-3 px-1 pb-3">
          <p className="text-sm text-muted">Se o PDF é para você, marque o que quer ver no papel. Se vai para outra pessoa, ela preenche as cargas dela.</p>
          <ShareOptionsFields plan={plan} value={options} onChange={setOptions} />
          <button type="button" disabled={busy} onClick={() => void make()} className="h-12 w-full rounded-xl bg-primary text-base font-bold text-white disabled:opacity-60">
            {busy ? 'Gerando o PDF…' : 'Gerar o PDF'}
          </button>
        </div>
      </Sheet>
    </>
  );
}
