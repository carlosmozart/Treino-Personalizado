// KT16: as telas que já existem em Kotlin (Compose), abertas por cima da página. A página continua dona das
// abas, do treino aberto e dos avisos; a tela em Kotlin grava pelo mesmo banco e, na volta, a página busca o que
// mudou. Rota sem tela em Kotlin, ou que falhou neste aparelho, fica com a da página.
import { create } from 'zustand';
import { useErrorLog } from './error-log';
import { logEvent, mark } from './event-log';
import { isAndroid } from './platform';

/** Rotas que podem ter destino em Kotlin (NativeRoute, no Kotlin). */
export const NATIVE_ROUTES = ['sobre', 'historico', 'estatisticas'] as const;
export type NativeRoute = (typeof NATIVE_ROUTES)[number];
/** O que a tela em Kotlin pede para a página fazer na volta (ReturnAction, no Kotlin). */
export const RETURN_ACTIONS = ['relatorio'] as const;
export type ReturnAction = (typeof RETURN_ACTIONS)[number];

/** A aparência de agora, para a tela em Kotlin abrir igual. */
export interface Look { theme: 'system' | 'light' | 'dark'; season: 'halloween' | 'natal' | null; accent: string; textPercent: number }

interface Returned { route?: string; action?: string }
interface NativeScreensPlugin {
  routes(): Promise<{ routes: string[] }>;
  open(o: { route: string; input: string }): Promise<void>;
  addListener(event: 'returned', cb: (r: Returned) => void): Promise<unknown> | unknown;
}

function plugin(): NativeScreensPlugin | null {
  if (!isAndroid()) return null;
  return (globalThis as { Capacitor?: { Plugins?: { NativeScreens?: NativeScreensPlugin } } }).Capacitor?.Plugins?.NativeScreens ?? null;
}

interface ScreensState {
  /** As rotas que abrem em Kotlin neste aparelho, nesta versão. */
  native: readonly NativeRoute[];
  /** Pedido da última tela em Kotlin, à espera de quem o atende. */
  action: ReturnAction | null;
}
export const useNativeScreens = create<ScreensState>(() => ({ native: [], action: null }));

const known = <T extends string>(list: readonly T[], v: unknown): v is T => list.includes(v as T);

export interface ScreensDeps {
  /** Grava o que estiver pendente: a tela em Kotlin lê do banco. */
  flush(): Promise<void>;
  /** Traz o que ela gravou. */
  adopt(): Promise<void>;
  /** Leva até onde a rota mora na página. */
  show(route: NativeRoute): void;
}
let deps: ScreensDeps | null = null;

/** Uma vez, com os dados abertos. */
export async function startNativeScreens(d: ScreensDeps): Promise<void> {
  deps = d;
  const p = plugin();
  if (!p) return;
  // a volta fica guardada no Android até alguém ouvir: vale também se a página recarregou no meio
  await p.addListener('returned', r => { void back(r); });
  const { routes } = await p.routes();
  useNativeScreens.setState({ native: NATIVE_ROUTES.filter(r => routes.includes(r)) });
}

async function back({ route, action }: Returned) {
  if (!known(NATIVE_ROUTES, route)) return;
  logEvent(`voltou da tela em Kotlin: ${route}${action ? `, pedindo ${action}` : ''}`);
  mark(`screen.${route}`);
  try { await deps?.adopt(); } catch (e) { useErrorLog.getState().report(e, 'Volta da tela em Kotlin'); }
  if (!known(RETURN_ACTIONS, action)) return;
  deps?.show(route);
  useNativeScreens.setState({ action });
}

/** Abre a rota em Kotlin. Falso: não abriu, e ela passa a ser a da página até reabrir o app. */
export async function openNativeScreen(route: NativeRoute, input: object): Promise<boolean> {
  const p = plugin();
  if (!p || !useNativeScreens.getState().native.includes(route)) return false;
  try {
    await deps?.flush();
    await p.open({ route, input: JSON.stringify(input) });
    logEvent(`tela em Kotlin aberta: ${route}`);
    return true;
  } catch (e) {
    useNativeScreens.setState(s => ({ native: s.native.filter(r => r !== route) }));
    useErrorLog.getState().report(e, 'Tela em Kotlin');
    return false;
  }
}

/** Quem atende um pedido o tira da espera. */
export const takeAction = () => useNativeScreens.setState({ action: null });
