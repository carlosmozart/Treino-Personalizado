// Y21: a busca nos ajustes acha cada chave do Perfil.
import { describe, expect, it } from 'vitest';
import { SETTINGS_INDEX, searchSettings } from './settings-index';

const SRC = Object.values(import.meta.glob<string>(['../features/profile/*.tsx', '!../features/profile/*.test.tsx', '!../features/profile/TestReport.tsx'], { query: '?raw', import: 'default', eager: true })).join('\n');

describe('busca nos ajustes', () => {
  it('toda chave do Perfil está no índice', () => {
    const labels = new Set(SETTINGS_INDEX.map(e => e.label));
    const toggles = [...SRC.matchAll(/<Toggle label="([^"]+)"/g), ...SRC.matchAll(/toggle\('\w+', '([^']+)'\)/g)].map(m => m[1]!);
    expect(toggles.length).toBeGreaterThan(20);
    expect(toggles.filter(t => !labels.has(t))).toEqual([]);
  });

  it('cada ajuste tem onde ficar (bloco ou cartão) e nomes únicos', () => {
    for (const e of SETTINGS_INDEX) expect(!!(e.group || e.anchor)).toBe(true);
    expect(new Set(SETTINGS_INDEX.map(e => e.label)).size).toBe(SETTINGS_INDEX.length);
  });

  it('acha por outras palavras, sem acento, e o que bate no nome vem primeiro', () => {
    expect(searchSettings('tela')[0]!.label).toBe('Manter a tela ligada no treino');
    expect(searchSettings('ESCURO').map(e => e.label)).toContain('Tema');
    expect(searchSettings('vibracao').map(e => e.label)).toContain('Vibrar no fim do descanso');
    expect(searchSettings('celular novo').map(e => e.label)).toEqual(expect.arrayContaining(['Fazer backup', 'Restaurar backup']));
    // o calendário do advento não é uma chave: a busca leva aos temas de época, que o ligam
    expect(searchSettings('calendario')[0]!.label).toBe('Temas de época');
    expect(searchSettings('advento').map(e => e.label)).toContain('Temas de época');
    expect(searchSettings('xyzzy')).toEqual([]);
    expect(searchSettings('   ')).toEqual([]);
  });
});
