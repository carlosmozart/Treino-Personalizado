// KT15.5: os casos sorteados de tools-compare.ts (textos da IA, revisão, busca, treino digitado, relógio, sono e
// protocolo). Os nomes do protocolo são inventados: o que se compara é a conta, não a substância.
import { DAY_KEYS } from './ai-plan';
import type { AiGoal } from './ai-prompt';
import { planBlock } from './ai-review';
import { addDays } from './dates';
import type { ExchangeAsk } from './exchange-compare';
import type { Activity, AppData, DoseRoute, DoseUnit, HealthEntry, InjectionSite, Plan, PlanExercise, Protocol, ProtocolItem, Workout, WorkoutEntry } from './model';
import type { dice } from './testing-contract';
import { normalizeExerciseName } from './text';
import { askReview, askTyped, type ProtocolAction } from './tools-compare';

type Many = (name: string, count: number, make: () => ExchangeAsk, zones?: (string | undefined)[]) => void;
const NOW = Date.parse('2026-10-15T13:00:00.000Z'), TODAY = '2026-10-15';
const MINUTE = 60_000, HOUR = 60 * MINUTE;
const ZONES = [undefined, undefined, 'Europe/Lisbon', 'Asia/Kolkata'];
const NAMES = ['Supino Reto (Barra)', 'Supino Reto (Halteres)', 'Prancha', 'Esteira', 'Remada Unilateral (Halteres)', 'Barra Fixa Assistida (Gravitron)', 'Elevação Lateral (Halteres)', 'Tríceps na Polia', 'Agachamento Livre', 'Extensão de Punho', 'Leg Press | 45', 'Stiff', 'Panturrilha em Pé'];
const GOALS: AiGoal[] = ['hipertrofia', 'emagrecimento', 'recomposicao', 'forca', 'condicionamento'];

export function toolsCases({ int, chance, pick }: ReturnType<typeof dice>, many: Many, rich: () => AppData): void {
  const some = <T>(list: readonly T[], p = 0.5) => list.filter(() => chance(p));
  const list = <T>(min: number, max: number, make: (i: number) => T) => Array.from({ length: int(min, max) }, (_, i) => make(i));

  // ---------- plano e treinos ----------
  const exercise = (id: string): PlanExercise => {
    const name = pick(NAMES), mode = name === 'Esteira' ? 'cardio' : name === 'Prancha' ? 'time' : 'reps', min = int(5, 10);
    return {
      id, name, mode, sets: int(1, 5), reps: min + 2, weight: pick([0, 20, 42.5, 33.333]), minutes: pick([0, 20, 12.5]), km: pick([0, 3.2]), optional: false, alternatives: chance(0.3) ? [{ name: 'Flex|ão', mode: 'reps' }] : [],
      ...(mode === 'time' && chance(0.7) ? { seconds: 45 } : {}), ...(mode === 'reps' && chance(0.5) ? { repMin: min, repMax: min + 2 } : {}), ...(chance(0.3) ? { restSeconds: 90, tip: 'dica' } : {})
    };
  };
  const plan = (id = 'p1'): Plan => ({
    id, name: 'Plano', description: '', trainingTime: '', createdAt: '2026-08-01', updatedAt: '2026-10-01',
    days: Object.fromEntries(DAY_KEYS.map(k => [k, chance(0.5) ? { name: pick(['Peito', '', 'A|B']), focus: pick(['', 'força']), optional: false, exercises: list(0, chance(0.1) ? 10 : 4, i => exercise(`${id}-${k}-${i}`)) } : { name: '', focus: '', optional: false, exercises: [] }])) as Plan['days']
  });
  const entry = (): WorkoutEntry => {
    const name = pick(NAMES), mode = name === 'Esteira' ? 'cardio' : name === 'Prancha' ? 'time' : 'reps', same = chance(0.5);
    const base = { key: normalizeExerciseName(name), name, mode, ...(chance(0.2) ? { perSide: true as const } : {}), ...(chance(0.1) ? { aggregated: true as const } : {}) } as const;
    if (mode === 'cardio') return { ...base, sets: [], ...(chance(0.9) ? { cardio: { minutes: pick([20, 7.5]), ...(chance(0.5) ? { km: pick([1, 3.25]) } : {}), ...(chance(0.3) ? { level: int(0, 4) } : {}) } } : {}) };
    return { ...base, sets: list(0, 4, () => ({ reps: same ? 10 : int(5, 12), weight: pick([0, 20, 42.5, 33.333]), kind: pick(['work', 'work', 'work', 'warmup'] as const), ...(chance(0.1) ? { failure: true as const } : {}), ...(chance(0.1) ? { technique: pick(['drop', 'restpause'] as const) } : {}) })) };
  };
  const workout = (id: string, date: string, over: Partial<Workout> = {}): Workout => ({ id, date, source: 'app', startedAt: `${date}T21:30:00.000Z`, entries: list(0, 4, entry), ...(chance(0.2) ? { form: { sono: 4, dor: 2 } } : {}), ...over });
  const recent = (days: number, count: number) => Array.from({ length: count }, () => addDays(TODAY, -int(0, days))).sort().map((date, i) => workout(`t${i}`, date));

  const profile = (): AppData['profile'] => ({
    name: 'Ana', birthdate: pick(['', '1990-10-15', '1990-10-16', '2012-02-01', '1990-02-30', '2027-01-01']), sex: pick(['', 'masculino', 'feminino']), activityLevel: pick(['sedentario', 'moderado', 'intenso']), tmbFormula: pick(['mifflin', 'harris', 'katch']),
    heightCm: pick([null, 165, 172.5]), weightKg: pick([null, 70, 62.4]), targetWeightKg: null, bodyFatPercent: pick([null, 24.5]), weighIns: chance(0.5) ? [{ date: '2026-10-01', weight: pick([62, 95.5]) }] : [],
    ...(chance(0.5) ? { weightGoal: { startWeight: 66, targetWeight: pick([60, 61.5, 62.5, 80]), startedAt: '2026-08-01' } } : {})
  });
  const asked = (p: Plan) => JSON.stringify({ profile: profile(), plans: { [p.id]: p }, activePlanId: pick([p.id, p.id, null]), workouts: recent(35, int(0, 14)), settings: { ...rich().settings, volumeWarmup: chance(0.3), volumeBodyweight: chance(0.3), weekStart: pick(['seg', 'dom']) } });
  const NOTES = ['', '  ', 'dor no joelho\ne no ombro '];
  many('pedido-ia', 60, () => ({ do: 'pedido ia', data: asked(plan()), options: { goal: pick(GOALS), days: int(0, 8), minutes: pick([0, 5, 45, 60]), notes: pick(NOTES), includeHealth: chance(0.7), includeCurrent: chance(0.7) }, now: NOW }), ZONES);
  many('pedido-converter', 4, () => ({ do: 'pedido converter', text: pick(['', ' \n', ' Treino A\nSupino 3x10 ']) }));
  many('pedido-revisao', 30, () => { const p = plan(); return { do: 'pedido revisao', data: asked(p), plan: p.id, goal: pick(GOALS), notes: pick(NOTES), now: NOW }; }, ZONES);

  // ---------- revisão ----------
  many('revisao', 120, () => {
    const p = plan(), out: string[] = [];
    for (const line of planBlock(p)) {
      const f = line.split('|').map(x => x.trim());
      if (f[0] !== 'EX') { out.push(line); if (f[0] === 'DIA' && chance(0.1)) out.push(line); if (f[0] === 'DIA' && chance(0.3)) out.push(`EX | ${pick(NAMES).replace('|', '/')} | forca | 3 | 10 | | | entrou agora`); continue; }
      if (chance(0.15)) continue;
      if (chance(0.15)) f[1] = pick(NAMES).replace('|', '/');
      if (chance(0.15)) f[2] = pick(['forca', 'tempo', 'cardio']);
      if (chance(0.2)) f[3] = String(int(1, 6));
      if (chance(0.2)) f[4] = pick(['10', '8-12', '45', '12.5']);
      if (chance(0.2)) f[5] = pick(['', '50', '42,5', '0']);
      out.push([...f, pick(['', 'carga parada'])].join(' | '));
    }
    if (chance(0.3)) out.splice(-1, 0, `DIA | ${pick(DAY_KEYS)} | Novo | braços`, ...list(1, chance(0.2) ? 12 : 2, i => `EX | Exercício ${i} | forca | 3 | 10 | 20 | | porque sim`));
    return askReview(p, chance(0.03) ? 'não sei' : out.join('\n'), int(0, 3));
  });

  // ---------- busca e treino digitado ----------
  const pool = () => ({ names: [...NAMES, 'Rosca Direta (Barra W)', 'Mesa Flexora', 'Supino Máquina', 'Desenvolvimento com Halteres', 'Elevação Pélvica', 'Flexão de Braço', 'Peck Deck'], done: some(NAMES, 0.3).map(normalizeExerciseName), favorites: some(NAMES, 0.2).map(normalizeExerciseName), aliases: { [normalizeExerciseName('Stiff')]: ['rdl', 'levantamento romeno'], [normalizeExerciseName('Peck Deck')]: ['voador', 'crucifixo máquina'] } as Record<string, string[]> });
  const typo = (t: string) => { const i = int(0, t.length - 1); return pick([t, t.slice(0, i) + t.slice(i + 1), `${t.slice(0, i)}x${t.slice(i)}`, t.slice(0, i + 1), t.toUpperCase()]); };
  const QUERIES = ['supino', 'supino halteres', 'remada um braço', 'remada unilateral', 'extensões', 'pranchas', 'db', 'supino bb', 'rdl', 'voador', 'romeno', 'elevacao', 'levantamento terra', 'triceps', 'leg press 45', 'sl', 'a', '', '!!!', 'com uma mão', 'flexões', 'rosca w'];
  many('buscar', 60, () => ({ do: 'buscar', queries: list(6, 12, () => typo(pick(QUERIES)) || 'x'), pool: pool() }));

  const REPS = ['3x10', '3 x 10', '4×8', '3x12-10-8', '3x12/10/8', '3x8-12', '3 séries de 10', '3 series 12 repetições', '1 serie de 8 reps', '10/8/6', '12 / 10', '3x45s', '3x1min', '2x30 seg', '3x10x60', '3x10x42,5kg', '30min', '45 minutos', '1h', '1h30min', '60s', '90 segundos', '', '0x10', '30x10', '3x0', '3x500', '99999999999x10', '3,5'];
  const LOADS = ['', '60', '60kg', '60 kg', '@60', 'com 60', 'com 42,5 kg', '60/70/80', '60-70 kg', '60, 70', '700', '20 quilos', '33.333', 'pc', 'peso do corpo', 'sem carga', '5km', '3,2 km', '400km', '1.234.5', 'kg'];
  const EXTRA = ['', '', '', 'aquecimento', 'aq.', 'por lado', 'cada lado', '- leve', 'reps', '|', '@'];
  const TYPED = [...NAMES, 'supino reto barra', 'supno reto', 'Remada 45', 'exercício inventado', 'ágil novo', 'esteira', 'corrida leve', '', '- Stiff', 'stiff de', 'Barra 21s', 'rosca 21'];
  const line = () => pick([`${pick(TYPED)} ${pick(REPS)} ${pick(LOADS)} ${pick(EXTRA)}`, `${pick(REPS)} ${pick(TYPED)} ${pick(LOADS)}`, `${pick(TYPED)}: ${pick(LOADS)} ${pick(REPS)}`, `${pick(EXTRA)} ${pick(TYPED)} - ${pick(REPS)}${pick(LOADS)}`]);
  many('digitado', 220, () => askTyped(list(1, 6, () => (chance(0.05) ? pick(['', '# nota', '   ']) : line())).join(pick(['\n', '\r\n'])), pool(), { date: pick(['2026-10-05', '2026-10-25', '2026-03-29']), time: pick(['18:30', '01:30', '00:00']), minutes: pick([0, 45, 62.5, 900]), title: pick(['', ' Treino A ']) }), ZONES);

  // ---------- relógio ----------
  const heart = () => ({ avg: 120, max: 160, min: 80, n: 40, ...(chance(0.5) ? { watchMin: 48 } : {}) });
  const type = () => pick([70, 70, 81, 56, 79, 25, 37, 0, 74, 68]);
  many('relogio', 120, () => {
    const at = () => NOW - int(0, chance(0.8) ? 3 * 24 : 40 * 24) * HOUR - int(0, 59) * MINUTE, iso = (t: number) => new Date(t).toISOString();
    const workouts = list(0, 5, i => { const t = at(), date = iso(t).slice(0, 10); return workout(`t${i}`, date, { startedAt: iso(t), source: pick(['app', 'app', 'app', 'import'] as const), dayName: pick(['', ' Peito ', 'Costas']), ...(chance(0.7) ? { endedAt: iso(t + int(-5, 100) * MINUTE) } : {}), ...(chance(0.4) ? { durationMin: pick([0, 45, 62.5]) } : {}), ...(chance(0.3) ? { heart: heart() } : {}), ...(chance(0.15) ? { heartOff: true as const } : {}) }); });
    if (chance(0.2)) for (const w of workouts.slice(0, 1)) delete w.startedAt;
    const starts = workouts.map(w => (w.startedAt ? Date.parse(w.startedAt) : at()));
    const sessions = list(0, 7, () => { const near = starts.length > 0 && chance(0.7), t = (near ? pick(starts) : at()) + (chance(0.7) ? int(-40, 40) : int(-240, 240)) * MINUTE; return { start: t, end: t + pick([0, 3, 5, 30, 61, 90, 400, 700]) * MINUTE + int(0, 59) * 1000, type: near && chance(0.6) ? pick([70, 81]) : type(), origin: pick(['relogio', 'relogio', 'relogio', 'relogio', 'com.treinopersonalizado.app', 'com.treinopersonalizado.app.novo']), ...(chance(0.3) ? { title: pick([' ', 'Aula de bike', 'x'.repeat(100)]) } : {}) }; });
    if (sessions[0] && chance(0.2)) sessions.push({ ...sessions[0] });
    const id = () => { const s = sessions.length ? pick(sessions) : null; return s ? `relogio-${s.start}-${s.type}` : 'x'; };
    const activity = (): Activity => ({ id: chance(0.4) ? id() : `a${int(1, 99)}`, date: addDays(TODAY, -int(0, 3)), kind: pick(['corrida', 'caminhada', 'outra', 'natacao']), minutes: 30 } as Activity);
    return {
      do: 'relogio', workouts: JSON.stringify(workouts), sessions, samples: starts.flatMap(t => list(0, 6, (): [number, number] => [t + int(-5, 60) * MINUTE, pick([20, 25, 88, 99.5, 120, 143.4, 250, 300])])).sort((a, b) => a[0] - b[0]),
      written: Object.fromEntries(some(['t0', 't1', 't2', 'velho'], 0.4).map(k => [k, pick(['', 'x|y'])])), activities: list(0, 3, activity), hidden: chance(0.3) ? [id()] : [], now: NOW
    };
  }, ZONES);

  // dois treinos no mesmo dia: a sessão de quem já tem os batimentos do relógio não vai para o outro
  many('relogio-dois-no-dia', 1, () => {
    const at = (h: number, m = 0) => new Date(Date.UTC(2026, 9, 14, h, m)), one = (id: string, h: number, over = {}) => workout(id, '2026-10-14', { startedAt: at(h).toISOString(), endedAt: at(h, 40).toISOString(), ...over });
    return { do: 'relogio', workouts: JSON.stringify([one('a', 13, { heart: { avg: 120, max: 150, min: 90, n: 30, watchMin: 40 } }), one('b', 14)]), sessions: [{ start: +at(13), end: +at(13, 45), type: 70, origin: 'relogio' }], samples: [], written: {}, activities: [], hidden: [], now: NOW };
  });

  // ---------- sono ----------
  many('sono', 50, () => {
    const days = Array.from({ length: pick([7, 30]) }, (_, i) => addDays(TODAY, -i)).reverse();
    const sessions = days.flatMap(d => list(0, 2, () => {
      const start = Date.parse(`${d}T00:00:00Z`) + int(-2, 14) * HOUR + int(0, 59) * MINUTE, end = start + int(0, 9) * HOUR + int(0, 59) * MINUTE + int(0, 59) * 1000;
      let t = start;
      return { start, end, stages: list(0, 8, (): [number, number, number] => { const from = t; t += int(1, 110) * MINUTE + int(0, 59) * 1000; return [from, t, int(0, 7)]; }) };
    }));
    const workouts = some(days, 0.7).map((d, i) => workout(`t${i}`, d, { ...(chance(0.9) ? { dayName: pick(['Segunda: Peito', 'peito', 'Costas', 'Terça - Costas', 'Quarta']) } : {}), entries: [{ key: 'x', name: 'X', mode: 'reps', sets: list(0, 4, () => ({ reps: int(5, 12), weight: pick([0, 20, 42.5]), kind: 'work' as const })) }] }));
    return { do: 'sono', workouts: JSON.stringify(workouts), sessions, days, today: TODAY };
  }, ZONES);

  // ---------- protocolo ----------
  const day = (back: number, ahead = 0) => addDays(TODAY, int(-back, ahead));
  const unit = (): DoseUnit => pick(['mg', 'mg', 'mcg', 'UI', 'ml', 'comprimido', 'gota']);
  const route = (): DoseRoute => pick(['im', 'sc', 'oral', 'topico', 'outra']);
  const site = (): InjectionSite => pick(['gluteo-e', 'gluteo-d', 'coxa-e', 'deltoide-d', 'abdome-e', 'abdome-d', 'outro']);
  const item = (id: string): ProtocolItem => {
    const u = unit(), byMl = ['mg', 'mcg', 'UI'].includes(u), daily = pick([1, 1, 1, 2, 3, 6]), perMl = chance(byMl ? 0.5 : 0.02) ? pick([5, 40, 200, 0.7]) : undefined;
    return {
      id, name: pick(['Item A', ' Item B ', 'item c', 'Ítem D']), category: pick(['hormonio', 'peptideo', 'medicamento', 'suplemento']), route: route(), dose: chance(0.03) ? 0 : pick([1, 2, 0.5, 2.5, 12.25, 100]), unit: u,
      schedule: chance(0.6) ? { every: pick([1, 1, 2, 3.0, 7, 14]) } : { weekdays: some(DAY_KEYS, 0.4) },
      ...(chance(0.25) ? { fromWeek: int(1, 3) } : {}), ...(chance(0.25) ? { toWeek: int(2, 8) } : {}), ...(chance(0.6) ? { halfLifeHours: pick([0.5, 5, 24, 36, 108.5, 192, 2160]) } : {}), ...(daily > 1 || chance(0.2) ? { timesPerDay: daily } : {}),
      ...(chance(0.5) ? { times: Array.from({ length: pick([daily, 1, 6]) }, () => pick(['08:00', '', '20:30', '23:59', '09:59'])) } : {}), ...(perMl ? { perMl } : {}),
      ...(chance(0.5) ? { stock: { amount: pick([1, 5, 10, 30, 333.333]), unit: perMl && byMl && chance(0.9) ? 'ml' : u, since: day(30), ...(chance(0.3) ? { openedAt: `${day(10)}T12:00:00.000Z` } : {}) } } : {}), ...(chance(0.2) ? { note: ' nota ' } : {})
    };
  };
  const protocol = (id: string): Protocol => ({
    id, name: pick(['Rotina', ' Manhã ', 'Rotina', chance(0.1) ? ' ' : 'Outra']), kind: pick(['ciclo', 'trt', 'emagrecimento', 'tratamento', 'outro']), startDate: day(pick([5, 30, 90, 250]), 6), items: list(chance(0.05) ? 0 : 1, 3, i => item(`${id}i${i}`)),
    ...(chance(0.6) ? { weeks: pick([1, 4, 8, 12, 30]) } : {}), ...(chance(0.15) ? { endedOn: day(20) } : {}), ...(chance(0.2) ? { note: 'obs ' } : {})
  });
  /** `stored`: como a página guarda, com a pressão em número inteiro e sem texto vazio. */
  const health = (id: string, stored = false): HealthEntry => {
    const kind = pick(['sintomas', 'sintomas', 'pressao', 'exame', 'nota'] as const), date = day(pick([5, 30, 100]), chance(0.05) ? 3 : 0), text = chance(kind === 'nota' ? 0.9 : 0.3) ? { text: pick([' anotação ', 'x'.repeat(320), ' ']) } : {};
    return {
      id, date, kind, ...text, ...(kind === 'sintomas' ? { symptoms: some(['Acne', 'Insônia', 'dor de cabeça', 'Ânimo', 'ânimo', stored ? 'Sono' : ' '], 0.4) } : {}),
      ...(kind === 'pressao' ? { pressure: stored ? { sys: pick([120, 139, 140]), dia: pick([80, 89, 90]), ...(chance(0.5) ? { pulse: 72 } : {}) } : { sys: pick([120, 139.6, 140, 45, 128]), dia: pick([80, 89.5, 90, 25, 130]), ...(chance(0.5) ? { pulse: pick([60.4, 10, 72]) } : {}) } } : {}),
      ...(kind === 'exame' ? { exam: list(0, 3, () => ({ name: pick(['Glicose', 'glicose', 'Colesterol', ' ']), value: pick([90, 101.257, 5.25, -1, 0]), unit: pick(['mg/dL', ' ', 'unidade muito longa']) })) } : {})
    };
  };
  many('protocolo', 220, () => {
    // guardado já limpo, como a página o deixa
    const protocols = Object.fromEntries(list(0, 3, i => protocol(`x${i}`)).filter(p => p.items.length).map(p => [p.id, p])), known = Object.values(protocols), at = () => `${day(3)}T${pick(['09', '12', '23'])}:15:00.000Z`;
    const dose = (id: string) => {
      const p = known.length && chance(0.75) ? pick(known) : null, i = p ? pick(p.items) : null, r = i?.route ?? route();
      return { id, date: day(pick([1, 6, 40]), chance(0.05) ? 2 : 0), name: i?.name.trim() ?? pick(['Item A', 'item b', ' ']), dose: i?.dose || pick([1, 2.5]), unit: chance(0.9) && i ? i.unit : unit(), route: r, ...(p && i ? { protocolId: p.id, itemId: i.id } : {}), ...(chance(0.6) && (['im', 'sc'].includes(r) || chance(0.4)) ? { site: site() } : {}), ...(chance(0.2) ? { note: 'n' } : {}), ...(i && (i.timesPerDay ?? 1) > 1 && chance(0.5) ? { slot: 1 } : {}) };
    };
    const stored = <T extends { id: string }>(l: T[]) => Object.fromEntries(l.map(x => [x.id, x]));
    const data = {
      protocols, doses: stored(list(0, 12, i => { const d = dose(`d${i}`); return { ...d, name: d.name.trim() || 'Item', at: chance(0.6) ? `${d.date}T${pick(['09', '14', '23'])}:20:00.000Z` : at() }; })),
      healthLog: stored(list(0, 6, i => health(`h${i}`, true)).filter(h => (h.symptoms ?? h.exam ?? [1]).length && h.text !== ' ')), settings: { protocolEnabled: chance(0.9), doseReminders: chance(0.9), doseReminderDetails: chance(0.6), ...(chance(0.6) ? { examEveryWeeks: pick([1, 4, 12]) } : {}) }
    };
    const p = () => pick([...Object.keys(protocols), 'sumiu']), d = () => `d${int(0, 13)}`, h = () => `h${int(0, 7)}`;
    const action = (): ProtocolAction => pick<() => ProtocolAction>([
      () => ['salvar', protocol(`x${int(0, 3)}`)], () => ['encerrar', p()], () => ['reabrir', p()], () => ['anteriores', p()], () => ['anteriores', p()], () => ['apagar', p()],
      () => { const id = p(); return ['frasco', id, protocols[id]?.items[0]?.id ?? 'x', pick([null, 0, 10, 12.3456]), pick([TODAY, day(5)])]; },
      () => ['dose', dose(d())], () => ['dose', dose(`n${int(0, 3)}`)], () => ['corrigir dose', dose(d())], () => ['apagar dose', d()], () => ['diario', health(`n${int(0, 3)}`)], () => ['corrigir diario', health(h())], () => ['apagar diario', h()], () => (chance(0.2) ? ['limpar'] : ['encerrar', p()])
    ])();
    return { do: 'protocolo', data: JSON.stringify(data), now: NOW + int(-12, 10) * HOUR, actions: list(0, 5, action) };
  }, ZONES);
  // o exame que vence hoje já é para fazer
  many('protocolo-exame-hoje', 1, () => ({ do: 'protocolo', data: JSON.stringify({ protocols: {}, doses: {}, healthLog: { h: { id: 'h', date: addDays(TODAY, -28), kind: 'exame', exam: [{ name: 'Glicose', value: 90, unit: 'mg/dL' }] } }, settings: { protocolEnabled: true, doseReminders: true, examEveryWeeks: 4 } }), now: NOW, actions: [] }));
}
