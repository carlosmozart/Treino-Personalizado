import { useRef, useState } from 'react';
import { addPlan } from '../../domain/actions';
import { toDateKey } from '../../domain/dates';
import { newId } from '../../domain/ids';
import { DAY_FULL_NAMES, MAX_EXERCISES_PER_DAY, type Plan } from '../../domain/model';
import { exportPlan, readPlanFile, uniquePlanName } from '../../domain/plan-share';
import { mergePlan, type MergeDay } from '../../domain/plan-merge';
import { editPlan } from '../../domain/plan-edit';
import { plural } from '../../ui/format';
import { PlanPdfAction } from './PlanPdfAction';
import { saveBackupFile } from '../../platform/backup-file';
import { useAppStore } from '../../store';
import { Icon } from '../../ui/Icon';
import { Sheet, SheetAction } from '../../ui/Sheet';

const fileName = (name: string) =>
  `plano-${name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'treino'}.json`;

const mergeLine = (r: MergeDay) => `${DAY_FULL_NAMES[r.day]} ${r.filled ? `recebeu o treino (${plural(r.added, 'exercício', 'exercícios')})` : `${r.added ? `+${plural(r.added, 'exercício', 'exercícios')}` : 'sem novos'}${r.skipped ? `, ${r.skipped} já ${r.skipped === 1 ? 'estava' : 'estavam'} ou não ${r.skipped === 1 ? 'coube' : 'couberam'}` : ''}`}`;

/** M23: compartilhar o plano por arquivo (sem dados pessoais) e importar o plano de outra pessoa. */
export function PlanFileActions({ plan, onDone }: { plan?: Plan | undefined; onDone: () => void }) {
  const run = useAppStore(s => s.run);
  const input = useRef<HTMLInputElement>(null);
  const [sharing, setSharing] = useState(false);
  const [withLoads, setWithLoads] = useState(false);
  const [message, setMessage] = useState('');
  // M23: o plano lido do arquivo, esperando a escolha: plano novo ou juntar ao atual
  const [incoming, setIncoming] = useState<Plan | null>(null);
  const active = useAppStore(s => (s.data?.activePlanId ? s.data.plans[s.data.activePlanId] : undefined));

  const share = async () => {
    if (!plan) return;
    try {
      const r = await saveBackupFile(fileName(plan.name), JSON.stringify(exportPlan(plan, withLoads), null, 2));
      setMessage(r === 'saved' ? 'Arquivo do plano salvo. Mande para quem quiser: a pessoa importa em Plano → Planos.' : '');
    } catch { setMessage('Não deu para salvar o arquivo.'); }
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    const r = readPlanFile(text, toDateKey(new Date()), prefix => newId(prefix));
    if ('error' in r) { setMessage(r.error); return; }
    if (!active) { asNew(r.plan); return; }
    setIncoming(r.plan);
  };

  const plans = useAppStore(s => s.data?.plans);
  const asNew = (file: Plan) => {
    const p = { ...file, name: uniquePlanName(file.name, Object.values(plans ?? {}).map(x => x.name)) };
    setIncoming(null);
    run((d, now) => addPlan(d, p, now));
    setMessage(`Plano “${p.name}” importado e ativado.`);
    onDone();
  };

  const merge = (p: Plan) => {
    if (!active) return;
    const { report } = mergePlan(active, p);
    setIncoming(null);
    run((d, now) => editPlan(d, active.id, cur => mergePlan(cur, p).plan, now));
    setMessage(report.length ? `Juntado ao “${active.name}”: ${report.map(mergeLine).join('; ')}.` : `Nada novo: o “${active.name}” já tem todos esses exercícios.`);
  };

  return (
    <>
      {plan && (
        <SheetAction onClick={() => { setMessage(''); setSharing(true); }}><Icon name="mais" /> Compartilhar este plano (arquivo)</SheetAction>
      )}
      {plan && <PlanPdfAction plan={plan} onMessage={setMessage} />}
      <SheetAction onClick={() => input.current?.click()}><Icon name="mais" /> Importar plano de um arquivo</SheetAction>
      <input ref={input} type="file" accept="application/json,.json" hidden aria-label="Arquivo do plano"
        onChange={e => { void importFile(e.target.files?.[0]); e.target.value = ''; }} />
      {message && !sharing && <p role="status" className="px-3 pb-2 text-sm text-muted">{message}</p>}
      <Sheet title="Importar plano" open={!!incoming} onClose={() => setIncoming(null)}>
        {incoming && (
          <div className="space-y-3 px-1 pb-3">
            <p className="text-sm text-muted">
              “{incoming.name}”: {plural(Object.values(incoming.days).filter(d => d.exercises.length).length, 'treino', 'treinos')},{' '}
              {plural(Object.values(incoming.days).reduce((n, d) => n + d.exercises.length, 0), 'exercício', 'exercícios')}.
            </p>
            <button type="button" onClick={() => asNew(incoming)} className="h-12 w-full rounded-xl bg-primary text-base font-bold text-white">Como um plano novo (fica ativo)</button>
            {active && (
              <>
                <button type="button" onClick={() => merge(incoming)} className="h-12 w-full rounded-xl bg-surface-2 text-base font-semibold">Juntar ao plano atual (“{active.name}”)</button>
                <p className="text-sm text-muted">Juntando, os treinos do arquivo entram nos dias vazios; nos dias que já têm treino, os exercícios que faltam vão para o fim (sem repetir e até {MAX_EXERCISES_PER_DAY} por dia).</p>
              </>
            )}
          </div>
        )}
      </Sheet>
      <Sheet title="Compartilhar o plano" open={sharing} onClose={() => setSharing(false)}>
        <div className="space-y-3 px-1 pb-3">
          <p className="text-sm text-muted">
            Vai só o plano: treinos, exercícios, séries e repetições. Nada do seu histórico, peso ou perfil.
          </p>
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" checked={withLoads} onChange={e => setWithLoads(e.target.checked)} className="size-5 accent-[var(--color-primary)]" />
            <span className="text-sm font-semibold">Incluir as cargas (para quem treina com você ou para o seu personal)</span>
          </label>
          <button type="button" onClick={() => void share()} className="h-12 w-full rounded-xl bg-primary text-base font-bold text-white">Salvar o arquivo do plano</button>
          {message && <p role="status" className="text-sm text-muted">{message}</p>}
        </div>
      </Sheet>
    </>
  );
}
