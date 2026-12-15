import { expect, it } from 'vitest';
import { searchNames } from './search';

const names = ['Remada Unilateral (Halter)', 'Remada Curvada (Barra)', 'Leg Press Uma Perna', 'Agachamento Búlgaro', 'Rosca Concentrada com Um Braço'];

it('Y44: "um braço", "uma perna", "unipodal" e "unilateral" acham uns aos outros', () => {
  expect(searchNames('remada um braço', names)).toEqual(['Remada Unilateral (Halter)']);
  expect(searchNames('remada single arm', names)).toEqual(['Remada Unilateral (Halter)']);
  expect(searchNames('leg press unilateral', names)).toEqual(['Leg Press Uma Perna']);
  expect(searchNames('leg unipodal', names)).toEqual(['Leg Press Uma Perna']);
  expect(searchNames('rosca unilateral', names)).toEqual(['Rosca Concentrada com Um Braço']);
  expect(searchNames('unilateral', names)).toHaveLength(3);
  expect(searchNames('remada', names)).toHaveLength(2);
});
