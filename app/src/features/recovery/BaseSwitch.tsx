// KT13: a passagem para o banco novo, por enquanto só no APK de teste. A troca em si acontece na abertura do app
// (active-base.ts); aqui a pessoa pede, e vê o resultado.
import { useEffect, useState } from 'react';
import { buildBackup } from '../../domain/backup';
import { autoBackupName } from '../../platform/auto-backup';
import { autoSaveBackupFile } from '../../platform/backup-file';
import { isTestApp, readDiagnostics } from '../../platform/diagnostics';
import { useErrorLog } from '../../platform/error-log';
import { baseBridge, requestSwitch } from '../../platform/native-core';
import { base, lastSwitch, useAppStore } from '../../store';

/** Durante a troca, no lugar da tela. */
export function SwitchingNotice() {
  return (
    <section role="status" className="pt-6">
      <h1 className="text-3xl font-black tracking-tight">Passando para o banco novo</h1>
      <p className="mt-3 text-base text-muted">Copiando e conferindo seus dados. Leva alguns segundos. Se o app fechar no meio, ele continua ao abrir de novo; os dados de agora não são apagados.</p>
    </section>
  );
}

export function BaseSwitchCard() {
  const [test, setTest] = useState(false);
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => { if (baseBridge()) void readDiagnostics().then(d => setTest(isTestApp(d)), () => undefined); }, []);
  if (!test) return null;
  const last = lastSwitch(), room = base.kind === 'room';

  const start = async () => {
    setMessage('Guardando uma cópia…');
    try {
      const { data, flush } = useAppStore.getState();
      await flush();
      if (!data || useAppStore.getState().saveError) throw new Error('há dados sem gravar');
      const now = new Date();
      // a cópia de hoje, atualizada antes de mexer em onde os dados ficam
      await autoSaveBackupFile(autoBackupName(now), JSON.stringify(buildBackup(data, __APP_VERSION__, now)), false);
      requestSwitch(localStorage);
      location.reload();
    } catch (e) {
      useErrorLog.getState().report(e, 'Banco novo');
      setMessage('Não deu para começar. Nada mudou.');
    }
  };

  return (
    <div role="group" aria-label="Banco de dados novo" className="mt-3 rounded-xl bg-surface-2 p-3 text-sm">
      <p className="font-semibold">Banco de dados novo (teste)</p>
      {room ? <p className="mt-1 text-muted">Em uso. Os dados de antes da troca continuam guardados no aparelho, sem uso.</p> : (
        <>
          <p className="mt-1 text-muted">Passa seus treinos, planos e fotos para o banco novo do Android. O app copia, confere tudo e só troca se ficar igual.</p>
          {last && <p className="mt-2 text-muted">Última tentativa: {last.outcome === 'different' ? 'a cópia ficou diferente' : last.reason ?? 'não terminou'}. Os dados não mudaram; o motivo está no relatório.</p>}
          {asking && <p className="mt-2 text-muted">O app vai recarregar. Depois da troca não dá para voltar ao banco antigo.</p>}
          {asking ? (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setAsking(false)} className="h-12 rounded-xl border border-line font-bold">Agora não</button>
              <button type="button" onClick={() => void start()} className="h-12 rounded-xl bg-primary font-bold text-white">Passar agora</button>
            </div>
          ) : <button type="button" onClick={() => setAsking(true)} className="mt-1 h-11 font-semibold text-primary">Usar o banco novo</button>}
        </>
      )}
      {message && <p role="status" className="mt-2 text-muted">{message}</p>}
    </div>
  );
}
