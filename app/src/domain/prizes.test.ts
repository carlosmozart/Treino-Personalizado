// Y17: presentes do calendário do advento que ficam.
import { describe, expect, it } from 'vitest';
import { defaultLook } from '../data/rpg-looks';
import { grantPrize, hasPrize, prizeDoors, prizesOf, streakHatOn } from './prizes';
import { portraitLook, SANTA_HAT } from './rpg-portrait';
import { sampleData } from './testing';

const NOW = new Date(2026, 11, 5, 9);

describe('presentes do advento', () => {
  it('as portas de presente são os sábados até o dia 24, um presente em cada', () => {
    expect([...prizeDoors(2026)]).toEqual([[5, 'cor-dourada'], [12, 'gorro-natal'], [19, 'enfeite-sequencia']]);
    // 2029 começa num sábado: quatro sábados, só os três primeiros têm presente
    expect([...prizeDoors(2029).keys()]).toEqual([1, 8, 15]);
    for (const year of [2026, 2027, 2028, 2029, 2030]) {
      for (const day of prizeDoors(year).keys()) expect(new Date(year, 11, day).getDay()).toBe(6);
    }
  });

  it('dar o presente guarda nas configurações, uma vez só', () => {
    const once = grantPrize(sampleData(), 'gorro-natal', NOW).data;
    expect(hasPrize(once.settings, 'gorro-natal')).toBe(true);
    const twice = grantPrize(once, 'gorro-natal', NOW);
    expect(twice.data).toBe(once);
    expect(prizesOf(grantPrize(once, 'cor-dourada', NOW).data.settings)).toEqual(['cor-dourada', 'gorro-natal']);
  });

  it('só os presentes conhecidos contam (um backup estranho não inventa presente)', () => {
    expect(prizesOf({ prizes: ['xyz', 'enfeite-sequencia', 'enfeite-sequencia'] })).toEqual(['enfeite-sequencia']);
    expect(prizesOf({ prizes: 'cor-dourada' as unknown as string[] })).toEqual([]);
    expect(prizesOf(undefined)).toEqual([]);
  });

  it('o gorrinho na sequência: com o presente e sem desligar', () => {
    expect(streakHatOn({})).toBe(false);
    expect(streakHatOn({ prizes: ['enfeite-sequencia'] })).toBe(true);
    expect(streakHatOn({ prizes: ['enfeite-sequencia'], streakHat: false })).toBe(false);
  });

  it('o gorro de Natal troca o chapéu da classe pela touca vermelha com barra branca', () => {
    const plain = portraitLook(defaultLook('f'), 'f', 'espadachim');
    const santa = portraitLook({ ...defaultLook('f'), santaHat: true }, 'f', 'espadachim');
    expect(santa.parts.hat).toBe(SANTA_HAT.part);
    expect(santa.colors['hat.1']).toBe('#c62828');
    expect(santa.colors['hat.2']).toBe('#f2f2f2');
    // sem o gorro, fica o chapéu (ou a falta dele) da classe
    expect(plain.colors['hat.1']).not.toBe('#c62828');
  });
});
