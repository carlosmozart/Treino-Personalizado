import { beforeEach, expect, it } from 'vitest';
import { logEvent, readEvents, readMarks, startEventLog } from './event-log';

beforeEach(() => localStorage.clear());

it('guarda só os últimos 600 e aguenta um registro estragado', () => {
  for (let i = 0; i < 610; i++) logEvent(`e${i}`);
  expect(readEvents()).toHaveLength(600);
  expect(readEvents()[599]!.text).toBe('e609');
  localStorage.setItem('vigor-diario', '{');
  expect(readEvents()).toEqual([]);
});

it('anota o treino aberto, gravado, descartado e a falha', () => {
  let cb: (s: never, p: never) => void = () => {};
  const out: string[] = [];
  startEventLog({ subscribe: ((l: typeof cb) => { cb = l; return () => {}; }) as never }, t => out.push(t));
  const base = { status: 'ready', session: null, finishError: null, saveError: null, data: { workouts: [] as { id: string }[] } };
  const open = { ...base, session: { id: 'x' } };
  const fire = (s: object, p: object) => cb(s as never, p as never);
  fire(open, base);
  fire({ ...open, finishError: 'disco cheio' }, open);
  fire({ ...base, data: { workouts: [{ id: 'x' }] } }, open);
  fire(base, open);
  expect(out).toEqual(['treino aberto', 'falha ao concluir o treino: disco cheio', 'treino concluído e gravado', 'treino descartado']);
  expect(Object.keys(readMarks())).toEqual(['workout.done']);
});
