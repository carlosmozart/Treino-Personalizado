// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest';
import contract from './fixtures/native-bridge.json' with { type: 'json' };
import { useErrorLog } from './error-log';
import { NATIVE_ROUTES, openNativeScreen, RETURN_ACTIONS, startNativeScreens, takeAction, useNativeScreens } from './native-screens';

type Listener = (r: object) => void;
const calls: string[] = [];
let listener: Listener | undefined;
const plugin = {
  routes: vi.fn(async () => ({ routes: ['sobre', 'futura'] })),
  open: vi.fn(async () => { calls.push('open'); }),
  addListener: vi.fn((_: string, cb: Listener) => { listener = cb; })
};
const deps = { flush: async () => { calls.push('flush'); }, adopt: vi.fn(async () => { calls.push('adopt'); }), show: (r: string) => { calls.push(`show ${r}`); } };
const settle = () => new Promise(r => setTimeout(r));

beforeEach(() => {
  calls.length = 0;
  listener = undefined;
  localStorage.clear();
  useNativeScreens.setState({ native: [], action: null });
  useErrorLog.setState({ entries: [], notice: null });
  (globalThis as { Capacitor?: unknown }).Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: { NativeScreens: plugin } };
});

test('os nomes são os do contrato', () => {
  expect([...NATIVE_ROUTES]).toEqual(contract.nativeRoutes);
  expect([...RETURN_ACTIONS]).toEqual(contract.returnActions);
});

test('grava antes de abrir; na volta traz os dados e só então atende o pedido', async () => {
  await startNativeScreens(deps);
  expect(useNativeScreens.getState().native, 'rota desconhecida fica de fora').toEqual(['sobre']);
  expect(await openNativeScreen('sobre', { version: '1' })).toBe(true);
  expect(plugin.open).toHaveBeenCalledWith({ route: 'sobre', input: '{"version":"1"}' });
  listener!({ route: 'sobre', action: 'relatorio' });
  await settle();
  expect(calls).toEqual(['flush', 'open', 'adopt', 'show sobre']);
  expect(useNativeScreens.getState().action).toBe('relatorio');
  takeAction();
  listener!({ route: 'sobre' });
  await settle();
  expect(useNativeScreens.getState().action).toBeNull();
  listener!({ route: 'outra', action: 'relatorio' });
  await settle();
  expect(useNativeScreens.getState().action, 'rota desconhecida não faz nada').toBeNull();
});

test('se não abrir, a rota volta a ser a da página; e o pedido é atendido mesmo se reler falhar', async () => {
  await startNativeScreens(deps);
  plugin.open.mockRejectedValueOnce(new Error('ActivityNotFoundException'));
  expect(await openNativeScreen('sobre', {})).toBe(false);
  expect(useNativeScreens.getState().native).toEqual([]);
  expect(await openNativeScreen('sobre', {})).toBe(false);
  deps.adopt.mockRejectedValueOnce(new Error('banco'));
  listener!({ route: 'sobre', action: 'relatorio' });
  await settle();
  expect(useNativeScreens.getState().action).toBe('relatorio');
  expect(useErrorLog.getState().entries.map(e => e.message)).toEqual(['Tela em Kotlin: ActivityNotFoundException', 'Volta da tela em Kotlin: banco']);
});

test('sem o plugin (navegador, app oficial), nada muda', async () => {
  (globalThis as { Capacitor?: unknown }).Capacitor = undefined;
  await startNativeScreens(deps);
  expect(useNativeScreens.getState().native).toEqual([]);
  expect(await openNativeScreen('sobre', {})).toBe(false);
});
