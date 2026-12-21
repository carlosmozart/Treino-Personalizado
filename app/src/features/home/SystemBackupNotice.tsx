import { useState } from 'react';
import { setSystemBackup, useSystemBackup } from '../../platform/system-backup';
import { useAppStore } from '../../store';

/** Pergunta, uma vez, se o Android pode guardar os dados na conta Google. Só quando já há treinos a guardar. */
export function SystemBackupNotice() {
  const ask = useSystemBackup(s => s.choice === 'unanswered');
  const hasWorkouts = useAppStore(s => !!s.data?.workouts.length);
  const [failed, setFailed] = useState(false);
  if (!ask || !hasWorkouts) return null;
  const answer = async (allowed: boolean) => setFailed(!(await setSystemBackup(allowed)));

  return (
    <section aria-label="Backup na conta Google" className="rounded-2xl border border-line bg-surface p-4">
      <h2 className="font-bold">Guardar uma cópia na sua conta Google?</h2>
      <p className="mt-1 text-sm text-muted">O Android pode copiar os dados do app (até 25 MB) para a sua conta e trazer de volta num celular novo. A cópia sai do aparelho e inclui saúde, Protocolo e fotos de progresso.</p>
      <p className="mt-2 text-sm text-muted">Sem o seu sim, nada é enviado. Você pode mudar depois em Perfil › Dados e backup.</p>
      {failed && <p role="status" className="mt-2 text-sm text-warning">Não foi possível guardar a resposta. Tente de novo.</p>}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" onClick={() => void answer(false)} className="h-11 rounded-xl bg-surface-2 text-sm font-bold">Não guardar</button>
        <button type="button" onClick={() => void answer(true)} className="h-11 rounded-xl bg-surface-2 text-sm font-bold">Guardar no Google</button>
      </div>
    </section>
  );
}
