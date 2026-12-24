// Restaurar um backup (KT03): a prévia do que cada caminho faz, a confirmação quando algo se perde
// e a volta aos dados de antes.
import { useEffect, useMemo, useState } from 'react';
import { restorePreview, type RecordCount } from '../../domain/backup-restore';
import { toDateKey } from '../../domain/dates';
import type { AppData } from '../../domain/model';
import { mergeBackup, restoreBackup } from '../../domain/profile-view';
import { useErrorLog } from '../../platform/error-log';
import { logEvent, mark } from '../../platform/event-log';
import { repo, useAppStore } from '../../store';
import { plural, shortDate } from '../../ui/format';
import { Sheet } from '../../ui/Sheet';

export interface BackupChoice { data: AppData; exportedAt: string; appVersion: string }

const total = (c: RecordCount) => c.workouts + c.plans + c.others;

/** "2 treinos, 1 plano e 3 outros registros". */
function describe(c: RecordCount): string {
  const parts = [
    c.workouts && plural(c.workouts, 'treino', 'treinos'), c.plans && plural(c.plans, 'plano', 'planos'),
    c.others && plural(c.others, 'outro registro', 'outros registros')
  ].filter((p): p is string => !!p);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} e ${parts.at(-1)}` : parts[0] ?? '';
}

const day = (iso: string) => (Number.isNaN(Date.parse(iso)) ? '' : new Date(iso).toLocaleDateString('pt-BR'));

export function RestoreSheet({ choice, onClose, onDone }: { choice: BackupChoice | null; onClose(): void; onDone(message: string): void }) {
  const current = useAppStore(s => s.data);
  const session = useAppStore(s => s.session);
  const restore = useAppStore(s => s.restore);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { setConfirming(false); setError(''); }, [choice]);
  const preview = useMemo(() => (choice && current ? restorePreview(current, choice.data) : null), [choice, current]);
  if (!choice || !preview) return null;
  const { file, adds, updates, loses } = preview;
  const summary = `${plural(file.workouts, 'treino', 'treinos')}, ${plural(file.plans, 'plano', 'planos')}`;
  const made = [day(choice.exportedAt) && `feito em ${day(choice.exportedAt)}`, choice.appVersion && `na versão ${choice.appVersion}`].filter(Boolean).join(', ');

  const apply = async (how: 'merge' | 'replace') => {
    setBusy(true);
    setError('');
    const failed = await restore((cur, now) => (how === 'merge' ? mergeBackup(cur, choice.data) : restoreBackup(cur, choice.data, now)));
    setBusy(false);
    logEvent(`restaurar backup (${how === 'merge' ? 'juntar' : 'substituir'}): ${failed ?? 'deu certo'}`);
    if (!failed) mark('restore');
    if (failed) {
      useErrorLog.getState().report(new Error(failed), 'Restaurar backup');
      setError(`Não foi possível restaurar: ${failed} Seus dados continuam como estavam.`);
      return;
    }
    onDone(how === 'merge' ? `Backup juntado aos dados deste aparelho (${summary} no arquivo).` : `Backup restaurado: ${summary}.`);
  };

  return (
    <Sheet title="Restaurar backup" open onClose={onClose}>
      <div className="space-y-3 px-1 pb-3">
        <p className="text-sm text-muted">
          O arquivo tem {summary}{file.from && file.to ? `, de ${shortDate(file.from)} ${file.from.slice(0, 4)} a ${shortDate(file.to)} ${file.to.slice(0, 4)}` : ''}{made ? ` (${made})` : ''}.
        </p>
        {session && <p className="rounded-xl bg-surface-2 p-3 text-sm">Há um treino em andamento. Ele continua aberto e não muda: só os dados já salvos são restaurados.</p>}
        {confirming ? (
          <div role="group" aria-label="Confirmar a substituição" className="space-y-3">
            <p className="font-semibold">
              {total(loses) ? `Substituir e tirar deste aparelho ${describe(loses)} que não ${total(loses) === 1 ? 'está' : 'estão'} no arquivo?` : 'Substituir com o treino em andamento aberto?'}
            </p>
            <p className="text-sm text-muted">Os dados de agora ficam guardados no app, e dá para voltar a eles em Dados e backup.</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={busy} onClick={() => setConfirming(false)} className="h-12 rounded-xl bg-surface-2 font-bold">Voltar</button>
              <button type="button" disabled={busy} onClick={() => void apply('replace')} className="h-12 rounded-xl bg-danger font-bold text-white disabled:opacity-60">{busy ? 'Substituindo…' : 'Substituir'}</button>
            </div>
          </div>
        ) : (
          <>
            <button type="button" disabled={busy} onClick={() => void apply('merge')} className="w-full rounded-xl bg-primary p-3 text-left text-white disabled:opacity-60">
              <span className="block font-bold">Juntar com os dados atuais</span>
              <span className="block text-sm opacity-90">
                {total(adds) ? `Entram ${describe(adds)}.` : 'O arquivo não tem registros novos.'}{updates ? ` ${plural(updates, 'registro daqui muda', 'registros daqui mudam')} para a versão mais nova.` : ''} O que só existe aqui fica.
              </span>
            </button>
            <button type="button" disabled={busy} onClick={() => (total(loses) || session ? setConfirming(true) : void apply('replace'))} className="w-full rounded-xl bg-surface-2 p-3 text-left disabled:opacity-60">
              <span className="block font-bold text-danger">Substituir tudo pelo backup</span>
              <span className="block text-sm text-muted">
                Ficam só os dados do arquivo.{total(loses) ? ` ${total(loses) === 1 ? 'Sai' : 'Saem'} deste aparelho ${describe(loses)}.` : ' Nenhum registro daqui se perde.'}
              </span>
            </button>
          </>
        )}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      </div>
    </Sheet>
  );
}

/** Os dados de antes da última restauração, enquanto a pessoa quiser guardá-los. */
export function PreviousDataRow({ version, onMessage }: { version: number; onMessage(message: string): void }) {
  const undoRestore = useAppStore(s => s.undoRestore);
  const [saved, setSaved] = useState<{ at: string; workouts: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let alive = true;
    repo.loadPrevious().then(
      p => { if (alive) setSaved(p && { at: p.at, workouts: p.data.workouts.length }); },
      e => useErrorLog.getState().report(e, 'Dados de antes da restauração')
    );
    return () => { alive = false; };
  }, [version, reload]);
  if (!saved) return null;
  const when = new Date(saved.at);
  const act = async (work: () => Promise<string | null>, done: string) => {
    setBusy(true);
    try { const failed = await work(); onMessage(failed ? `Não deu certo: ${failed}` : done); }
    catch (e) { useErrorLog.getState().report(e, 'Dados de antes da restauração'); onMessage('Não deu certo. Nada mudou.'); }
    setBusy(false);
    setReload(n => n + 1);
  };
  return (
    <div role="group" aria-label="Dados de antes da restauração" className="space-y-2 rounded-xl bg-surface-2 p-3">
      <p className="text-sm font-semibold">Dados de antes da restauração</p>
      <p className="text-sm text-muted">
        Guardados no app em {shortDate(toDateKey(when))} às {when.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}, com {plural(saved.workouts, 'treino', 'treinos')}. Ao voltar a eles, os de agora ficam guardados no lugar.
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => void act(async () => { const failed = await undoRestore(); logEvent(`voltar aos dados de antes: ${failed ?? 'deu certo'}`); return failed; }, 'Pronto: os dados de antes da restauração voltaram.')} className="h-11 rounded-xl bg-surface px-4 text-sm font-bold">Voltar a eles</button>
        <button type="button" disabled={busy} onClick={() => void act(async () => { await repo.dropPrevious(); return null; }, 'Os dados de antes da restauração foram apagados.')} className="h-11 rounded-xl px-4 text-sm font-semibold text-muted">Apagar</button>
      </div>
    </div>
  );
}
