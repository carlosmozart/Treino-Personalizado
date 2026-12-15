// Y40, Y41 e Y42 no Plano: back-off depois da série principal, séries até a falha e segurar cada
// repetição. Saiu de PlanExerciseRow para não crescer a linha do exercício.
import type { PlanExercise } from '../../domain/model';
import { BACKOFF_DEFAULT, BACKOFF_MAX, BACKOFF_MIN, REP_HOLD_MAX, failurePositions, normalizeFailure } from '../../domain/set-schemes';
import { NumberField } from '../../ui/NumberField';

type FailureChoice = '' | 'last' | 'all' | 'pick';

const SELECT = 'mt-1 h-11 w-full rounded-xl border border-line bg-surface-2 px-2 text-base text-ink';

export function SetSchemeFields({ ex, onChange }: { ex: PlanExercise; onChange: (patch: Partial<PlanExercise>) => void }) {
  const choice: FailureChoice = !ex.toFailure ? '' : ex.toFailure === true ? 'last' : ex.toFailure === 'all' ? 'all' : 'pick';
  const picked = new Set(failurePositions(ex.toFailure, ex.sets));
  const setFailure = (c: FailureChoice) => onChange({
    toFailure: c === 'last' ? true : c === 'all' ? 'all' : c === 'pick' ? (ex.sets > 1 ? [1] : true) : undefined
  });
  const toggle = (n: number) => {
    const next = new Set(picked);
    if (next.has(n)) next.delete(n); else next.add(n);
    // a lista guarda as posições; só a última ou todas viram as opções de cima
    onChange({ toFailure: next.size ? normalizeFailure([...next], ex.sets) ?? undefined : undefined });
  };
  return (
    <div className="mt-3 grid gap-2">
      {ex.sets > 1 && (
        <div className="grid grid-cols-3 gap-2">
          <label className="col-span-3 text-xs font-semibold text-muted">Depois da primeira série
            <select value={ex.backoff ? 'backoff' : ''} aria-label={`Séries depois da primeira de ${ex.name}`}
              onChange={e => onChange({ backoff: e.target.value ? { percent: ex.backoff?.percent ?? BACKOFF_DEFAULT } : undefined })} className={SELECT}>
              <option value="">Iguais à primeira</option>
              <option value="backoff">Mais leves (back-off), numa % da primeira</option>
            </select>
          </label>
          {ex.backoff && (
            <>
              <label className="text-xs font-semibold text-muted">% da primeira
                <NumberField label={`Porcentagem do back-off de ${ex.name}`} value={ex.backoff.percent}
                  onChange={n => onChange({ backoff: { ...ex.backoff!, percent: n } })}
                  onCommit={() => onChange({ backoff: { ...ex.backoff!, percent: Math.round(Math.min(BACKOFF_MAX, Math.max(BACKOFF_MIN, ex.backoff!.percent))) } })}
                  className="mt-1" />
              </label>
              <label className="text-xs font-semibold text-muted">Repetições
                <NumberField label={`Repetições do back-off de ${ex.name}`} value={ex.backoff.reps ?? 0}
                  onChange={n => { const reps = Math.max(0, Math.min(100, Math.round(n))); onChange({ backoff: reps ? { ...ex.backoff!, reps } : { percent: ex.backoff!.percent } }); }}
                  className="mt-1" />
              </label>
              <p className="self-end pb-1 text-xs text-faint">0 = as mesmas. Só a primeira decide quando a carga sobe.</p>
            </>
          )}
        </div>
      )}
      <label className="text-xs font-semibold text-muted">Até a falha
        <select value={choice} aria-label={`Séries até a falha de ${ex.name}`} onChange={e => setFailure(e.target.value as FailureChoice)} className={SELECT}>
          <option value="">Nenhuma série</option>
          <option value="last">A última série</option>
          {ex.sets > 1 && <option value="all">Todas as séries</option>}
          {ex.sets > 1 && <option value="pick">Escolher as séries</option>}
        </select>
      </label>
      {choice === 'pick' && (
        <div role="group" aria-label="Séries até a falha" className="flex flex-wrap gap-2">
          {Array.from({ length: ex.sets }, (_, i) => i + 1).map(n => (
            <button key={n} type="button" aria-pressed={picked.has(n)} aria-label={`Série ${n} até a falha`} onClick={() => toggle(n)}
              className={`h-11 min-w-11 rounded-full px-3 text-sm font-semibold ${picked.has(n) ? 'bg-danger text-white' : 'bg-surface-2'}`}>{n}</button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-3 gap-2">
        <label className="text-xs font-semibold text-muted">Segurar cada rep (s)
          <NumberField label={`Segundos segurando cada repetição de ${ex.name}`} value={ex.repHold ?? 0}
            onChange={n => { const s = Math.max(0, Math.min(REP_HOLD_MAX, Math.round(n))); onChange({ repHold: s || undefined }); }} className="mt-1" />
        </label>
        <p className="col-span-2 self-end pb-1 text-xs text-faint">Para reabilitação e controle: no treino, um guia conta a pausa de cada repetição. 0 = sem.</p>
      </div>
    </div>
  );
}
