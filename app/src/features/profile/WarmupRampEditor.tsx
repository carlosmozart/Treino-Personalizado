import { useState } from 'react';
import { DEFAULT_RAMP, MAX_RAMP_STEPS, cleanRamp, rampText, type WarmupRampStep } from '../../domain/warmup';
import { NumberField } from '../../ui/NumberField';
import { Sheet } from '../../ui/Sheet';

/**
 * Y7: os passos da rampa de aquecimento automático (V8), em % da carga de trabalho e repetições.
 * A barra vazia × 10 continua no começo, na barra livre.
 */
export function WarmupRampEditor({ value, onChange }: { value: WarmupRampStep[] | undefined; onChange: (v: WarmupRampStep[] | undefined) => void }) {
  const current = cleanRamp(value) ?? [...DEFAULT_RAMP];
  const custom = !!cleanRamp(value);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<WarmupRampStep[]>(current);
  const start = () => { setDraft(current); setOpen(true); };
  const set = (i: number, patch: Partial<WarmupRampStep>) => setDraft(d => d.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const cleaned = cleanRamp(draft);
  const save = () => {
    const same = cleaned && cleaned.length === DEFAULT_RAMP.length && cleaned.every((s, i) => s.pct === DEFAULT_RAMP[i]!.pct && s.reps === DEFAULT_RAMP[i]!.reps);
    onChange(cleaned && !same ? cleaned : undefined);
    setOpen(false);
  };
  return (
    <>
      <button type="button" onClick={start} aria-label={`Rampa do aquecimento: ${rampText(current)}. Mudar`}
        className="flex min-h-12 w-full items-center justify-between gap-3 text-left">
        <span className="font-semibold">Rampa do aquecimento</span>
        <span className="text-sm text-muted">{rampText(current)}{custom ? '' : ' (padrão)'}</span>
      </button>
      <Sheet title="Rampa do aquecimento" open={open} onClose={() => setOpen(false)}>
        <div className="px-1 pb-3">
          <p className="text-sm text-muted">Cada passo é uma porcentagem da carga de trabalho do dia, com as repetições. Na barra livre, a barra vazia × 10 vem antes. Passos que dariam a mesma carga ou chegariam na de trabalho ficam de fora.</p>
          <ol className="mt-3 space-y-2">
            {draft.map((s, i) => (
              <li key={i} className="flex items-end gap-2">
                <label className="flex-1 text-xs font-semibold text-muted">Carga (%)
                  <NumberField label={`Porcentagem do passo ${i + 1}`} value={s.pct} onChange={n => set(i, { pct: n })} className="mt-1" />
                </label>
                <label className="flex-1 text-xs font-semibold text-muted">Repetições
                  <NumberField label={`Repetições do passo ${i + 1}`} value={s.reps} onChange={n => set(i, { reps: n })} className="mt-1" />
                </label>
                <button type="button" onClick={() => setDraft(d => d.filter((_, j) => j !== i))} disabled={draft.length <= 1}
                  aria-label={`Tirar o passo ${i + 1}`} className="h-12 rounded-xl px-3 text-sm font-semibold text-danger disabled:opacity-40">
                  Tirar
                </button>
              </li>
            ))}
          </ol>
          {draft.length < MAX_RAMP_STEPS && (
            <button type="button" onClick={() => setDraft(d => [...d, { pct: Math.min(95, (d[d.length - 1]?.pct ?? 40) + 10), reps: Math.max(1, (d[d.length - 1]?.reps ?? 4) - 1) }])}
              className="mt-2 h-11 w-full rounded-xl bg-surface-2 text-sm font-semibold">
              + Passo
            </button>
          )}
          {!cleaned && <p role="alert" className="mt-2 text-sm text-danger">Use de 10% a 95% e de 1 a 20 repetições.</p>}
          {cleaned && <p className="mt-2 text-sm text-muted">Fica: {rampText(cleaned)}</p>}
          <button type="button" onClick={save} disabled={!cleaned} className="mt-3 h-12 w-full rounded-xl bg-primary font-bold text-white disabled:opacity-50">Salvar</button>
          <button type="button" onClick={() => setDraft([...DEFAULT_RAMP])} className="mt-2 h-11 w-full rounded-xl text-sm font-semibold text-muted">
            Voltar ao padrão ({rampText(DEFAULT_RAMP)})
          </button>
        </div>
      </Sheet>
    </>
  );
}
