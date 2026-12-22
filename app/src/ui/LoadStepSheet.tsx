import { useState } from 'react';
import { loadStep, MAX_STEP, STEP_OPTIONS } from '../domain/load-step';
import { setLoadStep } from '../domain/load-step-save';
import type { PlanExercise } from '../domain/model';
import { ownedLoads } from '../domain/stack';
import { useAppStore } from '../store';
import { formatNumber } from './format';
import { NumberField } from './NumberField';
import { Sheet } from './Sheet';

interface Props { name: string; plan?: Pick<PlanExercise, 'increment' | 'stack'> | null | undefined }

/** Y63: de quanto em quanto a carga deste exercício sobe; serve ao Plano e ao treino. */
export function LoadStepSheet({ open, onClose, ...props }: Props & { open: boolean; onClose: () => void }) {
  return <Sheet title="De quanto em quanto sobe" open={open} onClose={onClose}><Body {...props} /></Sheet>;
}

function Body({ name, plan }: Props) {
  const settings = useAppStore(s => s.data?.settings);
  const run = useAppStore(s => s.run);
  const step = settings ? loadStep(name, plan, settings) : undefined;
  const [other, setOther] = useState(step !== undefined && !(STEP_OPTIONS as readonly number[]).includes(step));
  if (!settings) return null;
  const save = (n: number | null) => run((d, now) => setLoadStep(d, name, n, now));
  const owned = ownedLoads(name, plan?.stack, settings.dumbbells);
  const chip = (label: string, on: boolean, onClick: () => void, extra = '') => (
    <button key={label} type="button" role="radio" aria-checked={on} onClick={onClick}
      className={`h-11 rounded-xl px-2 font-bold tabular-nums ${on ? 'bg-primary text-white' : 'bg-surface-2 text-muted'} ${extra}`}>{label}</button>
  );
  return (
    <div className="px-1 pb-3">
      <p className="text-sm text-muted">Vale para {name} em todos os planos: nos botões de carga do treino e na próxima vez que o app sugerir subir.</p>
      <div role="radiogroup" aria-label={`De quanto em quanto sobe a carga de ${name}`} className="mt-3 grid grid-cols-3 gap-2">
        {chip('Auto', !other && step === undefined, () => { setOther(false); save(null); })}
        {STEP_OPTIONS.map(n => chip(`${formatNumber(n)} kg`, !other && step === n, () => { setOther(false); save(n); }))}
        {chip('Outro', other, () => setOther(true), 'col-span-3')}
      </div>
      {other ? (
        <label className="mt-3 block text-xs font-semibold text-muted">Outro valor, em kg (até {MAX_STEP})
          <NumberField label={`Outro valor para ${name}, em kg`} decimal value={step ?? 0} onChange={n => { if (n > 0 && n <= MAX_STEP) save(n); }} className="mt-1" />
        </label>
      ) : step === undefined && <p className="mt-3 text-sm text-muted">Auto: sobe 1 kg em cargas abaixo de 20 kg e 2,5 kg a partir daí.</p>}
      {owned && (
        <p className="mt-3 rounded-xl bg-surface-2 p-3 text-sm">
          {owned.kind === 'pilha' ? 'Este exercício tem a pilha da máquina no plano: a carga anda pelos pinos dela, não por este valor.' : 'Você informou os seus halteres no Perfil: a carga anda por eles, não por este valor.'}
        </p>
      )}
    </div>
  );
}
