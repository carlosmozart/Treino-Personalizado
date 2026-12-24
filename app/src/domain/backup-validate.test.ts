import { expect, test } from 'vitest';
import { buildBackup, MAX_BACKUP_BYTES, readBackup, utf8Bytes } from './backup';
import { encryptBackup } from './backup-crypto';
import { addWater, finishWorkout, logWeight } from './actions';
import { completeExercise, startSession } from './session';
import { sampleData, workout } from './testing';
import type { AppData } from './model';

const NOW = new Date(2026, 9, 5, 10);
type Loose = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- estraga os dados de propósito

/** Dados com um pouco de tudo, como o app grava. */
function full(): AppData {
  let data = sampleData();
  const done = finishWorkout(data, completeExercise(startSession(data, 'p1', 'SEG', NOW, 's1')!, 0), new Date(NOW.getTime() + 3_000_000));
  if (done.kind !== 'saved') throw new Error('sem treino');
  data = logWeight(addWater(done.data, 500, NOW).data, 80, '2026-10-05', NOW).data;
  return data;
}
const read = (data: unknown, extra: object = {}) => readBackup(JSON.stringify({ ...buildBackup(data as AppData, '3.43.0', NOW), ...extra }));
async function broken(change: (d: Loose) => void) {
  const d = structuredClone(full()) as Loose;
  change(d);
  return read(d);
}

test('aceita o que o app grava', async () => {
  const data = full();
  expect(await read(data)).toMatchObject({ kind: 'ok', data });
});

test.each<[string, (d: Loose) => void, RegExp]>([
  ['dia vazio (QUA: {})', d => { d.plans.p1.days.QUA = {}; }, /plano "Plano", QUA/],
  ['dia que falta', d => { delete d.plans.p1.days.DOM; }, /plano "Plano", DOM/],
  ['exercício sem séries', d => { delete d.plans.p1.days.SEG.exercises[0].sets; }, /plano "Plano", SEG, exercício 1/],
  ['número de séries absurdo', d => { d.plans.p1.days.SEG.exercises[0].sets = 1e9; }, /séries/],
  ['modo desconhecido no plano', d => { d.plans.p1.days.SEG.exercises[0].mode = 'voo'; }, /modo/],
  ['plano com outro id', d => { d.plans.p1.id = 'p2'; }, /plano "Plano"/],
  ['data que não existe', d => { d.workouts[0].date = '2026-02-30'; }, /treino 1/],
  ['modo desconhecido no treino', d => { d.workouts[0].entries[0].mode = 'voo'; }, /treino de 2026-10-05/],
  ['carga infinita', d => { d.workouts[0].entries[0].sets[0].weight = 1e300; }, /treino de 2026-10-05/],
  ['duração em texto', d => { d.workouts[0].durationMin = '45'; }, /treino de 2026-10-05/],
  ['horário inválido', d => { d.workouts[0].startedAt = 'ontem'; }, /treino de 2026-10-05/],
  ['check-in vazio', d => { d.checkins['2026-10-05'] = null; }, /check-in/],
  ['XP sem valor', d => { d.gamification.checkinXP['2026-10-05'] = {}; }, /XP/],
  ['conquistas trocadas', d => { d.gamification.achievements = []; }, /conquistas/],
  ['ajuste com tipo errado', d => { d.settings.favorites = 'supino'; }, /ajuste "favorites"/],
  ['pesagem em data impossível', d => { d.profile.weighIns[0].date = '2026-13-01'; }, /pesagem/],
  ['dicas ausentes', d => { delete d.meta.hintsSeen; }, /dicas/]
])('recusa e diz onde: %s', async (_name, change, where) => {
  const r = await broken(change);
  expect(r.kind).toBe('invalid');
  expect(r.kind === 'invalid' && r.reason).toMatch(where);
});

test('treino de um plano apagado é válido; plano ativo que não existe volta para um que existe', async () => {
  const r = await broken(d => { d.workouts[0].planId = 'apagado'; d.activePlanId = 'apagado'; });
  expect(r).toMatchObject({ kind: 'ok', data: { activePlanId: 'p1', workouts: [{ planId: 'apagado' }] } });
});

test('treinos diferentes com o mesmo id ficam os dois', async () => {
  const a = workout('2026-10-01', 'Supino', [[10, 40]], 'x'), b = workout('2026-10-02', 'Remada', [[10, 40]], 'x');
  const r = await read({ ...full(), workouts: [a, b] });
  expect(r.kind === 'ok' && new Set(r.data.workouts.map(w => w.id)).size).toBe(2);
});

test('formato mais novo que o app é recusado com o motivo, sem ler pela metade', async () => {
  for (const r of [await read(full(), { backupVersion: 4 }), await broken(d => { d.schemaVersion = 2; })]) {
    expect(r.kind === 'invalid' && r.reason).toMatch(/versão mais nova do app/);
  }
});

test('o limite conta bytes de verdade e vale igual para o arquivo com senha', async () => {
  expect(utf8Bytes('ação 💪')).toBe(new TextEncoder().encode('ação 💪').length);
  // cada "ã" ocupa dois bytes: metade das letras já chega ao limite
  const big = await readBackup('ã'.repeat(MAX_BACKUP_BYTES / 2 + 1));
  expect(big.kind === 'invalid' && big.reason).toMatch(/grande demais/);
  // um conteúdo perto do limite, que cifrado passa dele, continua abrindo
  const data = full();
  const note = 'x'.repeat(1_000_000);
  data.workouts = Array.from({ length: 13 }, (_, i) => ({ ...workout('2026-10-05', 'Supino', [[10, 40]], `w${i}`), entries: [{ ...workout('2026-10-05', 'Supino', [[10, 40]]).entries[0]!, note }] }));
  const text = JSON.stringify(await encryptBackup(buildBackup(data, 't'), 'sênha ção', 't', 100_000));
  expect(utf8Bytes(text)).toBeGreaterThan(MAX_BACKUP_BYTES);
  expect((await readBackup(text, 'sênha ção')).kind).toBe('ok');
}, 20_000);

test('arquivo protegido adulterado ou com repetições absurdas é recusado na hora', async () => {
  const file = await encryptBackup(buildBackup(full(), 't'), 'segredo', 't', 100_000);
  expect((await readBackup(JSON.stringify({ ...file, kdf: { ...file.kdf, iterations: 4e9 } }), 'segredo')).kind).toBe('invalid');
  expect((await readBackup(JSON.stringify({ ...file, ciphertext: `AAAA${file.ciphertext.slice(4)}` }), 'segredo')).kind).toBe('invalid');
});

test('batimentos do relógio: origem e desvínculo voltam do backup (KT10); valor estragado é recusado', async () => {
  const data = full();
  const [first, ...rest] = data.workouts;
  const heart = { avg: 120, max: 150, min: 80, n: 20, watchMin: 59, origin: 'com.mi.health' };
  for (const extra of [{ heart }, { heartOff: true as const }]) {
    const saved = { ...data, workouts: [{ ...first!, ...extra }, ...rest] };
    expect(await read(saved)).toMatchObject({ kind: 'ok', data: saved });
  }
  expect(await broken(d => { d.workouts[0].heart = { ...heart, origin: 3 }; })).toMatchObject({ kind: 'invalid' });
});
