import { useMemo, useState, type ReactNode } from 'react';
import { addTypedWorkout, describeTyped, parseTypedWorkout, typedWorkout } from '../../domain/typed-workout';
import { useSearchPool } from '../../hooks/use-search-pool';
import { DAY_KEYS, type DayKey } from '../../domain/ai-plan';
import { addDays, toDateKey } from '../../domain/dates';
import { startPastSession } from '../../domain/session';
import { useAppStore } from '../../store';
import { useUiStore } from '../../store/ui-store';
import { NumberField } from '../../ui/NumberField';
import { Sheet } from '../../ui/Sheet';
import { dayTitle } from '../../ui/format';

/** M15: registrar um treino de um dia passado (esqueceu de anotar no dia). */
export function PastWorkoutButton({ date, label = '+ Registrar treino passado' }: { date?: string; label?: string } = {}) {
  const [open, setOpen] = useState(false);
  const running = useAppStore(s => !!s.session);
  return (
    <>
      <button type="button" disabled={running} onClick={() => setOpen(true)}
        className="h-11 w-full rounded-xl bg-surface-2 font-semibold disabled:opacity-50">
        {running ? 'Termine o treino em andamento para registrar outro' : label}
      </button>
      {open && <PastWorkoutSheet onClose={() => setOpen(false)} {...(date ? { initialDate: date } : {})} />}
    </>
  );
}

function PastWorkoutSheet({ onClose, initialDate }: { onClose: () => void; initialDate?: string }) {
  const data = useAppStore(s => s.data);
  const setTab = useUiStore(s => s.setTab);
  const today = toDateKey(new Date());
  const plan = data?.activePlanId ? data.plans[data.activePlanId] : undefined;
  const days = plan ? DAY_KEYS.filter(k => plan.days[k].exercises.length > 0) : [];
  // Y27: aberto pelo dia do calendário, já vem com a data dele
  const [date, setDate] = useState(initialDate && initialDate <= today ? initialDate : addDays(today, -1));
  const [dayKey, setDayKey] = useState<DayKey | undefined>(days[0]);
  const [time, setTime] = useState('18:00');
  const [minutes, setMinutes] = useState(60);
  // Y2: pelo plano (abre o treino para marcar) ou digitando (um exercício por linha)
  const [mode, setMode] = useState<'plano' | 'texto'>(plan && days.length ? 'plano' : 'texto');

  const start = () => {
    if (!data || !plan || !dayKey || date > today) return;
    const session = startPastSession(data, plan.id, dayKey, date, time, minutes, crypto.randomUUID());
    if (!session) return;
    useAppStore.getState().openSession(session);
    onClose();
    setTab('treino');
  };

  const when = (
    <>
      <label className="block text-sm font-semibold text-muted">Data
        <input type="date" value={date} max={today} onChange={e => setDate(e.target.value)}
          className="mt-1 h-12 w-full rounded-xl border border-line bg-surface-2 px-3 text-base text-ink" />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-semibold text-muted">Início
          <input type="time" value={time} onChange={e => setTime(e.target.value)}
            className="mt-1 h-12 w-full rounded-xl border border-line bg-surface-2 px-3 text-base text-ink" />
        </label>
        <label className="block text-sm font-semibold text-muted">Duração (min)
          <NumberField label="Duração em minutos" value={minutes} onChange={n => setMinutes(Math.min(300, Math.max(1, n)))} className="mt-1" />
        </label>
      </div>
    </>
  );

  return (
    <Sheet title="Registrar treino passado" open onClose={onClose}>
      <div className="space-y-3 px-1 pb-3">
        <div role="tablist" aria-label="Como registrar" className="grid grid-cols-2 gap-1 rounded-xl bg-surface-2 p-1">
          {(['plano', 'texto'] as const).map(m => (
            <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
              className={`h-10 rounded-lg text-sm font-semibold ${mode === m ? 'bg-surface text-ink shadow-sm' : 'text-muted'}`}>
              {m === 'plano' ? 'Pelo plano' : 'Digitando'}
            </button>
          ))}
        </div>
        {mode === 'texto' ? (
          <TypedWorkoutForm date={date} time={time} minutes={minutes} today={today} onSaved={onClose}>{when}</TypedWorkoutForm>
        ) : !plan || !days.length ? (
          <p className="text-sm text-muted">Crie um plano primeiro, ou use Digitando: escreva os exercícios que fez, um por linha.</p>
        ) : (
          <>
            <p className="text-sm text-muted">Escolha o dia e o treino; depois marque as séries que fez, como num treino normal. Ele entra no histórico com essa data, sem virar recorde retroativo.</p>
            {when}
            <label className="block text-sm font-semibold text-muted">Treino
              <select value={dayKey} onChange={e => setDayKey(e.target.value as DayKey)}
                className="mt-1 h-12 w-full rounded-xl border border-line bg-surface-2 px-3 text-base text-ink">
                {days.map(k => <option key={k} value={k}>{dayTitle(plan.days[k], k).title}</option>)}
              </select>
            </label>
            <button type="button" onClick={start} disabled={date > today}
              className="h-12 w-full rounded-xl bg-primary text-base font-bold text-white disabled:opacity-50">
              Abrir o treino para marcar as séries
            </button>
          </>
        )}
      </div>
    </Sheet>
  );
}

const EXAMPLE = 'Supino reto 3x10 60\nAgachamento 4x8 80kg\nBarra fixa 3x8\nPrancha 3x45s\nEsteira 20min 3km';

/** Y2: um exercício por linha, com a prévia do que o app entendeu antes de salvar. */
function TypedWorkoutForm({ date, time, minutes, today, onSaved, children }: {
  date: string; time: string; minutes: number; today: string; onSaved: () => void; children: ReactNode;
}) {
  const pool = useSearchPool();
  const run = useAppStore(s => s.run);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const lines = useMemo(() => parseTypedWorkout(text, pool), [text, pool]);
  const understood = lines.filter(l => l.entry);
  const problems = lines.length - understood.length;
  const save = () => {
    if (problems || !understood.length || date > today) return;
    const workout = typedWorkout(lines, { date, time, minutes, title, id: `dig-${date}-${crypto.randomUUID().slice(0, 8)}` });
    if (!workout) return;
    run((d, now) => addTypedWorkout(d, workout, now));
    onSaved();
  };
  return (
    <>
      <p className="text-sm text-muted">Escreva o que fez, um exercício por linha: séries x repetições e a carga. Ele entra no histórico com essa data, sem virar recorde retroativo.</p>
      {children}
      <label className="block text-sm font-semibold text-muted">Nome do treino (opcional)
        <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Ex.: Peito e tríceps" maxLength={40}
          className="mt-1 h-12 w-full rounded-xl border border-line bg-surface-2 px-3 text-base text-ink" />
      </label>
      <label className="block text-sm font-semibold text-muted">Exercícios, um por linha
        <textarea value={text} onChange={e => setText(e.target.value)} rows={6} placeholder={EXAMPLE} spellCheck={false}
          className="mt-1 w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-base text-ink" />
      </label>
      <p className="text-xs text-faint">Também vale: 10/8/6 60/70/80, 3 séries de 12, pc (peso do corpo), aquec, por lado.</p>
      {lines.length > 0 && (
        <section role="region" aria-label="O que o app entendeu" className="rounded-xl border border-line p-3">
          <h3 className="text-sm font-bold">O que o app entendeu</h3>
          <ul className="mt-1 space-y-1.5">
            {lines.map((l, i) => (
              <li key={i} className="text-sm">
                {l.entry ? (
                  <>
                    <span className="text-success" aria-hidden>✓ </span>
                    <span className="font-semibold">{l.entry.name}</span>
                    {!l.matched && <span className="text-faint"> (exercício novo)</span>}
                    <span className="text-muted"> · {describeTyped(l.entry)}</span>
                  </>
                ) : (
                  <>
                    <span className="text-danger" aria-hidden>✗ </span>
                    <span className="font-semibold">{l.text}</span>
                    <span className="block pl-4 text-danger">{l.problem}</span>
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      <button type="button" onClick={save} disabled={!!problems || !understood.length || date > today}
        className="h-12 w-full rounded-xl bg-primary text-base font-bold text-white disabled:opacity-50">
        {problems ? `Corrija ${problems === 1 ? 'a linha marcada' : `as ${problems} linhas marcadas`}` : understood.length ? `Salvar treino (${understood.length} ${understood.length === 1 ? 'exercício' : 'exercícios'})` : 'Salvar treino'}
      </button>
    </>
  );
}
