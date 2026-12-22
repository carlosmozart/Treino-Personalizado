// Y64: com "Ler do relógio" ligado, lembra de iniciar o treino no relógio também: é ele que grava os
// batimentos. Aparece uma vez por treino, até a resposta.
import { updateSettings } from '../../domain/actions';
import type { ActiveSession } from '../../domain/session';
import { healthConnectExists } from '../../platform/health-connect';
import { useAppStore } from '../../store';
import { Icon } from '../../ui/Icon';

export function WatchNotice({ session }: { session: ActiveSession }) {
  const watch = useAppStore(s => s.data?.settings.watch);
  const run = useAppStore(s => s.run);
  const update = useAppStore(s => s.updateSession);
  if (!watch?.read || watch.remind === false || session.watchReminded || session.backdated || !healthConnectExists()) return null;
  const done = () => update(s => ({ ...s, watchReminded: true }));
  return (
    <section aria-label="Lembrete do relógio" className="mt-3 rounded-2xl border border-line bg-surface p-4">
      <h2 className="flex items-center gap-2 font-bold"><Icon name="relogio" className="size-5 text-muted" />Inicie o treino no relógio também</h2>
      <p className="mt-1 text-sm text-muted">Assim ele mede os batimentos do treino inteiro. Ao concluir aqui, encerre lá também.</p>
      <div className="mt-2 flex items-center gap-2">
        <button type="button" onClick={done} className="h-11 rounded-xl bg-primary px-4 font-bold text-white">Já iniciei</button>
        <button type="button" onClick={done} className="h-11 rounded-xl px-3 font-semibold text-muted">Hoje não</button>
      </div>
      <button type="button" onClick={() => run((d, now) => updateSettings(d, { watch: { ...d.settings.watch, remind: false } }, now))}
        className="mt-1 h-11 text-xs font-semibold text-muted">Não lembrar mais</button>
    </section>
  );
}
