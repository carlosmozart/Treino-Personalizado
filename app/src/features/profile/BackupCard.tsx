import { useRef, useState } from 'react';
import { updateMeta, updateSettings } from '../../domain/actions';
import { backupFileProblem, buildBackup, readBackup } from '../../domain/backup';
import { historyCsv } from '../../domain/history-csv';
import { canAutoBackup, saveBackupFile } from '../../platform/backup-file';
import { isNative } from '../../platform/platform';
import { dataStatus } from '../../domain/data-status';
import { useErrorLog } from '../../platform/error-log';
import { toDateKey } from '../../domain/dates';
import { PreviousDataRow, RestoreSheet, type BackupChoice } from './RestoreBackup';
import { useAutoBackupStatus } from '../../platform/auto-backup-status';
import { useAppStore } from '../../store';
import { plural } from '../../ui/format';
import { setSystemBackup, useSystemBackup } from '../../platform/system-backup';
import { AppCopies } from './AppCopies';
import { AutoBackupPassword } from './AutoBackupPassword';
import { Card, INPUT } from './profile-ui';
import { Toggle } from './SettingsSection';
import { ImportAppButton } from './ImportAppSheet';
import { encryptBackup } from '../../domain/backup-crypto';

export function BackupCard() {
  const systemBackup = useSystemBackup(s => s.choice);
  const run = useAppStore(s => s.run);
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ text: string; needsPassword: boolean } | null>(null);
  // T1: o backup lido espera a escolha entre juntar e substituir
  const [choice, setChoice] = useState<BackupChoice | null>(null);
  const [restored, setRestored] = useState(0);
  const auto = useAutoBackupStatus();
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');

  const settings = useAppStore(s => s.data?.settings);
  const lastBackupAt = useAppStore(s => s.data?.meta.lastBackupAt);
  const [protect, setProtect] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const passwordProblem = !protect ? '' : newPassword.length < 6 ? 'A senha precisa de pelo menos 6 caracteres.'
    : newPassword !== repeat ? 'As senhas não conferem.' : '';
  const exportNow = async () => {
    if (passwordProblem) { setMessage(passwordProblem); return; }
    await useAppStore.getState().flush();
    const data = useAppStore.getState().data;
    if (!data) return;
    try {
      const backup = buildBackup(data, __APP_VERSION__);
      // com senha: o mesmo formato cifrado do app atual (AES-GCM + PBKDF2), lido nos dois apps
      const content = JSON.stringify(protect ? await encryptBackup(backup, newPassword, __APP_VERSION__) : backup);
      // a mensagem de sucesso só aparece depois que o arquivo foi de fato gravado
      // o app confere se abre o próprio arquivo; com defeito, salva assim mesmo (é melhor que nada) e avisa
      const problem = await backupFileProblem(content, data, protect ? newPassword : undefined);
      const result = await saveBackupFile(`treino-backup-${toDateKey(new Date())}.json`, content);
      if (result === 'saved' && problem) {
        useErrorLog.getState().report(new Error(problem), 'Conferir backup');
        setMessage(`O arquivo foi salvo, mas o app não conseguiu abri-lo de volta: ${problem} Guarde-o e não apague o app; em Sobre, use "Relatar um problema".`);
        return;
      }
      if (result === 'saved') run(d => updateMeta(d, { lastBackupAt: new Date().toISOString() }));
      // KT01: com a gravação falhando, o arquivo é o resgate do que só está na memória
      const rescue = useAppStore.getState().saveError ? ' Ele inclui o que o aparelho ainda não conseguiu gravar; o treino em andamento não entra.' : '';
      setMessage(result === 'saved' ? (protect ? 'Backup com senha salvo. Sem a senha, ele não pode ser aberto.' : 'Backup salvo.') + rescue : '');
    } catch (e) {
      useErrorLog.getState().report(e, 'Backup');
      setMessage('Não foi possível salvar o backup.');
    }
  };

  // T9: o histórico em planilha, para abrir no Excel ou no Google Planilhas
  const exportCsv = async () => {
    await useAppStore.getState().flush();
    const workouts = useAppStore.getState().data?.workouts ?? [];
    if (!workouts.length) { setMessage('Ainda não há treinos para exportar.'); return; }
    try {
      const result = await saveBackupFile(`treino-historico-${toDateKey(new Date())}.csv`, historyCsv(workouts));
      setMessage(result === 'saved' ? `Histórico exportado: ${plural(workouts.length, 'treino', 'treinos')}, uma linha por série.` : '');
    } catch (e) {
      useErrorLog.getState().report(e, 'Exportar CSV');
      setMessage('Não foi possível exportar o histórico.');
    }
  };

  const tryRead = async (text: string, pass?: string) => {
    const result = await readBackup(text, pass);
    if (result.kind === 'needs-password') { setPending({ text, needsPassword: true }); setMessage(pass ? 'Senha incorreta.' : 'Este backup tem senha.'); return; }
    if (result.kind === 'invalid') { setPending(null); setMessage(result.reason); return; }
    setPending(null); setPassword('');
    setMessage('');
    setChoice(result);
  };

  return (
    <Card title="Dados e backup" help="backup">
      {/* N14: onde os dados estão, se há cópia automática e quando foi o último backup */}
      {(() => {
        const st = dataStatus({ native: isNative(), autoBackup: canAutoBackup() && (settings?.autoBackup ?? true), systemBackup: systemBackup === 'allowed', lastBackupAt,
          autoSavedAt: auto.savedAt, autoError: auto.error, autoPlace: auto.place, now: new Date() });
        return (
          <div aria-label="Onde ficam seus dados" role="group" className="space-y-1 rounded-xl bg-surface-2 p-3 text-sm">
            <p className="font-semibold">Onde ficam seus dados</p>
            <p className="text-muted">{st.where}</p>
            <p className="text-muted">{st.copy}</p>
            {st.auto && <p className={st.autoFailing ? 'text-warning' : 'text-muted'}>{st.auto}</p>}
            <p className={st.stale ? 'text-warning' : 'text-muted'}>{st.backup}</p>
          </div>
        );
      })()}
      <p className="text-sm text-muted">Guarde um arquivo com tudo (treinos, planos, peso) fora do aparelho. As fotos e o treino em andamento não entram.</p>
      <Toggle label="Proteger o backup com senha" checked={protect} onChange={setProtect} />
      {!protect && <p className="text-xs text-faint">Sem senha, quem abrir o arquivo lê tudo, inclusive saúde e Protocolo.</p>}
      {protect && (
        <div className="grid grid-cols-2 gap-2">
          <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} aria-label="Nova senha do backup" placeholder="Senha" className={`${INPUT} mt-0`} />
          <input type="password" value={repeat} onChange={e => setRepeat(e.target.value)} aria-label="Repita a senha" placeholder="Repita" className={`${INPUT} mt-0`} />
          {passwordProblem && newPassword && <p className="col-span-2 text-xs text-warning">{passwordProblem}</p>}
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => void exportNow()} className="h-12 rounded-xl bg-primary font-bold text-white">Fazer backup</button>
        <button type="button" onClick={() => fileRef.current?.click()} className="h-12 rounded-xl bg-surface-2 font-bold">Restaurar</button>
      </div>
      <button type="button" onClick={() => void exportCsv()} className="h-11 w-full rounded-xl text-sm font-semibold text-muted">
        Exportar o histórico em planilha (CSV)
      </button>
      <ImportAppButton />
      <input ref={fileRef} type="file" accept="application/json,.json" hidden aria-label="Arquivo de backup"
        onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) await tryRead(await f.text()); }} />
      {pending?.needsPassword && (
        <form onSubmit={e => { e.preventDefault(); void tryRead(pending.text, password); }} className="flex gap-2">
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} aria-label="Senha do backup" placeholder="Senha do backup" className={`${INPUT} mt-0`} />
          <button type="submit" className="h-12 shrink-0 rounded-xl bg-surface-2 px-4 font-bold">Abrir</button>
        </form>
      )}
      {message && <p role="status" className="text-sm text-muted">{message}</p>}
      <AppCopies onOpen={text => tryRead(text)} onError={setMessage} />
      <RestoreSheet choice={choice} onClose={() => { setChoice(null); setMessage('Restauração cancelada.'); }}
        onDone={done => { setChoice(null); setRestored(n => n + 1); setMessage(done); }} />
      <PreviousDataRow version={restored} onMessage={setMessage} />
      {canAutoBackup() && settings && (
        <>
          <Toggle label="Backup automático" checked={settings.autoBackup ?? true} onChange={v => run((d, t) => updateSettings(d, { autoBackup: v }, t))} />
          <p className="text-xs text-faint">Depois de cada treino, pesagem, mudança no plano ou outro registro, o app guarda uma cópia do dia (as 7 mais recentes).</p>
          {(settings.autoBackup ?? true) && <AutoBackupPassword />}
        </>
      )}
      {systemBackup !== 'unavailable' && (
        <>
          <Toggle label="Cópia na conta Google" checked={systemBackup === 'allowed'}
            onChange={async v => { if (!(await setSystemBackup(v))) setMessage('Não foi possível mudar a cópia na conta Google.'); }} />
          <p className="text-xs text-faint">O Android copia os dados do app, com saúde, Protocolo e fotos, para a sua conta e traz de volta num celular novo. Ele escolhe a hora e aceita até 25 MB: com muitas fotos, pode não copiar nada. Ao desligar, uma cópia já feita pode continuar na conta.</p>
        </>
      )}
    </Card>
  );
}

