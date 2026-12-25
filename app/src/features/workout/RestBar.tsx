import { useEffect } from 'react';
import { useNow } from '../../hooks/use-now';
import { useAppStore } from '../../store';
import { formatClock } from '../../ui/format';
import { logEvent } from '../../platform/event-log';
import { restAlert, useRestStore } from './rest-store';
import { restAlarm } from './rest-alarm-instance';
import { ProgressRing } from '../../ui/ProgressRing';
import { BOTTOM_BAR } from '../../ui/bottom-bar';

/** Y38: até quando o "+0:23" continua contando depois do fim do descanso. */
const MAX_OVER_SECONDS = 600;

/**
 * Descanso acima da barra inferior (O18): não toma 1/4 da tela. `role="timer"` não é lido a cada
 * segundo pelo leitor de tela; o fim do descanso é avisado uma vez.
 */
export function RestBar() {
  const endsAt = useRestStore(s => s.endsAt);
  const total = useRestStore(s => s.total);
  const add = useRestStore(s => s.add);
  const finish = useRestStore(s => s.finish);
  const pausedLeft = useRestStore(s => s.pausedLeft);
  const overSince = useRestStore(s => s.overSince);
  const dismissOver = useRestStore(s => s.dismissOver);
  const now = useNow(250, endsAt !== null || overSince !== null);
  const remaining = endsAt === null ? 0 : Math.ceil((endsAt - now) / 1000);

  useEffect(() => {
    if (endsAt === null || remaining > 0) return;
    const settings = useAppStore.getState().data?.settings;
    // com o alarme do Android agendado na hora certa, ele já toca: a página só vibra
    const native = restAlarm.handledNatively(endsAt);
    logEvent(`fim do descanso na tela: ${native ? 'o Android toca, a página só vibra' : 'a página toca'}`);
    restAlert({ sound: !native && (settings?.restSound ?? true), vibrate: settings?.restVibrate ?? true });
    finish(true);
  }, [endsAt, remaining, finish]);

  // Y38: depois do fim, conta o que passou além do descanso (até 10 minutos)
  const over = overSince === null ? null : Math.floor((now - overSince) / 1000);
  useEffect(() => { if (over !== null && over >= MAX_OVER_SECONDS) dismissOver(); }, [over, dismissOver]);

  if (endsAt === null && pausedLeft !== null) {
    return (
      <div role="timer" aria-label="Descanso pausado" className={BOTTOM_BAR}>
        <div className="mx-auto flex max-w-xl items-center gap-2 rounded-2xl border border-line bg-surface-2 px-4 py-2 shadow-xl">
          <p className="flex-1 text-sm font-semibold text-muted">Descanso pausado · {formatClock(Math.ceil(pausedLeft / 1000))}</p>
        </div>
      </div>
    );
  }
  if (endsAt === null && over !== null && over < MAX_OVER_SECONDS) {
    return (
      <div role="timer" aria-label="Tempo além do descanso" className={BOTTOM_BAR}>
        <div className="mx-auto flex max-w-xl items-center gap-2 rounded-2xl border border-line bg-surface-2 py-1.5 pl-4 pr-1 shadow-xl">
          <p className="min-w-0 flex-1 text-sm font-semibold"><span role="alert" className="text-success">Pronto</span> <span className="text-muted">· descanso passou</span> <span className="tabular-nums text-warning">+{formatClock(over)}</span></p>
          <button type="button" onClick={dismissOver} aria-label="Parar de contar" className="h-11 rounded-xl px-3 font-bold text-muted">Ok</button>
        </div>
      </div>
    );
  }
  if (endsAt === null) return null;
  const pct = total ? Math.min(100, Math.max(0, (remaining / total) * 100)) : 0;
  return (
    <div role="timer" aria-label="Descanso" className={BOTTOM_BAR}>
      <div className="mx-auto flex max-w-xl items-center gap-2 rounded-2xl border border-line bg-surface-2 py-1.5 pl-2 pr-1.5 shadow-xl">
        {/* anel que esvazia: dá para ver de longe quanto falta */}
        <ProgressRing fraction={pct / 100} label={formatClock(remaining)} size={60} tone={remaining <= 3 ? 'warning' : 'primary'} />
        {/* KT09: sem espaço (tela estreita ou texto ampliado), os botões descem para a segunda linha */}
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-x-1">
          <p className="min-w-min flex-1 text-sm font-semibold text-muted">Descanso</p>
          <div className="flex flex-auto justify-end gap-1">
            <button type="button" onClick={() => add(-15)} aria-label="−15 segundos" className="h-11 min-w-11 flex-auto rounded-xl px-1 font-bold text-muted">−15</button>
            <button type="button" onClick={() => add(15)} aria-label="+15 segundos" className="h-11 min-w-11 flex-auto rounded-xl px-1 font-bold text-muted">+15</button>
            <button type="button" onClick={() => finish()} className="h-11 flex-auto rounded-xl bg-page px-2 font-bold">Pular</button>
          </div>
        </div>
      </div>
    </div>
  );
}
