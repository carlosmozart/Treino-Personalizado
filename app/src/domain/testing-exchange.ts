// KT15.5: os casos de tests/contratos/trocas. Os arquivos estragados saem de um arquivo bom com uma mudança
// (`edit`), e os dois lados a aplicam antes de ler: assim cada campo do backup é posto à prova em poucas linhas.
import { DAY_KEYS } from './ai-plan';
import { askAi, askImport, type ExchangeAsk } from './exchange-compare';
import type { AppData, Plan, Workout } from './model';
import { exportPlan } from './plan-share';
import { LEGACY_FIXTURE } from './legacy/fixture';
import { dice } from './testing-contract';
import { toolsCases } from './testing-tools';

export interface ExchangeCase { id: string; timeZone?: string; ask: ExchangeAsk; /** Onde mudar `text`, e o valor; sem ele, o campo some. */ edit?: { at: string[]; to?: unknown } }

const TODAY = '2026-10-15', NOW = Date.parse('2026-10-15T13:00:00.000Z');

/** Um plano com todos os campos que existem. */
const richPlan = (id = 'p1'): Plan => {
  const base = { reps: 10, minutes: 0, km: 0, optional: false, alternatives: [] };
  const empty = () => ({ name: '', focus: '', optional: false, exercises: [] });
  return {
    id, name: 'ABC da Ana', description: 'feito com a Bia', trainingTime: '18:30', createdAt: '2026-08-01', updatedAt: '2026-10-01', progression: 'linear',
    rotation: { order: ['SEG', 'QUA', 'rest'], perWeek: 4, restartAt: '2026-10-02T12:00:00.000Z', startIndex: 1 },
    days: {
      SEG: { name: 'Peito', focus: 'força', optional: false, note: ' sem pressa ', second: 'QUA', exercises: [
        { ...base, id: 'a', name: 'Supino Reto (Barra)', mode: 'reps', sets: 4, weight: 62.5, repMin: 8, repMax: 12, increment: 2.5, restSeconds: 120, superset: 'x', supersetRest: 20, tip: ' cotovelo fechado ', lockWeight: true, wendler: true, tm: 90, tmSince: '2026-09-01', repHold: 2, warmupSets: 2, finisher: { technique: 'drop', sets: 1 }, toFailure: [1, 3], backoff: { percent: 80, reps: 12 }, stack: [40, 10, 25.5, 10], alternatives: [{ name: 'Flexão', mode: 'reps' }, { name: 'Prancha', mode: 'time' }] },
        { ...base, id: 'b', name: 'Prancha', mode: 'time', sets: 3, weight: 0, seconds: 45, toFailure: true, lockWeight: true }
      ] },
      TER: empty(),
      QUA: { name: 'Costas', focus: '', optional: true, exercises: [
        { ...base, id: 'c', name: 'Remada Unilateral', mode: 'reps', sets: 2, weight: 20, perSide: true, sideRestSeconds: 15, toFailure: 'all', finisher: { technique: 'restpause', sets: 2 } },
        { ...base, id: 'd', name: 'Esteira', mode: 'cardio', sets: 1, weight: 0, minutes: 20, km: 3.2, optional: true, stack: [5] }
      ] },
      QUI: empty(), SEX: empty(), SAB: empty(), DOM: empty()
    }
  };
};

const lifted = (id: string, date: string, over: Partial<Workout> = {}): Workout => ({
  id, date, startedAt: `${date}T21:30:00.000Z`, source: 'app', entries: [{ key: 'supino', name: 'Supino', mode: 'reps', sets: [{ reps: 10, weight: 40, kind: 'work' }] }], ...over
});

/** Dados com todos os campos que o backup confere. */
export function richData(): AppData {
  return {
    schemaVersion: 1, activePlanId: 'p1', plans: { p1: richPlan() },
    profile: { name: 'Ana', birthdate: '1990-05-01', sex: 'feminino', activityLevel: 'moderado', tmbFormula: 'mifflin', heightCm: 165, weightKg: 62, targetWeightKg: null, bodyFatPercent: 24.5, waterGoalMl: 2500, weightGoal: { startWeight: 66, targetWeight: 60, startedAt: '2026-08-01', checkpoints: { 25: '2026-09-10' } }, weighIns: [{ date: '2026-10-01', weight: 62 }] },
    workouts: [{
      id: 't1', date: '2026-10-05', startedAt: '2026-10-05T21:30:00.000Z', endedAt: '2026-10-05T22:20:00Z', durationMin: 50, planId: 'p1', dayKey: 'SEG', dayName: 'Peito', source: 'import', importedFrom: 'hevy', deload: true, light: 'carga', form: { sono: 4, dor: 2 }, skipped: ['a'], autoFinished: true, heart: { avg: 120, max: 160, min: 80, n: 40, watchMin: 48, origin: 'relogio' }, heartOff: true,
      entries: [
        { key: 'supino reto (barra)', name: 'Supino Reto (Barra)', mode: 'reps', note: 'bom; "leve"', perSide: true, aggregated: true, added: true, slot: 'a', slotDay: 'SEG', slotPlan: 'p1', sets: [{ reps: 10, weight: 62.5, kind: 'warmup' }, { reps: 8, weight: 70, kind: 'work', failure: true, amrap: true, backoff: true, technique: 'drop', rpe: 8.5, note: 'última\nmesmo', at: '2026-10-05T21:40:00.000-03:00' }] },
        { key: 'esteira', name: 'Esteira', mode: 'cardio', sets: [], cardio: { minutes: 20, km: 3.25, level: 4 } }
      ]
    }],
    checkins: { '2026-10-05': { dayKey: 'SEG' }, '2026-10-06': { dayKey: null } }, water: { '2026-10-05': 1500 }, measurements: { '2026-10-05': { cintura: 72.5 } }, dayNotes: { '2026-10-07': { reason: 'doente', text: 'gripe' } },
    moves: { '2026-10-08': { planId: 'p1', day: 'QUA', from: '2026-10-07' }, '2026-10-07': { planId: 'p1', day: null, to: '2026-10-08' } }, extraDays: { '2026-10-09': { planId: 'p1', days: ['SEG', 'QUA'] } },
    activities: { a1: { id: 'a1', date: '2026-10-04', kind: 'corrida', minutes: 30, note: 'praia' } },
    protocols: { x1: { id: 'x1', name: 'Rotina', startDate: '2026-09-01', kind: 'outro', weeks: 8, endedOn: '2026-10-10', note: 'n', items: [
      { id: 'i1', name: 'Item', dose: 1, unit: 'mg', schedule: { every: 7 }, category: 'c', route: 'oral', fromWeek: 1, toWeek: 8, halfLifeHours: 24, timesPerDay: 1, times: ['08:00'], perMl: 1, note: 'n', stock: { amount: 10, unit: 'un', since: '2026-09-01', openedAt: '2026-09-02' } }, { id: 'i2', name: 'Item 2', dose: 1, unit: 'mg', schedule: { weekdays: ['SEG'] } }
    ] } },
    doses: { d1: { id: 'd1', date: '2026-10-05', at: '08:00', name: 'Item', dose: 1, unit: 'mg', route: 'oral', protocolId: 'x1', itemId: 'i1', site: 's', note: 'n', slot: 0 } },
    healthLog: { h1: { id: 'h1', date: '2026-10-05', kind: 'exame', symptoms: ['nenhum'], text: 't', pressure: { sys: 120, dia: 80, pulse: 60 }, exam: [{ name: 'Glicose', value: 90, unit: 'mg/dL' }] } },
    rpg: { enabled: true, theme: 'classico', path: [{ classId: 'mago', at: '2026-09-10T12:00:00.000Z' }], points: { for: 2 } },
    gamification: { totalXP: 480, baseXP: 300, longestStreak: 6, checkinXP: { '2026-10-05': { amount: 100, full: true }, '2026-10-06': { amount: 50, full: false } }, waterBonus: { '2026-10-05': 10 }, streakBonuses: { 7: 20 }, challengeBonus: { m1: 0 }, achievements: { first_checkin: '2026-10-05' }, freeMealRewards: {}, birthdayGreeted: { 2026: true }, nightCheckins: {}, activatedPlans: { p1: true }, bigWeightJump: false },
    settings: {
      restSeconds: 90, restAutoStart: true, focusMode: false, warmupRest: 45, theme: 'escuro', weekStart: 'dom', loadSource: 'auto', favorites: ['supino'], keyLifts: ['supino'], plates: [20, 1.25], dumbbells: [10], barWeights: { w: 8 }, exerciseBars: { supino: 'w' }, exerciseSteps: { supino: 2 }, watch: { sleep: true },
      customExercises: [{ name: 'Meu Exercício', group: 'Peito', equipment: 'Halteres' }], aliases: { supino: ['bench'] }, warmupRamp: [{ pct: 50, reps: 8 }], weeklySetTargets: { Peito: { min: 6, max: 12 } }, deloadWeek: '2026-10-12'
    },
    sync: { changed: { 'workout:t1': '2026-10-05T22:20:00.000Z' }, deleted: { 'plan:velho': '2026-10-01T00:00:00.000Z' } }, meta: { hintsSeen: { a: true }, lastBackupAt: '2026-10-10T10:00:00.000Z', lastSeenVersion: '3.43.0' }
  } as unknown as AppData;
}

/** Todos os lugares de um JSON, das folhas aos galhos. */
function paths(v: unknown, at: string[] = []): string[][] {
  return [...(at.length ? [at] : []), ...(v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => paths(x, [...at, k])) : [])];
}

/** A mudança aplicada ao texto. */
export function edited({ ask, edit }: ExchangeCase): ExchangeAsk {
  if (!edit || !('text' in ask)) return ask;
  return { ...ask, text: JSON.stringify(changed(ask.text, edit)) };
}

const wrap = (data: unknown, over: object = {}) => JSON.stringify({ app: 'treino-personalizado', backupVersion: 3, appVersion: '3.43.0', exportedAt: '2026-10-15T12:00:00.000Z', data, ...over });
const backup = (text: string): ExchangeAsk => ({ do: 'backup', text, now: NOW });

/** Os textos bons de onde saem os estragados; no arquivo de casos eles aparecem uma vez só. */
const OLD_JSON = Object.fromEntries(Object.entries(LEGACY_FIXTURE).map(([k, v]) => [k, v.startsWith('{') ? JSON.parse(v) as unknown : v]));
export const BASES = { backup: wrap(richData()), plano: JSON.stringify(exportPlan(richPlan(), true, true)), antigo: JSON.stringify(OLD_JSON) };

/** O arquivo do app 2.x: cada assunto era um texto JSON. Uma chave de texto simples entra como está. */
export const oldBackup = (values: Record<string, unknown>): ExchangeAsk =>
  backup(wrap(Object.fromEntries(Object.entries(values).map(([k, v]) => [k, typeof OLD_JSON[k] === 'string' ? v : JSON.stringify(v)])), { backupVersion: 1, appVersion: '2.21.1' }));
const OLD_WRONG: unknown[] = [null, '', ' ', 'x', '42,5', '1e2', '-3', ' 7 ', 'Infinity', 0, -1, 2.5, 7, 1e10, true, false, [], {}, 'cardio', 'SEG', '2026-02-30', '2026-09-14', '2026-09-03', '2026-07-01', '1000-01-01', ' texto  longo ', { __proto_: 1 }, { constructor: 1 }];

const WRONG = [null, '', 'x', 0, -1, 1, 2.5, 100, 700, 1e10, true, false, [], {}, '2026-02-30', '2026-10-05', '2026-10-05T10:00', '2026-10-05T25:00:00Z', 'SEG', 'rest', 'reps', 'cardio', 'drop', 'all', [1, 2, 2], ['x'], { a: 1 }, 'texto '.repeat(30)];

/** Uma mudança em cada campo do backup 2.x; `edit.at` começa na chave do assunto. */
export function oldCases(seed: number): { id: string; edit: { at: string[]; to?: unknown } }[] {
  const { pick } = dice(seed);
  // hora escrita de outro jeito ("42,5"): o JavaScript ainda lê, o Kotlin só aceita a ISO
  const wrong = (at: string[]) => OLD_WRONG.filter(x => !['inicio', 'fim'].includes(at.at(-1)!) || typeof x !== 'string' || !/^\D*\d/.test(x) || x.length > 9);
  const early = { id: 'antigo-marco-antes-do-comeco', edit: { at: ['treino_user_profile', 'weightGoal', 'checkpoints', '25'], to: '2026-07-01' } };
  return [early, ...paths(OLD_JSON).flatMap(at => [{ at }, ...Array.from({ length: 3 }, () => ({ at, to: pick(wrong(at)) }))].map((edit, i) => ({ id: `antigo-${at.join('.')}-${i}`, edit })))];
}

/** O texto com a mudança. */
export function changed(text: string, edit: { at: string[]; to?: unknown }): Record<string, unknown> {
  const root = JSON.parse(text) as Record<string, unknown>;
  const last = edit.at.at(-1)!, parent = edit.at.slice(0, -1).reduce<Record<string, unknown>>((o, k) => o[k] as Record<string, unknown>, root);
  if ('to' in edit) parent[last] = edit.to;
  else if (Array.isArray(parent)) parent.splice(Number(last), 1);
  else delete parent[last];
  return root;
}

export function brokenCases(seed: number): ExchangeCase[] {
  const { pick } = dice(seed);
  const each = (name: string, text: string, ask: ExchangeAsk, times: number) => paths(JSON.parse(text)).flatMap((at): ExchangeCase[] =>
    [{ at }, ...Array.from({ length: times }, () => ({ at, to: pick(WRONG) }))].map((edit, i) => ({ id: `${name}-${at.join('.')}-${i}`, ask, edit })));
  // o que o sorteio dificilmente acerta: limites e combinações
  const plan = ['plan', 'days', 'SEG'], chosen: ['backup' | 'plano', string[], unknown][] = [
    ['plano', [...plan, 'exercises', '0', 'repMin'], 14], ['plano', [...plan, 'second'], 'SEG'],
    ...[13, 14].map((n): ['backup' | 'plano', string[], unknown] => ['backup', ['data', 'plans', 'p1', 'rotation', 'startIndex'], n]),
    ...[100, 101].map((n): ['backup' | 'plano', string[], unknown] => ['backup', ['data', 'plans', 'p1', 'days', 'SEG', 'exercises', '0', 'sets'], n])
  ];
  const read = { backup: backup(BASES.backup), plano: { do: 'plano entra', text: BASES.plano, today: TODAY } as ExchangeAsk };
  return [...chosen.map(([base, at, to], i) => ({ id: `escolhido-${i}`, ask: read[base], edit: { at, to } })), ...each('backup', BASES.backup, backup(BASES.backup), 3), ...each('plano', BASES.plano, { do: 'plano entra', text: BASES.plano, today: TODAY }, 2)];
}

const HEAD = { strong: 'Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,RPE', hevy: 'title,start_time,end_time,exercise_title,set_type,weight_kg,reps,distance_km,duration_seconds,rpe' };

export function exchangeCases(seed: number): ExchangeCase[] {
  const { int, chance, pick } = dice(seed);
  const out: ExchangeCase[] = [];
  const add = (id: string, ask: ExchangeAsk, timeZone?: string) => out.push({ id, ask, ...(timeZone ? { timeZone } : {}) });
  const many = (name: string, count: number, make: () => ExchangeAsk, zones: (string | undefined)[] = [undefined]) => { for (let i = 0; i < count; i++) add(`${name}-${i}`, make(), pick(zones)); };

  // ---------- plano ----------
  for (const loads of [true, false]) for (const notes of [true, false]) add(`sai-${loads}-${notes}`, { do: 'plano sai', plan: JSON.stringify(richPlan()), loads, notes });
  const entra = (text: string): ExchangeAsk => ({ do: 'plano entra', text, today: TODAY });
  const crowded = exportPlan(richPlan(), true);
  crowded.plan.days.TER.exercises = Array.from({ length: 13 }, (_, i) => ({ ...crowded.plan.days.SEG.exercises[0]!, name: i % 5 ? `Exercício ${i}` : ' ', sets: 99 }));
  add('entra-cheio', entra(JSON.stringify(crowded)));
  // antes da 3.43 o arquivo não dizia se as cargas foram
  const { loads: _l, ...old } = exportPlan(richPlan(), true);
  add('entra-antigo', entra(JSON.stringify(old)));
  for (const d of Object.values(old.plan.days)) for (const e of d.exercises) e.weight = 0;
  add('entra-antigo-sem-cargas', entra(JSON.stringify(old)));
  for (const [i, text] of ['', '{', '[]', 'null', '{"kind":"treino-personalizado/plano","version":2,"plan":{"days":{}}}', '{"kind":"treino-personalizado/plano","plan":{"days":{}}}', `${BASES.plano} x`, BASES.plano.replace('"loads":true', '"loads":true,')].entries()) add(`entra-ruim-${i}`, entra(text));

  // assistido não leva 5/3/1, e uma volta só de descansos não serve
  const assisted = richPlan();
  Object.assign(assisted.days.SEG.exercises[0]!, { name: 'Barra Fixa Assistida (Gravitron)', tm: 40, tmSince: '2026-10-01', wendler: true });
  for (const loads of [true, false]) add(`sai-assistido-${loads}`, { do: 'plano sai', plan: JSON.stringify(assisted), loads, notes: true });
  const received = (change: (p: Plan) => void) => { const f = exportPlan(richPlan(), true); change(f.plan as unknown as Plan); return JSON.stringify(f); };
  for (const [i, over] of [{ tm: 40, wendler: true }, { tm: 40 }, { wendler: true }].entries()) add(`entra-assistido-${i}`, entra(received(p => Object.assign(p.days.SEG.exercises[0]!, { tm: undefined, wendler: undefined, name: 'Paralela Assistida', ...over }))));
  for (const n of [13, 14, 15]) {
    const order = [...Array.from({ length: n }, () => 'rest' as const), ...(n > 14 ? ['SEG' as const] : [])];
    add(`entra-descansos-${n}`, entra(received(p => { p.rotation = { order, perWeek: 3 }; })));
    const data = richData();
    data.plans.p1!.rotation = { order, perWeek: 3, startIndex: 2 };
    add(`backup-descansos-${n}`, backup(wrap(data)));
  }

  // ---------- IA ----------
  const field = (list: readonly string[]) => pick(list);
  many('ia', 160, () => {
    const lines = Array.from({ length: int(1, 5) }, () => [
      `${pick(['DIA|', 'DIA|', 'DIA: ', 'dia -', 'DIA | '])}${field(['SEG', 'ter', 'Quarta', 'QUI', 'XYZ', ' SEX ', ''])}|${field(['Peito', '', 'Treino A'])}|${field(['força', ''])}|`,
      ...Array.from({ length: chance(0.06) ? 12 : int(0, 4) }, () => `${pick(['EX|', 'EX|', 'EX - ', 'ex:'])}${field(['Supino Reto', 'Rosca', 'Prancha', 'Esteira', '', ' Remada  Baixa '])}|${field(['forca', 'forca', 'tempo', 'cardio', 'FORCA', 'musculação', ''])}|${field(['3', '4x', '', 'abc', '0', '0.4', '3 séries'])}|${field(['10', '8-12', '12–8', '8 a 12', '8 até 10', '30s', '45 seg', '', '10-10', '99999999999-2'])}|${field(['', '40', '42,5', '22.25 kg', '0,001', 'definir na prática', '30-45'])}|${field(['', 'Esteira', 'Flexão'])}|${field(['', 'parado há 3 semanas', ' '])}|`)
    ]).flat();
    const block = lines.join(pick(['\n', '\n', ' ', '\r\n  ']));
    const [a, z] = pick([['[PLANO]', '[FIM]'], ['=PLANO=', '=FIM='], ['===PLANO===', '===FIM==='], ['[ PLANO ]\n', ''], ['PLANO\n', '[/FIM]'], ['APLANO ', ' FIM']]) as [string, string];
    return askAi(`${chance(0.2) ? '[PLANO] DIA|SEG|Exemplo|| EX|Rosca|forca|2|10|0| [FIM]\n' : ''}Aqui está:\n${a}\n${block}\n${z}\nBom treino`, TODAY);
  });

  add('ia-limites', askAi('[PLANO]\nDIA|SEG|A||\nEX|Prancha|tempo|3|3|\nEX|Ponte|tempo|3|900|\nEX|Esteira|cardio|1|400|\nEX|Supino|forca|25|120-150|1200|\n[FIM]', TODAY));

  // ---------- Strong e Hevy ----------
  const dates = ['2026-10-05 18:30:00', '2026-10-05T18:30', '2026-10-05', '5 Oct 2026, 08:30', '15 Fev. 2026 8:30 pm', 'Oct 5, 2026 12:05 AM', 'Dez 25, 2026', '05/10/2026 08:30', '11/15/2026 08:30', '2026-02-30 08:00:00', '2018-11-04 00:15:00', '2026-10-25 01:30:00', '5 foo 2026', 'ontem', '', '2026-10-05 24:10:00', '0024-01-05 10:00'];
  const exercises = ['Bench Press (Barbell)', 'Bench Press - Close Grip (Barbell)', 'supino reto (barra)', 'Plank', 'Running (Treadmill)', 'Cable Woodchopper', 'Élíptico Novo', '', ' Squat (Barbell) ', 'Leg "Press", 45'];
  const quoted = (t: string) => (/[",;\n]/.test(t) || chance(0.3) ? `"${t.replace(/"/g, '""')}"` : t);
  const number = () => pick(['', '0', '10', '42.5', '42,5', '1e2', 'x', '8.6', ' 7 ', '.5', '100', '20']);
  many('app', 140, () => {
    const hevy = chance(0.5), sep = chance(0.3) ? ';' : ',';
    let head = HEAD[hevy ? 'hevy' : 'strong'];
    if (hevy && chance(0.3)) head = head.replace('weight_kg', 'weight_lbs').replace('distance_km', 'distance_miles');
    if (chance(0.03)) head = head.replace('xercise', 'x');
    const groups = Array.from({ length: int(1, 4) }, () => ({ date: pick(dates), title: pick(['Push', 'Treino A', '', 'Sábado: pernas\ne ombros']), dur: pick(['1h 5m', '45m', '50 min', '3900', '', '0', '90s', 'x']) }));
    const rows = groups.flatMap(g => Array.from({ length: int(1, 6) }, () => {
      const ex = pick(exercises), timed = chance(0.2), rpe = pick(['', '8', '5', '9.5']);
      const zero = timed ? '0' : null;
      return hevy ? [g.title, g.date, pick(['', '2026-10-05 19:40:00', g.date]), ex, pick(['normal', 'warmup', 'dropset', 'failure', '']), zero ?? number(), zero ?? number(), pick(['', '3.2']), pick(['', '60', '1200']), rpe]
        : [g.date, g.title, g.dur, ex, pick(['1', '2', 'W', 'D', 'F', 'Rest Timer']), zero ?? number(), zero ?? number(), pick(['0', '3.2']), pick(['0', '60', '1200']), rpe];
    }));
    return askImport(`${chance(0.2) ? '\uFEFF' : ''}${[head.replaceAll(',', sep), ...rows.map(r => r.map(c => quoted(c)).join(sep))].join(pick(['\n', '\r\n']))}${chance(0.5) ? '\n' : ''}`, pick(['kg', 'lb']));
  }, [undefined, undefined, 'Europe/Lisbon', 'Asia/Kolkata']);
  add('app-vazio', askImport(''));

  // ---------- planilha ----------
  const texts = ['', 'ok', 'com; ponto', 'aspas "aqui"', 'duas\nlinhas', '  espaço '];
  many('planilha', 25, () => ({ do: 'planilha', workouts: JSON.stringify([...richData().workouts, ...Array.from({ length: int(0, 4) }, (_, i) => lifted(`w${i}`, `2026-10-0${int(1, 9)}`, {
    ...(chance(0.3) ? { startedAt: `2026-10-0${int(1, 9)}T0${int(0, 9)}:15:00.000Z` } : {}), dayName: pick(texts), ...(chance(0.2) ? { deload: true } : {}),
    entries: [{ key: 'x', name: pick(['Supino', 'Prancha; alta']), mode: pick(['reps', 'time']), note: pick(texts), ...(chance(0.3) ? { perSide: true as const } : {}), sets: Array.from({ length: int(0, 3) }, () => ({ reps: int(1, 15), weight: pick([0, 20, 22.5, 41.25, 33.333]), kind: pick(['work', 'warmup']), ...(chance(0.3) ? { technique: 'restpause' as const } : {}), ...(chance(0.3) ? { rpe: 7.5 } : {}), note: pick(texts) })) }]
  }))]) }), [undefined, 'Asia/Kolkata']);

  // ---------- backup ----------
  add('backup-bom', backup(BASES.backup));
  const { sync: _s, ...unstamped } = richData();
  add('backup-sem-carimbos', backup(wrap(unstamped)));
  const early = richData(), { baseXP: _b, ...game } = early.gamification;
  add('backup-da-3.0', backup(wrap({ ...early, gamification: { ...game, totalXP: 1000, waterBonus: { '2026-10-05': true }, streakBonuses: { 7: true, 14: 30 } } })));
  const loose = richData(), twin = loose.workouts[0]!;
  loose.workouts = [twin, twin, { ...twin, id: 't1-2' }, twin];
  loose.activePlanId = 'sumiu';
  const bare = JSON.parse(JSON.stringify(loose)) as { plans: Record<string, Record<string, unknown> & { days: Record<string, Record<string, unknown> & { exercises: Record<string, unknown>[] }> }> };
  for (const p of Object.values(bare.plans)) { delete p.description; delete p.trainingTime; for (const d of Object.values(p.days)) { delete d.focus; delete d.optional; for (const e of d.exercises) for (const k of ['minutes', 'km', 'optional', 'alternatives']) delete e[k]; } }
  add('backup-incompleto', backup(wrap(bare)));
  const data = richData(), json = BASES.backup;
  for (const [i, text] of [
    '', 'null', '[]', '{}', json.slice(0, -1), `${json},`, json.replace('"t1"', "'t1'"), json.replace('50,', '050,'), json.replace('"Ana"', '"A\nna"'), json.replace('"Ana"', '"A\\u00e3\\ud83d\\ude00"'), json.replace('"Ana"', '"\\x"'), json.replace('62.5', '62.'), json.replace('62.5', '6.25e1'), json.replace('62.5', 'NaN'),
    wrap(data, { backupVersion: 4 }), wrap(data, { backupVersion: 2 }), wrap(data, { backupVersion: '3' }), wrap({ ...data, schemaVersion: 2 }), wrap(null), wrap(data, { exportedAt: 5, appVersion: null }), wrap({ treino_hints_seen: '{"a":true}' }, { backupVersion: 1 }), wrap({ treino_hints_seen: '{"a":true}' }, { backupVersion: 1, appVersion: 3 }),
    wrap(data, { encrypted: true }), wrap(data, { app: 'outro', encrypted: true }), json.replace('"cintura"', '"__proto__"'), json.replace('"cintura"', '"constructor"'), `${' \n\t'}${json}\r\n`, `\uFEFF${json}`, wrap({ ...data, rpg: { ...data.rpg, path: Array.from({ length: 30 }).reduce<unknown>(x => [x], 1) } })
  ].entries()) add(`backup-texto-${i}`, backup(text));

  add('backup-2.x', oldBackup(OLD_JSON));
  // o mesmo exercício em dois planos: vale o do dia da presença
  const twice = JSON.parse(BASES.antigo) as { treino_profiles: Record<string, { schedule: Record<string, { exercises: { id: string }[] }> }> };
  twice.treino_profiles.casa!.schedule.TER!.exercises = [{ ...twice.treino_profiles.default!.schedule.SEG!.exercises[0]! }];
  twice.treino_profiles.casa!.schedule.SEG!.exercises.push({ ...twice.treino_profiles.default!.schedule.TER!.exercises[0]! });
  add('backup-2.x-repetido', oldBackup(twice));
  add('backup-2.x-vazio', oldBackup({}));

  // ---------- juntar ----------
  const at = () => `2026-10-${pick(['01', '05', '09'])}T10:00:00.000Z`;
  const side = (): AppData => {
    const d = richData(), ids = ['t1', 't2', 't3', '10', '9'].filter(() => chance(0.6)), some = <T>(all: Record<string, T>) => Object.fromEntries(Object.entries(all).filter(() => chance(0.7)));
    d.workouts = ids.map(id => lifted(id, `2026-10-0${int(1, 9)}`, { durationMin: int(30, 32), ...(chance(0.2) ? { startedAt: `2026-10-0${int(1, 9)}T09:00:00.000Z` } : {}) }));
    d.plans = Object.fromEntries(['p1', 'p2'].filter(() => chance(0.6)).map(id => [id, { ...richPlan(id), name: pick(['um', 'dois']), days: Object.fromEntries(DAY_KEYS.map(k => [k, { name: '', focus: '', optional: false, exercises: [] }])) as unknown as Plan['days'] }]));
    d.protocols!.x1!.items = [];
    delete d.healthLog!.h1!.exam;
    d.activePlanId = pick([null, 'p1', 'p2']);
    d.profile = { ...d.profile, name: pick(['Ana', 'Bia']), weighIns: ['2026-10-01', '2026-09-20', '2026-10-08'].filter(() => chance(0.6)).map(date => ({ date, weight: int(60, 62) })) };
    d.checkins = some({ '2026-10-05': { dayKey: 'SEG' }, '2026-10-06': { dayKey: null }, '2026-10-07': { dayKey: 'QUA' } });
    d.water = some({ '2026-10-05': int(1, 3) * 500, '2026-10-06': 250 });
    for (const k of ['dayNotes', 'measurements', 'moves', 'extraDays', 'activities', 'protocols', 'doses', 'healthLog', 'rpg'] as const) if (chance(0.3)) delete d[k];
    const g = d.gamification;
    d.gamification = { ...g, baseXP: int(0, 3) * 100, longestStreak: int(1, 9), checkinXP: some({ '2026-10-05': { amount: pick([50, 100]), full: chance(0.5) }, '2026-10-06': { amount: 50, full: false }, '2026-10-07': { amount: 50, full: false } }), waterBonus: some({ '2026-10-05': int(5, 15), '2026-10-06': 10 }), streakBonuses: some({ 7: 20, 14: int(20, 40) }), achievements: some({ first_checkin: `2026-10-0${int(1, 9)}`, x: '2026-10-02' }), nightCheckins: some({ '2026-10-01': true }) };
    if (chance(0.4)) delete d.gamification.challengeBonus;
    if (chance(0.5)) delete (d.gamification as { bigWeightJump?: boolean }).bigWeightJump; else d.gamification.bigWeightJump = chance(0.5);
    if (chance(0.3)) d.settings = { restSeconds: 60 } as AppData['settings'];
    else d.settings = { restSeconds: int(60, 62), favorites: ['supino', 'remada', '2'].filter(() => chance(0.6)), customExercises: ['Meu Exercício', 'Ação', 'acao'].filter(() => chance(0.5)).map(name => ({ name, group: pick(['Peito', 'Costas']) })), aliases: some({ supino: [pick(['bench', 'press'])], remada: ['row'] }) } as unknown as AppData['settings'];
    d.meta = { ...d.meta, hintsSeen: some({ a: true, b: true }) };
    const keys = [...['t1', 't2', 't3', '10', '9'].map(k => `workout:${k}`), 'plan:p1', 'plan:p2', 'weighin:2026-10-01', 'weighin:2026-10-08', 'checkin:2026-10-05', 'checkin:2026-10-07', 'water:2026-10-05', 'daynote:2026-10-07', 'measure:2026-10-05', 'move:2026-10-07', 'extra:2026-10-09', 'activity:a1', 'protocol:x1', 'dose:d1', 'health:h1', 'favorite:supino', 'favorite:remada', 'custom:acao', 'alias:supino', 'profile', 'settings', 'activePlan', 'rpg'];
    d.sync = { changed: Object.fromEntries(keys.filter(() => chance(0.6)).map(k => [k, at()])), deleted: Object.fromEntries(keys.slice(0, -4).filter(() => chance(0.15)).map(k => [k, at()])) };
    return d;
  };
  many('juntar', 70, () => ({ do: 'juntar', local: JSON.stringify(side()), file: JSON.stringify(side()) }));

  toolsCases(dice(seed + 1), many, richData);
  return out;
}
