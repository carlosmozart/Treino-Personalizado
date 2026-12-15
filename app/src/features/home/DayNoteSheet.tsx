import { useEffect, useState } from 'react';
import { setDayNote } from '../../domain/actions';
import { toDateKey, type DateKey } from '../../domain/dates';
import type { DayNoteReason } from '../../domain/model';
import type { DayKey } from '../../domain/ai-plan';
import { extraChoices, extraTitle, extrasOn, MAX_DATE_EXTRAS, setDateExtras } from '../../domain/date-extras';
import { useAppStore } from '../../store';
import { Sheet } from '../../ui/Sheet';

export const REASONS: { id: DayNoteReason; label: string }[] = [
  { id: 'doente', label: 'Doente' },
  { id: 'feriado', label: 'Feriado' },
  { id: 'viajando', label: 'Viajando' },
  { id: 'lesao', label: 'Lesão' },
  { id: 'trabalho', label: 'Trabalho' },
  { id: 'outro', label: 'Outro motivo' }
];

/** Y49: os treinos a mais desta data: marque cada um (até 3), como a escolha dos dias da semana. */
function DateExtrasPicker({ date }: { date: DateKey }) {
  const run = useAppStore(s => s.run);
  const data = useAppStore(s => s.data);
  const plan = data?.activePlanId ? data.plans[data.activePlanId] : undefined;
  if (!data || !plan) return null;
  const chosen = extrasOn(data, plan.id, date);
  const choices = extraChoices(plan);
  if (!choices.length) return null;
  const toggle = (k: DayKey) => {
    const next = chosen.includes(k) ? chosen.filter(x => x !== k) : [...chosen, k];
    run((d, now) => setDateExtras(d, date, plan.id, next, now));
  };
  return (
    <div role="group" aria-label="Mais treinos neste dia" className="mb-4 border-b border-line pb-4">
      <p className="font-semibold">Mais treinos neste dia</p>
      <p className="text-sm text-muted">Só nesta data, além do treino do dia (ex.: pernas de manhã e corrida à noite). Entram na semana, no Início e no lembrete.</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {choices.map(k => {
          const on = chosen.includes(k);
          return (
            <button key={k} type="button" aria-pressed={on} disabled={!on && chosen.length >= MAX_DATE_EXTRAS} onClick={() => toggle(k)}
              className={`min-h-11 rounded-full px-3 text-sm font-semibold disabled:opacity-40 ${on ? 'bg-primary text-white' : 'bg-surface-2'}`}>
              {extraTitle(plan, k)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export const reasonLabel = (id: DayNoteReason) => REASONS.find(r => r.id === id)?.label ?? '';

/**
 * S8 e Y32: registrar falta, com o motivo. Vale para um dia que passou ou que ainda vem (um feriado
 * da semana que vem): o dia não quebra a sequência e o lembrete de treino não toca.
 */
export function DayNoteSheet({ date, title, onClose }: { date: DateKey | null; title: string; onClose: () => void }) {
  const run = useAppStore(s => s.run);
  const current = useAppStore(s => (date ? s.data?.dayNotes?.[date] : undefined));
  const [text, setText] = useState('');
  useEffect(() => { setText(current?.text ?? ''); }, [date, current?.text]);
  const save = (reason: DayNoteReason) => {
    if (!date) return;
    run((d, now) => setDayNote(d, date, { reason, text }, now));
    onClose();
  };
  return (
    <Sheet title={title} open={date !== null} onClose={onClose}>
      <div className="px-1 pb-3">
        {/* Y49: hoje ou um dia que vem pode ter mais treinos do plano, só naquela data */}
        {date && date >= toDateKey(new Date()) && <DateExtrasPicker date={date} />}
        <p className="text-sm text-muted">{date && date > toDateKey(new Date())
          ? 'Não vai poder treinar neste dia? Registre a falta: o lembrete não toca e o dia não quebra a sequência.'
          : 'Não treinou neste dia? Registre a falta com o motivo: o dia não quebra a sequência.'}</p>
        <label className="mt-3 block text-sm font-semibold text-muted">Observação (opcional)
          <input value={text} maxLength={120} onChange={e => setText(e.target.value)} placeholder="Ex.: gripe, Natal, viagem a trabalho"
            className="mt-1 h-12 w-full rounded-xl border border-line bg-surface-2 px-3 text-base text-ink" />
        </label>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {REASONS.map(r => (
            <button key={r.id} type="button" onClick={() => save(r.id)} aria-pressed={current?.reason === r.id}
              className={`h-12 rounded-xl font-semibold ${current?.reason === r.id ? 'bg-primary text-white' : 'bg-surface-2'}`}>
              {r.label}
            </button>
          ))}
        </div>
        {current && (
          <button type="button" onClick={() => { if (date) run((d, now) => setDayNote(d, date, null, now)); onClose(); }}
            className="mt-3 h-11 w-full rounded-xl font-semibold text-danger">
            Apagar a falta
          </button>
        )}
      </div>
    </Sheet>
  );
}
