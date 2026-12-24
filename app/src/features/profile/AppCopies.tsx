// As cópias automáticas guardadas dentro do app (KT03), para restaurar sem procurar arquivo. Servem
// também quando os dados não abrem.
import { useEffect, useState } from 'react';
import { useAutoBackupStatus } from '../../platform/auto-backup-status';
import { listAppCopies, readAppCopy, type AppCopy } from '../../platform/backup-file';
import { useErrorLog } from '../../platform/error-log';
import { plural, shortDate } from '../../ui/format';

/** "treino-auto-2026-12-22.json" → "22 dez 2026". */
const label = (name: string) => {
  const date = /\d{4}-\d{2}-\d{2}/.exec(name)?.[0];
  return date ? `${shortDate(date)} ${date.slice(0, 4)}` : name;
};

export function AppCopies({ onOpen, onError }: { onOpen(text: string): void | Promise<void>; onError(message: string): void }) {
  const savedAt = useAutoBackupStatus(s => s.savedAt);
  const [copies, setCopies] = useState<AppCopy[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    listAppCopies().then(list => { if (alive) setCopies(list); }, e => useErrorLog.getState().report(e, 'Cópias no app'));
    return () => { alive = false; };
  }, [savedAt]);
  if (!copies.length) return null;
  const read = async (name: string) => {
    setBusy(true);
    try { await onOpen(await readAppCopy(name)); }
    catch (e) { useErrorLog.getState().report(e, 'Cópias no app'); onError('Não foi possível abrir essa cópia.'); }
    finally { setBusy(false); }
  };
  return (
    <div role="group" aria-label="Cópias guardadas no app" className="space-y-2 rounded-xl bg-surface-2 p-3">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="min-h-11 w-full text-left">
        <span className="block text-sm font-semibold">{plural(copies.length, 'cópia guardada no app', 'cópias guardadas no app')}</span>
        <span className="block text-sm text-muted">A mais nova é de {label(copies[0]!.name)}. {open ? 'Toque numa para restaurar.' : 'Toque para ver e restaurar.'}</span>
      </button>
      {open && (
        <div className="grid grid-cols-2 gap-2">
          {copies.map(c => (
            <button key={c.name} type="button" disabled={busy} onClick={() => void read(c.name)} aria-label={`Restaurar a cópia de ${label(c.name)}`}
              className="h-11 rounded-xl bg-surface text-sm font-bold disabled:opacity-60">{label(c.name)}</button>
          ))}
        </div>
      )}
    </div>
  );
}
