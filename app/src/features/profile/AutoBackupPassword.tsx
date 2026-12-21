import { useEffect, useState } from 'react';
import { createBackupKey } from '../../domain/backup-crypto';
import { autoBackupContent, autoBackupName } from '../../platform/auto-backup';
import { autoSaveBackupFile } from '../../platform/backup-file';
import { useErrorLog } from '../../platform/error-log';
import { repo, useAppStore } from '../../store';
import { INPUT } from './profile-ui';

/**
 * A senha do backup automático. O app guarda só a chave tirada dela, neste aparelho: ela não entra
 * nos dados nem nos backups, e quem esquecer a senha não abre as cópias.
 */
export function AutoBackupPassword() {
  const [on, setOn] = useState<boolean | null>(null);
  const [editing, setEditing] = useState(false);
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let alive = true;
    repo.loadAutoBackupKey().then(k => { if (alive) setOn(!!k); }).catch(e => useErrorLog.getState().report(e, 'Senha do backup automático'));
    return () => { alive = false; };
  }, []);

  const problem = password.length < 6 ? 'A senha precisa de pelo menos 6 caracteres.' : password !== repeat ? 'As senhas não conferem.' : '';

  const apply = async (newPassword: string | null) => {
    setBusy(true);
    setMessage('');
    try {
      const key = newPassword === null ? null : await createBackupKey(newPassword);
      await repo.saveAutoBackupKey(key);
      setOn(!!key);
      setEditing(false);
      setPassword('');
      setRepeat('');
      if (!key) { setMessage('As próximas cópias saem sem senha.'); return; }
      // a de hoje é trocada já; as de outros dias ficam como estavam
      const { data } = useAppStore.getState();
      const now = new Date();
      try {
        if (data) await autoSaveBackupFile(autoBackupName(now), await autoBackupContent(data, __APP_VERSION__, now, key));
        setMessage('Senha ativada, e a cópia de hoje já saiu com ela. As cópias de outros dias continuam sem senha na pasta: apague as que não quiser deixar ali.');
      } catch (e) {
        useErrorLog.getState().report(e, 'Backup automático');
        setMessage('Senha ativada, mas a cópia de agora não pôde ser gravada. A próxima sai com senha.');
      }
    } catch (e) {
      useErrorLog.getState().report(e, 'Senha do backup automático');
      setMessage('Não foi possível guardar a mudança.');
    } finally {
      setBusy(false);
    }
  };

  if (on === null) return null;
  return (
    <div role="group" aria-label="Senha no backup automático" data-ajuste="Senha no backup automático" className="space-y-2 rounded-xl bg-surface-2 p-3">
      <p className="text-sm font-semibold">{on ? 'A cópia automática tem senha' : 'A cópia automática está sem senha'}</p>
      <p className="text-sm text-muted">
        {on ? 'Para restaurar, o app pede a senha. Se você esquecer, essas cópias não abrem.'
          : 'Quem mexer nos seus arquivos consegue ler tudo, inclusive saúde e Protocolo.'}
      </p>
      {editing ? (
        <form className="space-y-2" onSubmit={e => { e.preventDefault(); if (!problem) void apply(password); }}>
          <div className="grid grid-cols-2 gap-2">
            <input type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} aria-label="Senha do backup automático" placeholder="Senha" className={`${INPUT} mt-0 bg-surface`} />
            <input type="password" autoComplete="new-password" value={repeat} onChange={e => setRepeat(e.target.value)} aria-label="Repita a senha do backup automático" placeholder="Repita" className={`${INPUT} mt-0 bg-surface`} />
          </div>
          {password && problem && <p className="text-sm text-warning">{problem}</p>}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={busy} onClick={() => { setEditing(false); setPassword(''); setRepeat(''); }} className="h-11 rounded-xl bg-surface text-sm font-bold">Cancelar</button>
            <button type="submit" disabled={busy || !!problem} className="h-11 rounded-xl bg-primary text-sm font-bold text-white disabled:opacity-50">{busy ? 'Ativando…' : 'Ativar a senha'}</button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => { setEditing(true); setMessage(''); }} className="h-11 rounded-xl bg-surface px-4 text-sm font-bold">{on ? 'Trocar a senha' : 'Pôr uma senha'}</button>
          {on && <button type="button" disabled={busy} onClick={() => void apply(null)} className="h-11 rounded-xl px-4 text-sm font-semibold text-muted">Tirar a senha</button>}
        </div>
      )}
      {message && <p role="status" className="text-sm text-muted">{message}</p>}
    </div>
  );
}
