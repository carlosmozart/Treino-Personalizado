import type { Plan } from '../../domain/model';
import { sharedTexts, type ShareOptions } from '../../domain/plan-share';

const BOX = 'size-5 shrink-0 accent-[var(--color-primary)]';

/** KT04: o que vai junto no arquivo ou no PDF. Os dois começam desmarcados; os textos aparecem antes de ir. */
export function ShareOptionsFields({ plan, value, onChange }: { plan: Plan; value: ShareOptions; onChange: (v: ShareOptions) => void }) {
  const texts = sharedTexts(plan);
  return (
    <>
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" checked={value.loads} onChange={e => onChange({ ...value, loads: e.target.checked })} className={BOX} />
        <span className="text-sm font-semibold">Incluir as cargas (para quem treina com você ou para o seu personal)</span>
      </label>
      {texts.length > 0 && (
        <div>
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" checked={value.notes} onChange={e => onChange({ ...value, notes: e.target.checked })} className={BOX} />
            <span className="text-sm font-semibold">Incluir as observações e dicas do plano</span>
          </label>
          <details className="text-sm">
            <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-primary">Ler os textos antes ({texts.length})</summary>
            <ul className="max-h-48 space-y-1 overflow-y-auto rounded-xl bg-surface-2 p-3 text-muted">
              {texts.map((t, i) => <li key={i} className="whitespace-pre-line">{t}</li>)}
            </ul>
          </details>
        </div>
      )}
    </>
  );
}
