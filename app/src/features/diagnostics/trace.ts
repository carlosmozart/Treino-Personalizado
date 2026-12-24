// Acompanha o app inteiro para o diário do relatório: descanso, relógio, cópias, atualização, telas e
// lentidão. Só observa: um erro aqui nunca pode atrapalhar o treino. Sem cargas, nomes nem valores de saúde.
import type { AppData, Workout } from '../../domain/model';
import { useAutoBackupStatus } from '../../platform/auto-backup-status';
import { useUpdate } from '../../platform/app-update';
import { androidFontScale, checkDevice, watchReminders } from '../../platform/diagnostics';
import { useErrorLog } from '../../platform/error-log';
import { logEvent, mark } from '../../platform/event-log';
import { findCuts } from '../../platform/layout-probe';
import { useAppStore } from '../../store';
import { useUiStore } from '../../store/ui-store';
import { useWatch } from '../watch/watch-store';
import { useRestStore } from '../workout/rest-store';

const safe = <A extends unknown[]>(fn: (...a: A) => void) => (...a: A) => { try { fn(...a); } catch { /* só observa */ } };
const seconds = (ms: number) => Math.round(ms / 1000);

function traceRest() {
  useRestStore.subscribe(safe((s, p) => {
    if (s.endsAt === p.endsAt && s.pausedLeft === p.pausedLeft) return;
    if (s.pausedLeft !== null && p.pausedLeft === null) logEvent('descanso pausado na tela');
    else if (p.pausedLeft !== null && s.endsAt !== null) logEvent('descanso retomado na tela');
    else if (p.endsAt === null && s.endsAt !== null) logEvent(`descanso na tela: ${seconds(s.endsAt - Date.now())} s`);
    else if (p.endsAt !== null && s.endsAt !== null) logEvent(`descanso na tela mudou ${s.endsAt > p.endsAt ? '+' : '−'}${Math.abs(seconds(s.endsAt - p.endsAt))} s`);
    else if (p.endsAt !== null) logEvent(s.ended?.seq === p.ended?.seq ? 'descanso parado na tela' : s.overSince !== null ? 'descanso acabou na tela' : 'descanso pulado');
  }));
}

/** O que mudou nos batimentos dos treinos: de onde vieram e se a pessoa os tirou. */
export function heartChanges(before: AppData, after: AppData): { text: string; mark: string }[] {
  if (before.workouts === after.workouts) return [];
  const old = new Map(before.workouts.map(w => [w.id, w]));
  const out: { text: string; mark: string }[] = [];
  for (const w of after.workouts) {
    const was: Workout | undefined = old.get(w.id);
    if (!was || was === w) continue;
    const when = `treino de ${w.date}`;
    if (w.heart && w.heart !== was.heart) out.push({ text: `batimentos no ${when}: ${w.heart.n} medidas de ${w.heart.origin ?? 'origem desconhecida'}, ${w.heart.watchMin ? `sessão do relógio de ${w.heart.watchMin} min` : 'pelo horário do app'} (treino de ${w.durationMin ?? '?'} min)`, mark: 'watch.heart' });
    if (w.heartOff && !was.heartOff) out.push({ text: `batimentos tirados do ${when}`, mark: 'watch.off' });
    if (!w.heartOff && was.heartOff) out.push({ text: `voltar a buscar os batimentos do ${when}`, mark: 'watch.again' });
  }
  return out;
}

function traceWatch() {
  let last = '';
  useWatch.subscribe(safe((s, p) => {
    if (!p.busy || s.busy || s.status === null) return;
    const from = [...new Set(s.exercises.map(e => e.origin))].join(', ');
    const text = `relógio: ${s.status}, permissões ${s.granted.join(' ') || 'nenhuma'}, sono ${s.night ? 'chegou' : 'não'}, passos ${s.steps ? 'chegaram' : 'não'}, atividades ${s.exercises.length}${from ? ` (${from})` : ''}, batimentos em 24 h ${s.heart24h?.count ? 'chegaram' : 'não'}${s.errors.length ? `; ERROS: ${s.errors.join(' / ')}` : ''}`;
    if (text !== last) logEvent(text);
    last = text;
  }));
  useAppStore.subscribe(safe((s, p) => {
    if (!s.data || !p.data) return;
    // muitos de uma vez é um backup restaurado, não o relógio
    const found = heartChanges(p.data, s.data);
    if (found.length <= 10) for (const c of found) { logEvent(c.text); mark(c.mark); }
  }));
}

function traceFiles() {
  useAutoBackupStatus.subscribe(safe((s, p) => {
    if (s.savedAt !== p.savedAt && s.savedAt) { logEvent(`cópia automática gravada ${s.place === 'downloads' ? 'em Downloads' : 'dentro do app'}`); mark(s.place === 'downloads' ? 'copy.downloads' : 'copy.app'); }
    if (s.error && s.error !== p.error) logEvent(`FALHA na cópia automática: ${s.error}`);
  }));
  useUpdate.subscribe(safe((s, p) => { if (s.phase !== p.phase) logEvent(`atualização: ${s.phase}${s.phase === 'failed' ? ` (${s.status})` : ''}`); }));
}

/** O texto da página está ampliado pelo Android? O WebView aumenta as letras sem mudar o tamanho pedido. */
export function systemTextZoom(doc = document): number {
  const probe = doc.createElement('span');
  probe.style.cssText = 'position:absolute;visibility:hidden;font-size:100px;line-height:normal';
  probe.textContent = 'x';
  doc.body.append(probe);
  const size = parseFloat(getComputedStyle(probe).fontSize) || 100;
  probe.remove();
  return Math.round(size) / 100;
}

function traceScreens() {
  const seen = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const look = safe(() => {
    if (document.visibilityState !== 'visible' || useAppStore.getState().status !== 'ready') return;
    const { tab } = useUiStore.getState();
    const session = tab === 'treino' && !!useAppStore.getState().session;
    const zoom = systemTextZoom(), app = Math.round((parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16 * 100);
    if (Math.max(zoom, androidFontScale()) > 1.05) { mark(`font.${tab}`); if (session) mark('font.session'); }
    const key = `${tab}${session ? ' (em treino)' : ''}, ${window.innerWidth} px, fonte do Android ${Math.round(androidFontScale() * 100)}% (na página, ${Math.round(zoom * 100)}%), do app ${app}%`;
    if (seen.has(key)) return;
    seen.add(key);
    const cuts = findCuts(document.getElementById('root') ?? document.body, window.innerWidth);
    logEvent(`tela ${key}: ${cuts.length ? `CORTES ${cuts.join(' / ')}` : 'nada passa da borda'}`);
  });
  const later = () => { clearTimeout(timer); timer = setTimeout(look, 1200); };
  useUiStore.subscribe((s, p) => { if (s.tab !== p.tab) later(); });
  useAppStore.subscribe((s, p) => { if (s.status !== p.status || !s.session !== !p.session) later(); });
  window.addEventListener('resize', later);
  document.addEventListener('visibilitychange', later);
  later();
}

const SLOW_MS = 300;
function traceSlowness() {
  if (typeof PerformanceObserver === 'undefined' || !PerformanceObserver.supportedEntryTypes?.includes('longtask')) return;
  const worst = new Map<string, number>();
  new PerformanceObserver(safe(list => {
    for (const e of list.getEntries()) {
      // na mesma tela, só anota se piorou bastante
      const { tab } = useUiStore.getState();
      if (e.duration < SLOW_MS || e.duration < (worst.get(tab) ?? 0) * 1.5) continue;
      worst.set(tab, e.duration);
      logEvent(`tela travada por ${Math.round(e.duration)} ms em ${tab}`);
    }
  })).observe({ type: 'longtask', buffered: true });
}

export function startTrace() {
  const starts = [traceRest, traceWatch, traceFiles, traceScreens, traceSlowness, watchReminders];
  for (const start of starts) safe(start)();
  useErrorLog.subscribe(safe((s, p) => { const e = s.entries.at(-1); if (s.entries !== p.entries && e) logEvent(`ERRO em ${useUiStore.getState().tab}: ${e.message}`); }));
  const device = () => { checkDevice().catch(e => logEvent(`não deu para ler o aparelho: ${e instanceof Error ? e.message : String(e)}`)); };
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', safe(() => {
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
    if (hiddenAt && Date.now() - hiddenAt >= 20_000) logEvent(`voltou ao app depois de ${seconds(Date.now() - hiddenAt)} s fora`);
    device();
  }));
  window.addEventListener('offline', () => logEvent('sem internet'));
  window.addEventListener('online', () => logEvent('internet voltou'));
  device();
}
