// KT07: frequência da semana fixa (C3), ciclo 5/3/1 (C1) e a política da rotação.
import { describe, expect, it } from 'vitest';
import { deleteWorkout, finishWorkout, restoreWorkout } from './actions';
import { DAY_KEYS, type DayKey } from './ai-plan';
import { appDataProblem } from './backup-validate';
import { todayCard } from './home';
import { trainingDaysPerWeek, type AppData, type Plan, type Workout, type WorkoutEntry } from './model';
import { buildSetup, recommendPlan, type SetupAnswers } from './onboarding';
import { remindersFor } from './reminders';
import { daysPerWeekOf, streakOf } from './rewards';
import { addSlot, enableRotation, moveSlot, removeSlot, REST_SLOT, restartRotation, rotationState, setNextSlot } from './rotation';
import { joinDay, reopenSession, repeatSession, sessionToWorkout, startFreeSession, startSession, swapExercise, type ActiveSession } from './session';
import { planExercise, sampleData, samplePlan } from './testing';
import { wendlerPosition, wendlerSets, wendlerToday } from './wendler';

const ALL: SetupAnswers[] = (['massa', 'forca', 'emagrecer', 'saude'] as const).flatMap(goal => (['academia', 'casa'] as const).flatMap(place =>
  [2, 3, 4, 5, 6].flatMap(days => (['iniciante', 'intermediario', 'avancado'] as const).map(level => ({ goal, place, days, level, schedule: 'fixo' as const })))));

describe('C3: o plano montado tem os dias pedidos', () => {
  it('as 120 combinações fixas dão a frequência da resposta, sem dia opcional nem vazio', () => {
    expect(ALL).toHaveLength(120);
    for (const a of ALL) {
      const plan = buildSetup(a, '2026-12-22', 'p');
      expect([JSON.stringify(a), trainingDaysPerWeek(plan)]).toEqual([JSON.stringify(a), a.days]);
      expect(DAY_KEYS.filter(k => plan.days[k].optional)).toEqual([]);
      expect(plan.rotation).toBeUndefined();
      // o nome não promete outra frequência
      expect(plan.name).not.toMatch(new RegExp(`[^${a.days}]×$`));
      // nunca o mesmo treino em dois dias seguidos
      const sig = (k: DayKey) => plan.days[k].exercises.map(e => e.name).join('|');
      DAY_KEYS.forEach((k, i) => { const next = DAY_KEYS[i + 1]; if (next && sig(k)) expect(sig(k)).not.toBe(sig(next)); });
    }
  });
  it('em rotação, a meta é a resposta, seja qual for o número de treinos da volta', () => {
    for (const a of ALL) {
      const plan = buildSetup({ ...a, schedule: 'flexivel' }, '2026-12-22', 'p');
      expect(plan.rotation!.perWeek).toBe(a.days);
      expect(daysPerWeekOf(sampleData({ plans: { p: plan }, activePlanId: 'p' }))).toBe(a.days);
    }
  });
  it('com muitos dias para quem começa ou treina em casa, oferece menos, sem trocar sozinho', () => {
    const a = ALL.find(x => x.level === 'iniciante' && x.days === 5)!;
    expect(recommendPlan(a)).toMatchObject({ days: 5, fewer: 3 });
    expect(recommendPlan({ ...a, days: 3 }).fewer).toBeUndefined();
    expect(recommendPlan({ ...a, place: 'academia', level: 'avancado' }).fewer).toBeUndefined();
  });
});

const NAME = 'Supino';
const tm = { wendler: true as const, tm: 100, tmSince: '2026-12-01' };
const plan: Plan = samplePlan(day => (day === 'SEG' || day === 'QUI' ? [planExercise('a', NAME, tm)] : day === 'TER' ? [planExercise('a', NAME, { sets: 3 })] : []));
const did = (date: string, extra: Partial<Workout> = {}, entry: Partial<WorkoutEntry> = {}): Workout => ({
  id: `w-${date}`, date, source: 'app', planId: 'p1', dayKey: 'SEG',
  entries: [{ key: 'supino', name: NAME, mode: 'reps', slot: 'a', sets: [65, 75, 85].map(weight => ({ reps: 5, weight, kind: 'work' as const })), ...entry }], ...extra
});
const at = (workouts: Workout[], day: DayKey = 'SEG', p = plan) => wendlerPosition(workouts, p, day, p.days[day].exercises[0]!, '2026-12-31');

describe('C1: o ciclo 5/3/1 anda só com o treino dele', () => {
  it('cada treino completo desta posição anda um; depois do quarto, outro ciclo', () => {
    const dates = ['01', '08', '15', '22'].map(d => did(`2026-12-${d}`));
    expect([0, 1, 2, 3, 4].map(n => at(dates.slice(0, n)))).toEqual([{ week: 1, cycle: 0 }, { week: 2, cycle: 0 }, { week: 3, cycle: 0 }, { week: 4, cycle: 0 }, { week: 1, cycle: 1 }]);
    expect(at([did('2026-11-30')])).toEqual({ week: 1, cycle: 0 }); // antes da TM
  });
  it.each<[string, Workout]>([
    ['deload de fora', did('2026-12-08', { deload: true })],
    ['dia leve', did('2026-12-08', { light: 'carga' })],
    ['outro plano', did('2026-12-08', { planId: 'p2' })],
    ['treino livre', did('2026-12-08', { planId: '' }, { slot: undefined } as never)],
    ['outro dia do plano com o mesmo exercício', did('2026-12-08', { dayKey: 'QUI' })],
    ['o mesmo exercício com séries comuns', did('2026-12-08', { dayKey: 'TER' })],
    ['trocado por outro no treino', did('2026-12-08', {}, { key: 'flexao', name: 'Flexão' })],
    ['acrescentado no treino', did('2026-12-08', {}, { added: true, slot: undefined } as never)],
    ['só aquecimento', did('2026-12-08', {}, { sets: [{ reps: 5, weight: 40, kind: 'warmup' }] })],
    ['parou antes da última série', did('2026-12-08', {}, { sets: [65, 75].map(weight => ({ reps: 5, weight, kind: 'work' as const })) })]
  ])('%s não anda', (_, w) => expect(at([did('2026-12-01'), w])).toEqual({ week: 2, cycle: 0 }));
  it('a etapa de deload do método vale, mesmo na semana marcada como deload', () => {
    const three = ['01', '02', '03'].map(d => did(`2026-12-${d}`));
    expect(at([...three, did('2026-12-08', { deload: true })])).toEqual({ week: 1, cycle: 1 });
  });
  it('dia juntado conta na posição de origem; exercício que mudou de dia guarda o ciclo; apagar volta', () => {
    expect(at([did('2026-12-02', { dayKey: 'SEX' }, { slotDay: 'QUI' })], 'QUI').week).toBe(2);
    const moved = samplePlan(day => (day === 'QUA' ? [planExercise('novo', NAME, tm)] : []));
    expect(at([did('2026-12-01', {}, { slot: 'novo' })], 'QUA', moved).week).toBe(2);
    const all = [did('2026-12-01'), did('2026-12-08')];
    expect(at(deleteWorkout(sampleData({ workouts: all }), 'w-2026-12-08', new Date()).data.workouts).week).toBe(2);
  });
  it('as quatro ondas caem em pesos que existem', () => {
    expect([1, 2, 3, 4].map(w => wendlerSets(100, w).map(s => `${s.weight}×${s.reps}${s.amrap ? '+' : ''}`))).toEqual([
      ['65×5', '75×5', '85×5+'], ['70×3', '80×3', '90×3+'], ['75×5', '85×3', '95×1+'], ['40×5', '50×5', '60×5']]);
    expect(wendlerSets(97.5, 1).map(s => s.weight)).toEqual([62.5, 72.5, 82.5]);
    const pins = [10, 25, 40, 55, 70, 85];
    for (const w of [1, 2, 3, 4]) for (const s of wendlerSets(100, w, 2.5, pins)) expect(pins).toContain(s.weight);
  });
  it('prévia no Plano e treino abrem iguais, com o passo e a pilha da pessoa', () => {
    const p = samplePlan(day => (day === 'SEG' ? [planExercise('a', NAME, { ...tm, stack: [10, 25, 40, 55, 70, 85, 100] })] : []));
    const data = sampleData({ plans: { p1: p }, workouts: [did('2026-12-07')] });
    data.settings = { ...data.settings, exerciseSteps: { supino: 5 } };
    const now = new Date(2026, 11, 14, 18);
    const s = startSession(data, 'p1', 'SEG', now, 's')!;
    const today = wendlerToday(data, p, 'SEG', p.days.SEG.exercises[0]!, '2026-12-14');
    expect(s.exercises[0]!.sets).toEqual(today.sets);
    expect(today).toMatchObject({ week: 2, cycle: 0 });
    expect(s.exercises[0]!.progression!.reason).toBe('5/3/1 · treino 2 de 4 do ciclo (70% × 3, 80% × 3, 90% × 3+) · TM 100 kg');
    // e o treino feito assim anda o ciclo
    const saved = sessionToWorkout({ ...s, exercises: s.exercises.map(e => ({ ...e, sets: e.sets.map(x => ({ ...x, done: true })) })) }, now)!;
    expect(at([...data.workouts, saved], 'SEG', p).week).toBe(3);
  });
  it('na semana de deload, diz que não conta; na quarta etapa, conta', () => {
    const data = sampleData({ plans: { p1: plan } });
    data.settings = { ...data.settings, deloadWeek: '2026-12-14' };
    const reason = (workouts: Workout[]) => startSession({ ...data, workouts }, 'p1', 'SEG', new Date(2026, 11, 14, 18), 's')!.exercises[0]!.progression!.reason;
    expect(reason([])).toMatch(/semana de deload: não conta para o ciclo$/);
    expect(reason(['01', '02', '03'].map(d => did(`2026-12-${d}`)))).not.toMatch(/não conta/);
  });
  it('trocar o exercício não usa a TM do outro; repetir um treino antigo não anda o ciclo', () => {
    const data = sampleData({ plans: { p1: plan } });
    const s = swapExercise(startSession(data, 'p1', 'SEG', new Date(2026, 11, 14), 's')!, data, 0, 'Crucifixo Máquina');
    expect(s.exercises[0]!.sets.every(x => x.weight === 0)).toBe(true);
    const r = repeatSession(data, did('2026-12-01'), new Date(2026, 11, 14, 18), 'r')!;
    const saved = sessionToWorkout({ ...r, exercises: r.exercises.map(e => ({ ...e, sets: e.sets.map(x => ({ ...x, done: true })) })) }, new Date(2026, 11, 14, 19))!;
    expect(at([did('2026-12-01'), saved]).week).toBe(2);
  });
});

const abc = (): Plan => enableRotation(samplePlan(k => (['SEG', 'QUA', 'SEX'].includes(k) ? [planExercise(`e-${k}`, `Ex ${k}`), planExercise(`f-${k}`, `Fx ${k}`)] : [])));
const base = (extra: Partial<AppData> = {}) => sampleData({ plans: { p1: abc() }, ...extra });
const mark = (s: ActiveSession, n = 99): ActiveSession => ({ ...s, exercises: s.exercises.map((e, i) => ({ ...e, sets: e.sets.map(x => ({ ...x, done: i < n })) })) });
/** Faz o treino pelo caminho do app. */
function train(data: AppData, day: DayKey, date: Date, n = 99, id = `t-${date.getTime()}`): AppData {
  const r = finishWorkout(data, mark(startSession(data, 'p1', day, date, id)!, n), new Date(date.getTime() + 3600_000));
  if (r.kind !== 'saved') throw new Error('não salvou');
  return r.data;
}
const day = (d: number, h = 18) => new Date(2026, 11, d, h);
const next = (d: AppData) => rotationState(d.plans.p1!, d.workouts)!.next;
const state = (d: AppData, now: Date) => ({ next: next(d), days: Object.keys(d.checkins).length, streak: streakOf(d, now), xp: d.gamification.totalXP });

describe('rotação: próximo dia, presença, sequência, XP e lembrete em cada caso', () => {
  const one = train(base(), 'SEG', day(14));
  it('treino parcial conta na volta e na presença, com menos XP', () => {
    const half = train(base(), 'SEG', day(14), 1);
    expect(next(half)).toBe('QUA');
    expect(state(half, day(14))).toMatchObject({ days: 1, streak: 1 });
    expect(state(half, day(14)).xp).toBeLessThan(state(one, day(14)).xp);
  });
  it('dois no mesmo dia: a volta anda dois, a presença é uma', () => {
    const two = train(one, 'QUA', day(14, 21));
    expect(state(two, day(14))).toMatchObject({ next: 'SEX', days: 1, streak: 1 });
  });
  it('treino livre, ou repetido de um livre, marca presença e não mexe na volta', () => {
    const free = { ...startFreeSession(day(15), 'livre'), exercises: mark(startSession(one, 'p1', 'SEX', day(15), 'x')!).exercises };
    const r = finishWorkout(one, free, day(15, 19));
    if (r.kind !== 'saved') throw new Error();
    expect(state(r.data, day(15))).toMatchObject({ next: 'QUA', days: 2, streak: 2 });
    // 16/12 é quarta, um dia com treino no plano: mesmo assim não conta
    const again = finishWorkout(r.data, mark(repeatSession(r.data, r.workout, day(16), 'rep')!), day(16, 19));
    if (again.kind !== 'saved') throw new Error();
    expect(next(again.data)).toBe('QUA');
  });
  it('repetir um treino do plano conta como aquele treino', () => {
    const r = finishWorkout(one, mark(repeatSession(one, one.workouts[0]!, day(15), 'rep')!), day(15, 19));
    expect(r.kind === 'saved' && next(r.data)).toBe('QUA');
  });
  it('outro dia juntado não ocupa outro lugar da volta', () => {
    const s = joinDay(startSession(one, 'p1', 'QUA', day(15), 'j')!, one, 'SEX');
    const r = finishWorkout(one, mark(s), day(15, 19));
    expect(r.kind === 'saved' && next(r.data)).toBe('SEX');
  });
  it('pausa longa: o próximo espera, a sequência zera e o lembrete diz qual é', () => {
    expect(state(one, new Date(2027, 0, 20))).toMatchObject({ next: 'QUA', streak: 0 });
    const p = one.plans.p1!;
    const r = remindersFor({ ...p, trainingTime: '18:00' }, { workouts: one.workouts, now: new Date(2027, 0, 20, 8) });
    expect(r[0]).toMatchObject({ date: '2027-01-20', body: 'Próximo treino: Treino QUA' });
  });
  it('apagar volta um lugar e a presença fica; desfazer devolve', () => {
    const gone = deleteWorkout(one, one.workouts[0]!.id, day(14, 20)).data;
    expect(state(gone, day(14))).toMatchObject({ next: 'SEG', days: 1 });
    expect(next(restoreWorkout(gone, one.workouts[0]!, day(14, 21)).data)).toBe('QUA');
  });
  it('reabrir e concluir de novo é o mesmo treino: a volta, a presença e o ciclo 5/3/1 não andam duas vezes', () => {
    const r = finishWorkout(one, reopenSession(one, one.workouts[0]!, day(14, 20))!, day(14, 21));
    if (r.kind !== 'saved') throw new Error();
    expect(r.data.workouts).toHaveLength(1);
    expect(state(r.data, day(14))).toEqual(state(one, day(14)));
    const lift = sampleData({ plans: { p1: plan } });
    const first = train(lift, 'SEG', day(14));
    const again = finishWorkout(first, reopenSession(first, first.workouts[0]!, day(14, 20))!, day(14, 21));
    expect(again.kind === 'saved' && at(again.data.workouts)).toEqual({ week: 2, cycle: 0 });
  });
  it('fazer um fora de ordem segue a partir dele, e dá para corrigir', () => {
    const jumped = train(one, 'SEX', day(15));
    expect(next(jumped)).toBe('SEG');
    const fixed = { ...jumped, plans: { p1: setNextSlot(jumped.plans.p1!, 1, day(15, 20)) } };
    expect(next(fixed)).toBe('QUA');
    expect(state(fixed, day(15))).toEqual({ ...state(jumped, day(15)), next: 'QUA' });
    expect(todayCard(fixed, day(16), null)).toMatchObject({ dayKey: 'QUA' });
    // e segue dali
    expect(next(train(fixed, 'QUA', day(16)))).toBe('SEX');
    expect(next({ ...fixed, plans: { p1: restartRotation(fixed.plans.p1!, day(16)) } })).toBe('SEG');
    expect(appDataProblem(fixed)).toBeNull();
  });
  it('a correção acompanha a ordem da volta quando ela muda', () => {
    const p = setNextSlot(addSlot(abc(), REST_SLOT), 1, day(15));
    const order = (x: Plan) => rotationState(x, [])!.next;
    expect(order(p)).toBe('QUA');
    expect(order(moveSlot(p, 1, 1))).toBe('QUA');
    expect(order(moveSlot(p, 1, -1))).toBe('QUA');
    expect(order(moveSlot(p, 0, 1))).toBe('QUA');
    const rep = setNextSlot(addSlot(addSlot(abc(), 'SEG'), 'QUA'), 4, day(15));
    expect(rotationState(removeSlot(rep, 0), [])!.nextIndex).toBe(3);
    // descanso não pode ser o próximo
    expect(setNextSlot(p, 3, day(15))).toBe(p);
  });
});
