// Os dados não abriram: em vez de uma tela sem saída, tentar de novo, guardar uma cópia do que
// está no aparelho e restaurar um backup. Nada é apagado: a restauração guarda os dados antigos.
import { useRef, useState } from 'react';
import { BACKUP_VERSION, readBackup } from '../../domain/backup';
import { toDateKey } from '../../domain/dates';
import type { AppData } from '../../domain/model';
import { saveBackupFile } from '../../platform/backup-file';
import { useErrorLog } from '../../platform/error-log';
import { loadRaw, openAppDb, replaceUnreadable } from '../../storage/app-db';
import { base, useAppStore } from '../../store';
import { AppCopies } from '../profile/AppCopies';
import { plural } from '../../ui/format';

async function withDb<T>(work: (db: IDBDatabase) => Promise<T>): Promise<T> {
  const db = await openAppDb();
  try { return await work(db); } finally { db.close(); }
}

const SECONDARY = 'h-12 w-full rounded-xl bg-surface-2 text-base font-bold disabled:opacity-60';

export function DataErrorScreen() {
  const error = useAppStore(s => s.error);
  const init = useAppStore(s => s.init);
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [locked, setLocked] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [choice, setChoice] = useState<AppData | null>(null);
  const newer = error?.startsWith('Versão de dados desconhecida');
  // KT13: com a base no Room, nada aqui grava no IndexedDB. Sem saber onde os dados estão, só dá para tentar de novo
  const { kind } = base, unknown = kind === 'unknown', room = kind === 'room-failed' || kind === 'room-unreadable';

  const attempt = async (where: string, failed: string, work: () => Promise<void>) => {
    setBusy(true);
    setMessage('');
    try { await work(); }
    catch (e) { useErrorLog.getState().report(e, where); setMessage(failed); }
    finally { setBusy(false); }
  };

  const saveCopy = () => attempt('Cópia dos dados', 'Não foi possível salvar a cópia.', async () => {
    const fresh = room ? await base.rescue() : null;
    const raw = fresh ?? await withDb(loadRaw);
    if (raw.data === undefined && raw.session === undefined) { setMessage('Não há dados gravados para copiar.'); return; }
    // o formato do backup: assim que os dados puderem ser lidos, o arquivo serve para restaurar
    const content = JSON.stringify({ app: 'treino-personalizado', backupVersion: BACKUP_VERSION, appVersion: __APP_VERSION__, exportedAt: new Date().toISOString(), ...raw });
    const result = await saveBackupFile(`treino-copia-${room && !fresh ? 'antiga-' : ''}${toDateKey(new Date())}.json`, content);
    if (result === 'saved') setMessage(room && !fresh ? 'O banco novo não pôde ser lido. A cópia salva é a de antes da troca de banco: faltam os treinos feitos depois.' : 'Cópia salva. Guarde o arquivo: ele tem tudo o que está no aparelho.');
  });

  const read = (text: string, pass?: string) => attempt('Ler backup', 'Não foi possível ler o arquivo.', async () => {
    const result = await readBackup(text, pass);
    if (result.kind === 'needs-password') { setLocked(text); setMessage('Este backup tem senha.'); return; }
    if (result.kind === 'invalid') { setMessage(result.reason); return; }
    setLocked(null);
    setPassword('');
    setChoice(result.data);
  });

  const restore = (data: AppData) => attempt('Restaurar backup', 'Não foi possível restaurar o backup.', async () => {
    if (room) await base.recover(data);
    else await withDb(db => replaceUnreadable(db, data));
    await init();
  });

  return (
    <section role="alert" className="pt-6">
      <h1 className="text-3xl font-black tracking-tight">Não foi possível abrir seus dados</h1>
      <p className="mt-3 text-base text-muted">
        {unknown ? 'Eles continuam no aparelho, mas o Android não respondeu direito. Feche o app e abra de novo; se continuar, atualize o app. Não desinstale: isso apagaria os dados.' : newer ? 'Eles foram gravados por uma versão mais nova do app. Atualize o app para abrir.' : 'O app não apagou nada. Feche outras janelas do app, confira se o aparelho tem espaço livre e tente de novo.'}
      </p>
      <p className="mt-3 rounded-xl bg-surface-2 p-3 text-sm text-muted [overflow-wrap:anywhere]">{error || 'Erro sem descrição.'}</p>
      <div className="mt-4 grid gap-2">
        <button type="button" disabled={busy} onClick={() => void init()} className="h-12 w-full rounded-xl bg-primary text-base font-bold text-white disabled:opacity-60">Tentar de novo</button>
        {!unknown && <button type="button" disabled={busy} onClick={() => void saveCopy()} className={SECONDARY}>Salvar uma cópia dos dados</button>}
        {!unknown && <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} className={SECONDARY}>Restaurar um backup</button>}
      </div>
      {!unknown && <div className="mt-3 empty:hidden"><AppCopies onOpen={text => { setChoice(null); setLocked(null); return read(text); }} onError={setMessage} /></div>}
      <input ref={fileRef} type="file" accept="application/json,.json" hidden aria-label="Arquivo de backup"
        onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; setChoice(null); setLocked(null); if (f) await read(await f.text()); }} />
      {locked !== null && (
        <form onSubmit={e => { e.preventDefault(); void read(locked, password); }} className="mt-3 flex gap-2">
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} aria-label="Senha do backup" placeholder="Senha do backup"
            className="h-12 w-full min-w-0 rounded-xl border border-line bg-surface px-3 text-base" />
          <button type="submit" disabled={busy} className="h-12 shrink-0 rounded-xl bg-surface-2 px-4 font-bold">Abrir</button>
        </form>
      )}
      {choice && (
        <div role="group" aria-label="Confirmar a restauração" className="mt-3 space-y-3 rounded-2xl border border-line bg-surface p-4">
          <p className="text-sm text-muted">
            O backup tem {plural(choice.workouts.length, 'treino', 'treinos')} e {plural(Object.keys(choice.plans).length, 'plano', 'planos')}. O app passa a usar os dados dele. O que foi registrado depois do backup não aparece; se puder, salve uma cópia antes.{kind === 'room-failed' && ' As fotos voltam às do dia da troca de banco.'}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={busy} onClick={() => setChoice(null)} className={SECONDARY}>Cancelar</button>
            <button type="button" disabled={busy} onClick={() => void restore(choice)} className="h-12 rounded-xl bg-primary font-bold text-white disabled:opacity-60">Usar o backup</button>
          </div>
        </div>
      )}
      {message && <p role="status" className="mt-3 text-sm text-muted">{message}</p>}
    </section>
  );
}
