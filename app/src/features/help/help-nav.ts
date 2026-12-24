// Ajuda: levar a pessoa até a função ("Ir até lá") e destacar onde ela está na tela.
import { useUiStore, type ProgressView, type Tab } from '../../store/ui-store';

export interface HelpTarget {
  tab: Tab;
  /** Vista do Progresso a abrir. */
  view?: ProgressView;
  /** Valor do atributo data-help do elemento a destacar. */
  anchor?: string;
}

const FLASH = 'help-flash';
const FLASH_MS = 2600;
const WAIT_MS = 2500;

/** O elemento marcado com data-help, quando está na tela. */
export const helpAnchor = (anchor: string): HTMLElement | null =>
  document.querySelector<HTMLElement>(`[data-help="${CSS.escape(anchor)}"]`);

/** Espera o elemento aparecer (as abas Plano, Progresso e Perfil baixam na hora em que abrem). */
export function waitForAnchor(anchor: string, timeout = WAIT_MS): Promise<HTMLElement | null> {
  return new Promise(resolve => {
    const start = Date.now();
    const look = () => {
      const el = helpAnchor(anchor);
      if (el || Date.now() - start > timeout) resolve(el);
      else setTimeout(look, 50);
    };
    look();
  });
}

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Y21: destaca o primeiro dos seletores que estiver na tela. Nos primeiros `exactMs`, só os
 * `exact` primeiros valem (a linha do ajuste aparece um instante depois de o bloco abrir).
 */
export function flashFirst(selectors: readonly string[], { exact = selectors.length, exactMs = 0, timeout = WAIT_MS } = {}): Promise<boolean> {
  return new Promise(resolve => {
    const start = Date.now();
    const look = () => {
      const pool = Date.now() - start < exactMs ? selectors.slice(0, exact) : selectors;
      const el = pool.map(s => document.querySelector<HTMLElement>(s)).find(Boolean);
      if (el) { flashElement(el); resolve(true); }
      else if (Date.now() - start > timeout) resolve(false);
      else setTimeout(look, 50);
    };
    look();
  });
}

/** Rola até o elemento e o contorna por alguns segundos. */
export async function flashAnchor(anchor: string): Promise<boolean> {
  const el = await waitForAnchor(anchor);
  if (!el) return false;
  flashElement(el);
  return true;
}

function flashElement(el: HTMLElement) {
  // cartão mais alto que a tela: pelo começo, senão o título fica fora
  el.scrollIntoView({ block: el.offsetHeight > window.innerHeight * 0.8 ? 'start' : 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
  el.classList.remove(FLASH);
  void el.offsetWidth; // reinicia a animação se já estava destacado
  el.classList.add(FLASH);
  setTimeout(() => el.classList.remove(FLASH), FLASH_MS);
}

/** Vai até a função: troca de aba (e de vista no Progresso) e destaca o lugar. */
export function goToHelp(target: HelpTarget): Promise<boolean> {
  const ui = useUiStore.getState();
  if (target.view) useUiStore.setState({ progressView: target.view });
  ui.setTab(target.tab);
  if (target.tab === 'inicio' || !target.anchor) window.scrollTo({ top: 0 });
  return target.anchor ? flashAnchor(target.anchor) : Promise.resolve(true);
}

/**
 * Fecha um painel e só depois navega: fechar pela interface volta uma entrada do histórico
 * (o voltar do Android), e trocar de aba antes disso faria essa volta desfazer a troca.
 */
export function afterSheetCloses(fn: () => void, win: Pick<Window, 'addEventListener' | 'removeEventListener'> = window) {
  let done = false;
  const run = () => {
    if (done) return;
    done = true;
    win.removeEventListener('popstate', run);
    fn();
  };
  win.addEventListener('popstate', run);
  setTimeout(run, 400);
}
