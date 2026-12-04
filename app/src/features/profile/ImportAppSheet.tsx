import { useRef, useState } from 'react';
import { importWorkouts, readImportFile, type ImportPreview, type WeightUnit } from '../../domain/import-apps';
import { useAppStore } from '../../store';
import { Sheet } from '../../ui/Sheet';
import { shortDate } from '../../ui/format';

const APP_LABEL = { strong: 'Strong', hevy: 'Hevy' } as const;

/** M24: importar o histórico do Strong ou do Hevy (o CSV que eles exportam), com prévia antes. */
export function ImportAppButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="h-11 w-full rounded-xl text-sm font-semibold text-muted">
        Importar treinos do Strong ou do Hevy
      </button>
      {open && <ImportAppSheet onClose={() => setOpen(false)} />}
    </>
  );
}

function ImportAppSheet({ onClose }: { onClose: () => void }) {
  const run = useAppStore(s => s.run);
  const file = useRef<HTMLInputElement>(null);
  const [text, setText] = useState<string | null>(null);
  const [unit, setUnit] = useState<WeightUnit>('kg');
  const [message, setMessage] = useState('');
  const [done, setDone] = useState(false);
  const preview: ImportPreview | null = text ? readImportFile(text, unit) : null;
  const unknown = preview?.names.filter(n => !n.matched) ?? [];
  const known = preview?.names.filter(n => n.matched) ?? [];
  const first = preview?.workouts[0]?.date;
  const last = preview?.workouts[preview.workouts.length - 1]?.date;

  const load = async (f: File | undefined) => {
    if (!f) return;
    const t = await f.text();
    setDone(false);
    setText(t);
    setMessage(readImportFile(t) ? '' : 'Esse arquivo não parece um CSV de treinos do Strong ou do Hevy.');
  };

  const confirm = () => {
    if (!preview) return;
    let added = 0;
    run((d, now) => { const r = importWorkouts(d, preview.workouts, now); added = r.added; return r; });
    const skipped = preview.workouts.length - added;
    setDone(true);
    setMessage(`${added === 1 ? '1 treino importado' : `${added} treinos importados`}${skipped ? `; ${skipped === 1 ? '1 já estava' : `${skipped} já estavam`} aqui` : ''}.`);
  };

  return (
    <Sheet title="Importar de outro app" open onClose={onClose}>
      <div className="space-y-3 pb-2">
        <p className="text-sm text-muted">No Strong ou no Hevy, exporte os treinos em CSV (fica nos ajustes do app) e escolha o arquivo aqui. Você vê o que vai entrar antes de importar.</p>
        <button type="button" onClick={() => file.current?.click()} className="h-12 w-full rounded-xl bg-surface-2 font-bold">Escolher o arquivo CSV</button>
        <input ref={file} type="file" accept=".csv,text/csv,text/plain" hidden aria-label="Arquivo CSV do Strong ou do Hevy"
          onChange={e => { void load(e.target.files?.[0]); e.target.value = ''; }} />

        {preview && !done && (
          <section aria-label="Prévia da importação" className="space-y-3 rounded-2xl bg-surface-2 p-3">
            <p className="font-bold">{APP_LABEL[preview.app]}: {preview.workouts.length === 1 ? '1 treino' : `${preview.workouts.length} treinos`}{first && last ? `, de ${shortDate(first)} a ${shortDate(last)}` : ''}</p>
            {preview.app === 'strong' && (
              <div>
                <p className="text-sm font-semibold text-muted">As cargas do arquivo estão em</p>
                <div role="radiogroup" aria-label="Unidade das cargas" className="mt-1 grid grid-cols-2 gap-1 rounded-xl bg-surface p-1">
                  {(['kg', 'lb'] as const).map(u => (
                    <button key={u} type="button" role="radio" aria-checked={unit === u} onClick={() => setUnit(u)}
                      className={`min-h-10 rounded-lg text-sm font-semibold ${unit === u ? 'bg-primary text-white' : 'text-muted'}`}>{u === 'kg' ? 'Quilos (kg)' : 'Libras (lb), converter'}</button>
                  ))}
                </div>
              </div>
            )}
            <p className="text-sm text-muted">{known.length === 1 ? '1 exercício reconhecido' : `${known.length} exercícios reconhecidos`} e com o nome da biblioteca.</p>
            {unknown.length > 0 && (
              <div>
                <p className="text-sm font-semibold">{unknown.length === 1 ? '1 fica' : `${unknown.length} ficam`} com o nome original:</p>
                <ul className="mt-1 list-disc pl-5 text-sm text-muted">{unknown.slice(0, 12).map(n => <li key={n.source}>{n.source}</li>)}</ul>
                {unknown.length > 12 && <p className="text-sm text-faint">e mais {unknown.length - 12}.</p>}
                <p className="mt-1 text-xs text-faint">Depois dá para juntar cada um com o da biblioteca em Progresso › Evolução por exercício › Juntar.</p>
              </div>
            )}
            <p className="text-xs text-faint">Os treinos entram no histórico, nos gráficos, nos recordes e na sugestão de carga. Não contam presença nem XP. Importar de novo o mesmo arquivo não duplica nada.</p>
            <button type="button" onClick={confirm} disabled={!preview.workouts.length} className="h-12 w-full rounded-xl bg-primary font-bold text-white disabled:opacity-50">
              Importar {preview.workouts.length === 1 ? '1 treino' : `${preview.workouts.length} treinos`}
            </button>
          </section>
        )}
        {message && <p role="status" className={`text-sm font-semibold ${done ? 'text-success' : 'text-warning'}`}>{message}</p>}
      </div>
    </Sheet>
  );
}
