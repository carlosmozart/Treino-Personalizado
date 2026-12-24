import { useEffect, useState } from 'react';
import { effortLabel, RIR_VALUES, RPE_VALUES, SET_NOTE_MAX, type SessionSet } from '../../domain/session';
import { loadText, setText } from '../../domain/load';
import type { SetTechnique } from '../../domain/model';
import { Icon } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';

/** M49: marca da série e o nome. */
export const TECHNIQUE_MARK: Record<SetTechnique, string> = { drop: 'D', restpause: 'RP' };

export const TECHNIQUE_NAME: Record<SetTechnique, string> = { drop: 'drop-set', restpause: 'rest-pause' };
const TECHNIQUE_HINT: Record<SetTechnique, string> = { drop: 'carga menor logo depois da anterior, sem descanso', restpause: 'a mesma carga depois de 15 s' };

/**
 * V2: menu da série, aberto pelo número: até a falha (S5, só nas de trabalho) e uma nota curta, com a
 * mesma série da última vez para lembrar.
 */
export function SetMenu({ open, exName, index, set, prev, unit, restText, onClose, onFailure, onNote, onRest, canTechnique, onTechnique, effortScale, onEffort }: {
  open: boolean; exName: string; index: number; set: SessionSet | undefined; prev: { reps: number; weight: number } | undefined; unit: string;
  /** T17: o descanso depois desta série, para o botão (null = sem descanso aqui, como no cardio). */
  restText: string | null;
  onClose: () => void; onFailure: () => void; onNote: (note: string) => void; onRest: () => void;
  /** M49: drop-set e rest-pause só depois de uma série de trabalho. */
  canTechnique: boolean; onTechnique: (t: SetTechnique) => void;
  /** M22: escala do esforço (ausente = não anotar). */
  effortScale: 'rir' | 'rpe' | undefined; onEffort: (rpe: number | null) => void;
}) {
  const [note, setNote] = useState('');
  useEffect(() => { if (open) setNote(set?.note ?? ''); }, [open, set?.note]);
  if (!set) return null;
  const work = set.kind === 'work';
  return (
    <Sheet title={`${exName} · série ${index + 1}${work ? '' : ' (aquecimento)'}`} open={open} onClose={onClose}>
      <div className="space-y-3 px-1 pb-3">
        {prev && <p className="text-sm text-muted">Última vez: {unit === 'Seg' ? setText({ name: exName, mode: 'time' }, prev) : `${loadText(exName, prev.weight)} × ${prev.reps} reps`}</p>}
        {work && (
          <button type="button" onClick={() => { onFailure(); onClose(); }} aria-pressed={!!set.failure}
            className={`flex h-12 w-full items-center gap-3 rounded-xl px-3 text-left font-semibold ${set.failure ? 'bg-danger/15 text-danger' : 'bg-surface-2'}`}>
            <span className="flex size-7 items-center justify-center rounded-md bg-danger/15 text-sm font-black text-danger">F</span>
            {set.failure ? 'Desmarcar "até a falha"' : 'Marcar como até a falha'}
          </button>
        )}
        {work && effortScale && (
          <div>
            <p className="text-sm font-semibold text-muted">{effortScale === 'rir' ? 'Repetições na reserva (RIR): quantas ainda daria' : 'Esforço (RPE): 10 = não daria mais nenhuma'}</p>
            <div role="group" aria-label={`Esforço da série ${index + 1}`} className="mt-1 flex flex-wrap gap-1.5">
              {(effortScale === 'rir' ? RIR_VALUES.map(r => 10 - Math.min(r, 4)) : RPE_VALUES).map(rpe => (
                <button key={rpe} type="button" aria-pressed={set.rpe === rpe} onClick={() => onEffort(set.rpe === rpe ? null : rpe)}
                  className={`h-11 min-w-11 rounded-xl px-2 font-bold tabular-nums ${set.rpe === rpe ? 'bg-primary text-white' : 'bg-surface-2 text-muted'}`}>
                  {effortScale === 'rir' ? effortLabel(rpe, 'rir').replace('RIR ', '') : String(rpe).replace('.', ',')}
                </button>
              ))}
            </div>
          </div>
        )}
        {work && canTechnique && (['drop', 'restpause'] as const).map(t => (
          <button key={t} type="button" onClick={() => { onTechnique(t); onClose(); }} aria-pressed={set.technique === t}
            className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left font-semibold ${set.technique === t ? 'bg-primary/15 text-info' : 'bg-surface-2'}`}>
            <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary/15 text-xs font-black text-info">{TECHNIQUE_MARK[t]}</span>
            <span className="min-w-0 flex-1">{set.technique === t ? `Desmarcar ${TECHNIQUE_NAME[t]}` : `Marcar como ${TECHNIQUE_NAME[t]}`}
              <span className="block text-sm font-normal text-muted">{TECHNIQUE_HINT[t]}; fora dos recordes e da progressão</span></span>
          </button>
        ))}
        {restText !== null && (
          <button type="button" onClick={() => { onClose(); onRest(); }}
            className="flex min-h-12 w-full items-center gap-3 rounded-xl bg-surface-2 px-3 text-left font-semibold">
            <Icon name="relogio" className="size-6 text-muted" />
            <span className="min-w-0 flex-1">Descanso depois desta série<span className="block text-sm font-normal text-muted">{set.rest !== undefined ? `${restText}, só neste treino` : restText}</span></span>
          </button>
        )}
        <label className="block text-sm font-semibold text-muted">Nota da série
          <input value={note} maxLength={SET_NOTE_MAX} onChange={e => setNote(e.target.value)} placeholder="Ex.: pegada escorregou, senti o ombro"
            className="mt-1 h-12 w-full rounded-xl border border-line bg-surface-2 px-3 text-base text-ink" />
        </label>
        <div className="flex gap-2">
          {set.note && (
            <button type="button" onClick={() => { onNote(''); onClose(); }} className="h-12 flex-1 rounded-xl bg-surface-2 font-semibold">Apagar nota</button>
          )}
          <button type="button" disabled={note.trim() === (set.note ?? '')} onClick={() => { onNote(note); onClose(); }}
            className="h-12 flex-1 rounded-xl bg-primary font-bold text-white disabled:opacity-50">Salvar nota</button>
        </div>
      </div>
    </Sheet>
  );
}
