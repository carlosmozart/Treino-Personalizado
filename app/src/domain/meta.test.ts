import { expect, test } from 'vitest';
import { backupReminderDue, updateMeta } from './actions';
import { compareVersions, notesToShow, topNotes, type ReleaseNote } from '../data/release-notes';
import { sampleData, workout } from './testing';

const NOW = new Date('2026-10-20T12:00:00Z');

test('lembrete de backup: só com treinos, sem automático e após 14 dias', () => {
  const d = sampleData({ workouts: [workout('2026-10-01', 'Supino', [[10, 40]])] });
  expect(backupReminderDue(d, NOW, false)).toBe(true);
  expect(backupReminderDue(d, NOW, true)).toBe(false);
  expect(backupReminderDue(updateMeta(d, { lastBackupAt: '2026-10-10T00:00:00Z' }).data, NOW, false)).toBe(false);
  expect(backupReminderDue(updateMeta(d, { hintsSeen: { backupReminderOff: true } }).data, NOW, false)).toBe(false);
  expect(backupReminderDue(sampleData(), NOW, false)).toBe(false);
});

test('novidades uma vez por versão (3.0.0-dev = 3.0)', () => {
  expect(notesToShow('2.21.2', '3.0.0')?.map(n => n.version)).toEqual(['3.0.0']);
  expect(notesToShow(undefined, '3.0.0-dev')?.map(n => n.version)).toEqual(['3.0.0']);
  expect(notesToShow('3.0.0-dev', '3.0.1')).toBeNull();
  expect(notesToShow('3.39.1', '3.39.1')).toBeNull();
});

test('Y16: quem pulou versões vê as novidades de todas, da mais nova para a mais antiga', () => {
  expect(notesToShow('3.38.0', '3.39.1')?.map(n => n.version)).toEqual(['3.39.1', '3.39.0']);
  // a 3.39.1 é da mesma série da 3.39.0, mas tem novidades próprias
  expect(notesToShow('3.39.0', '3.39.1')?.map(n => n.version)).toEqual(['3.39.1']);
  expect(compareVersions('3.10.0', '3.9.9')).toBeGreaterThan(0);
  expect(compareVersions('v3.39.0', '3.39.0-dev')).toBe(0);
});

test('Y16: no máximo 5, com o item de cima de cada versão primeiro', () => {
  const n = (version: string, count: number): ReleaseNote => ({ version, date: '2026-11', items: Array.from({ length: count }, (_, i) => `${version}-${i}`) });
  const { notes, hidden } = topNotes([n('3', 4), n('2', 1), n('1', 3)], 5);
  expect(notes.map(x => x.items)).toEqual([['3-0', '3-1'], ['2-0'], ['1-0', '1-1']]);
  expect(hidden).toBe(3);
  expect(topNotes([n('1', 2)], 5)).toEqual({ notes: [n('1', 2)], hidden: 0 });
});
