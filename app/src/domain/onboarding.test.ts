import { expect, test } from 'vitest';
import { recommendPlan, type SetupAnswers } from './onboarding';

const base: SetupAnswers = { goal: 'massa', days: 3, place: 'academia', level: 'intermediario', schedule: 'fixo' };
const r = (p: Partial<SetupAnswers>) => recommendPlan({ ...base, ...p });

test('regras principais', () => {
  expect(r({ place: 'casa' }).base).toBe('em-casa');
  expect(r({ level: 'iniciante', days: 3 })).toMatchObject({ base: 'corpo-inteiro', linear: true });
  expect(r({ goal: 'forca' })).toMatchObject({ base: 'forca-5x5', linear: true });
  expect(r({ days: 2 }).base).toBe('corpo-inteiro');
  expect(r({ days: 3 }).base).toBe('abc');
  expect(r({ days: 4 }).base).toBe('superior-inferior');
  expect(r({ days: 5 }).base).toBe('ppl-superior-inferior');
  expect(r({ days: 6 }).base).toBe('ppl');
  expect(r({ schedule: 'flexivel' }).rotation).toBe(true);
  expect(r({}).linear).toBe(false);
});
