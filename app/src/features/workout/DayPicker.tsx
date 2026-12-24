import { useState } from 'react';
import { DAY_KEYS, type DayKey } from '../../domain/ai-plan';
import { DAY_FULL_NAMES, dayKeyOf, type Plan } from '../../domain/model';
import { TemplateSheet } from '../plan/TemplateSheet';
import { FreeWorkoutButton } from './FreeWorkoutButton';
import { useAppStore } from '../../store';
import { askRestAlarmPermission } from './rest-alarm-instance';
import { dayTitle, listPt, plural } from '../../ui/format';
import { toDateKey } from '../../domain/dates';
import { rotationLetter, rotationState, rotationTitle } from '../../domain/rotation';
import { scheduledDay } from '../../domain/reschedule';

/** Escolha do treino: hoje em destaque e os demais dias logo abaixo. */
export function DayPicker() {
  const data = useAppStore(s => s.data);
  const start = useAppStore(s => s.startWorkout);
  const plan = data?.activePlanId ? data.plans[data.activePlanId] : undefined;
  const [templatesOpen, setTemplatesOpen] = useState(false);

  if (!plan) {
    return (
      <section className="mt-6 rounded-2xl border border-line bg-surface p-4">
        <h2 className="text-lg font-bold">Você ainda não tem um plano</h2>
        <p className="mt-1 text-muted">Comece por um modelo pronto e ajuste depois na aba Plano.</p>
        <button type="button" onClick={() => setTemplatesOpen(true)}
          className="mt-4 h-12 w-full rounded-xl bg-primary text-base font-bold text-white">
          Escolher um modelo
        </button>
        <TemplateSheet open={templatesOpen} onClose={() => setTemplatesOpen(false)} />
        <div className="mt-3"><FreeWorkoutButton /></div>
      </section>
    );
  }

  const now = new Date();
  // M19: o treino remarcado para hoje fica em destaque; remarcado para outro dia, nenhum fica
  const today = scheduledDay(plan, toDateKey(now), data?.moves);
  // treino concluído (ou presença marcada) hoje: o cartão de hoje não oferece começar de novo
  const doneToday = !!data?.checkins[toDateKey(now)];
  const startDay = (key: DayKey) => { askRestAlarmPermission(); start(plan.id, key); };
  // rotação (R1): o próximo primeiro, depois a volta na ordem
  const rot = data ? rotationState(plan, data.workouts) : null;
  if (rot) {
    const i = rot.order.indexOf(rot.next);
    const order = [...rot.order.slice(i), ...rot.order.slice(0, i)];
    return (
      <div className="mt-6 space-y-3">
        <p className="text-sm text-muted">{plan.name} · rotação, {rot.done} de {rot.order.length} da volta{doneToday ? ' · treino de hoje feito' : ''}</p>
        {order.map(key => (
          <DayCard key={key} plan={plan} dayKey={key} today={key === rot.next} done={false} onStart={() => startDay(key)}
            tag={`Treino ${rotationLetter(plan, key)}${key === rot.next ? ' · Próximo' : ''}`} />
        ))}
        <FreeWorkoutButton />
      </div>
    );
  }
  const first = today ?? dayKeyOf(now);
  const order = [first, ...DAY_KEYS.filter(k => k !== first)];
  // dias de descanso numa linha só (hoje, mesmo de descanso, continua com o cartão)
  const isRest = (k: DayKey) => plan.days[k].exercises.length === 0;
  const cards = order.filter(k => k === first || !isRest(k));
  const restDays = DAY_KEYS.filter(k => k !== first && isRest(k));
  return (
    <div className="mt-6 space-y-3">
      <p className="text-sm text-muted">{plan.name}</p>
      {cards.map(key => <DayCard key={key} plan={plan} dayKey={key} today={key === today} restToday={key === first && isRest(key)}
        done={key === today && doneToday} onStart={() => startDay(key)} />)}
      {restDays.length > 0 && (
        <p data-testid="dias-de-descanso" className="rounded-2xl border border-line px-4 py-3 text-sm text-muted">
          <span className="font-semibold text-ink">Descanso:</span> {listPt(restDays.map(k => DAY_FULL_NAMES[k].toLowerCase()))}
        </p>
      )}
      <FreeWorkoutButton />
    </div>
  );
}

function DayCard({ plan, dayKey, today, restToday = false, done, onStart, tag }: { plan: Plan; dayKey: DayKey; today: boolean; restToday?: boolean; done: boolean; onStart: () => void; tag?: string }) {
  const day = plan.days[dayKey];
  const named = dayTitle(day, dayKey);
  const optional = named.optional;
  // rotação: sem o dia da semana no nome ("Segunda: A: Peito" vira "A: Peito"; sem nome, "Treino B")
  const title = tag ? rotationTitle(plan, dayKey) : named.title;
  const rest = day.exercises.length === 0;
  const tags = tag ?? [today || restToday ? 'Hoje' : '', optional ? 'Opcional' : ''].filter(Boolean).join(' · ');
  return (
    <article className={`rounded-2xl border bg-surface p-4 ${done ? 'border-success/60' : today ? 'border-primary' : 'border-line'}`}>
      <div className="flex flex-wrap items-center justify-end gap-3">
        <div className="min-w-0 flex-1 basis-40">
          {tags && <p className="text-xs font-semibold text-muted">{tags}</p>}
          <h2 className="text-lg font-bold leading-snug">{title}</h2>
          <p className="text-sm text-muted">{rest ? 'Descanso' : `${plural(day.exercises.length, 'exercício', 'exercícios')}${day.focus ? ` · ${day.focus}` : ''}`}</p>
        </div>
        {done ? (
          <p className="shrink-0 font-semibold text-success">Feito hoje</p>
        ) : !rest && (
          <button type="button" onClick={onStart} aria-label={`Começar ${title}`}
            className={`h-11 shrink-0 rounded-xl px-4 font-bold ${today ? 'bg-primary text-white' : 'bg-surface-2 text-ink'}`}>
            Começar
          </button>
        )}
      </div>
    </article>
  );
}
