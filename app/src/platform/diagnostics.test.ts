import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { heartChanges } from '../features/diagnostics/trace';
import { sampleData, workout } from '../domain/testing';
import { CHECKLIST } from '../domain/test-checklist';
import { checkDevice, deviceReport, mergeEvents, type DeviceFacts, type Diagnostics } from './diagnostics';
import { readEvents, readMarks } from './event-log';
import nativeCore from './fixtures/native-bridge.json' with { type: 'json' };

const facts = (over: Partial<DeviceFacts> = {}): DeviceFacts => ({ package: 'x.novo', version: '3.43.0-novo', updatedAt: 1000, bootAt: 1_000_000, sdk: 35, model: 'Xiaomi', fontScale: 1, screenReader: false, notifications: true, exactAlarm: true, dontKeep: false, alarmVolume: '5/7', ...over });
let device: DeviceFacts;
let delivered: { id: number }[];
let pending: { id: number; schedule?: { at: string } }[];
const texts = () => readEvents().map(e => e.text);

beforeEach(() => {
  localStorage.clear();
  device = facts(); delivered = []; pending = [];
  (globalThis as { Capacitor?: unknown }).Capacitor = {
    isNativePlatform: () => true, getPlatform: () => 'android',
    Plugins: {
      NativeCore: { diagnostics: async (): Promise<Diagnostics> => ({ device, journal: { events: [], marks: {} } }) },
      LocalNotifications: { getPending: async () => ({ notifications: pending }), getDeliveredNotifications: async () => ({ notifications: delivered }) }
    }
  };
});
afterEach(() => { delete (globalThis as { Capacitor?: unknown }).Capacitor; vi.restoreAllMocks(); });

it('anota só o que mudou no aparelho', async () => {
  await checkDevice();
  await checkDevice();
  expect(texts().filter(t => t.startsWith('aparelho:'))).toHaveLength(1);
  device = facts({ fontScale: 1.3, notifications: false });
  await checkDevice();
  expect(texts().at(-1)).toBe('aparelho: fonte do Android 130%, notificações bloqueadas');
  device = facts({ fontScale: 1.3, screenReader: true });
  await checkDevice();
  expect(Object.keys(readMarks()).sort()).toEqual(['permission.back', 'screen-reader']);
});

it('percebe reinício, instalação por cima e lembrete na barra, sem falar dos de dose', async () => {
  pending = [{ id: 4100, schedule: { at: '2026-12-24T18:00:00' } }, { id: 4300 }];
  await checkDevice();
  expect(texts()).toContain('lembretes de treino marcados: 1, próximo em 24/12 18:00');
  device = facts({ bootAt: 9_000_000, updatedAt: 2000, version: '3.44.0-novo' });
  delivered = [{ id: 4300 }];
  await checkDevice();
  expect(texts()).toEqual(expect.arrayContaining(['o aparelho foi reiniciado', 'instalado por cima: 3.43.0-novo → 3.44.0-novo']));
  expect(readMarks()).not.toHaveProperty('reminder.seen');
  delivered = [{ id: 4101 }];
  await checkDevice();
  expect(Object.keys(readMarks())).toEqual(expect.arrayContaining(['reminder.reboot', 'update', 'reminder.seen']));
  expect(texts().join()).not.toMatch(/dose|4300/);
});

it('reconhece a instalação por cima de uma versão que ainda não guardava o aparelho', async () => {
  device = facts({ installedAt: 1000, updatedAt: 900_000 });
  await checkDevice();
  expect(readMarks()).toHaveProperty('update');
});

it('junta os dois diários pela hora e descreve o aparelho', () => {
  const d: Diagnostics = { device: facts({ channels: [{ id: 'treino-avisos-v2', importance: 0, sound: true, vibration: true }], exits: [{ at: 5000, reason: 'app sem responder', detail: '' }] }), journal: { events: [{ at: 2000, text: 'toque em Pular' }], marks: {} } };
  expect(mergeEvents([{ at: new Date(1000).toISOString(), text: 'a' }, { at: new Date(3000).toISOString(), text: 'b' }], d).map(e => e.text)).toEqual(['a', '[Android] toque em Pular', 'b']);
  const report = deviceReport(d).join('\n');
  expect(report).toMatch(/Canal treino-avisos-v2: BLOQUEADO/);
  expect(report).toMatch(/app sem responder/);
});

it('anota de onde vieram os batimentos e quando saem, sem os valores', () => {
  const w = workout('2026-12-23', 'Supino', [[8, 40]], 'w');
  const at = (x: object) => sampleData({ workouts: [{ ...w, ...x }] });
  const heart = { avg: 131, max: 162, min: 88, n: 40, origin: 'com.mi.health' };
  const [found] = heartChanges(at({}), at({ heart }));
  expect(found).toMatchObject({ mark: 'watch.heart' });
  expect(found!.text).toContain('40 medidas de com.mi.health');
  expect(found!.text).not.toMatch(/131|162|88/);
  expect(heartChanges(at({ heart }), at({ heartOff: true })).map(c => c.mark)).toEqual(['watch.off']);
  expect(heartChanges(at({ heartOff: true }), at({})).map(c => c.mark)).toEqual(['watch.again']);
});

it('toda marca do roteiro é gravada em algum lugar: página ou Android', () => {
  const page = Object.values(import.meta.glob<string>(['../**/*.ts', '../**/*.tsx', '!../**/*.test.*', '!../domain/test-checklist.ts'], { query: '?raw', import: 'default', eager: true })).join('\n');
  // mark('x'), mark(cond ? 'x' : 'y') e { mark: 'x' }
  const known = new Set([...page.matchAll(/\bmark(?:\(|: )[^;\n]*/g)].flatMap(m => [...m[0].matchAll(/'([a-z.-]+)'/g)].map(q => q[1])));
  const dynamic = /^(font\.|screen\.(sobre|historico|estatisticas))/;
  const missing = CHECKLIST.flatMap(c => c.needs).filter(k => !known.has(k) && !dynamic.test(k) && !nativeCore.journalMarks.includes(k));
  expect(missing).toEqual([]);
});
