// N14: linha de status dos dados nas configurações, no espírito de "sempre dizer onde estão os
// seus dados": onde ficam, se há cópia automática e quando foi o último backup.
import { fromDateKey, toDateKey } from './dates';

export interface DataStatusInput {
  /** APK (Capacitor) ou navegador/PWA. */
  native: boolean;
  /** Backup automático disponível (APK) e ligado. */
  autoBackup: boolean;
  /** A pessoa aceitou o backup do Android na conta Google. */
  systemBackup?: boolean;
  lastBackupAt: string | null | undefined;
  /** KT03: a cópia automática: quando deu certo pela última vez e por que falhou, se falhou. */
  autoSavedAt?: string | null;
  autoError?: string | null;
  /** Onde a cópia automática fica: dentro do app (sem senha) ou em Downloads. */
  autoPlace?: 'app' | 'downloads' | null;
  now: Date;
}

export interface DataStatus {
  where: string;
  copy: string;
  /** Situação da última cópia automática; vazio quando não há o que dizer. */
  auto: string;
  autoFailing: boolean;
  backup: string;
  /** Último backup há mais de 14 dias, ou nenhum. */
  stale: boolean;
}

export function dataStatus({ native, autoBackup, systemBackup, lastBackupAt, autoSavedAt, autoError, autoPlace, now }: DataStatusInput): DataStatus {
  const ago = (iso: string) => {
    const days = Math.round((fromDateKey(toDateKey(now)).getTime() - fromDateKey(toDateKey(new Date(iso))).getTime()) / 86_400_000);
    return { days, when: days <= 0 ? 'hoje' : days === 1 ? 'ontem' : `há ${days} dias` };
  };
  const where = native && systemBackup
    ? 'Neste celular, dentro do app, e na cópia que o Android guarda na sua conta Google.'
    : native
    ? 'Neste celular, dentro do app. Nada vai para a internet.'
    : 'Neste navegador, neste aparelho. Nada vai para a internet; limpar os dados do site apaga tudo.';
  const copy = native && autoBackup
    ? autoPlace === 'downloads'
      ? 'Cópia automática com senha em Downloads/TreinoPersonalizado depois de cada treino, pesagem ou mudança no plano.'
      : 'Cópia automática dentro do app depois de cada treino, pesagem ou mudança no plano. Ela some se o app for desinstalado ou o celular perdido: faça backups de vez em quando.'
    : native ? 'Cópia automática desligada.' : 'Sem cópia automática na versão web: faça backups de vez em quando.';
  const active = native && autoBackup;
  const autoFailing = active && !!autoError;
  const last = autoSavedAt ? `A última que deu certo foi ${ago(autoSavedAt).when}.` : 'Nenhuma deu certo ainda neste aparelho.';
  const auto = !active ? '' : autoFailing ? `A cópia automática mais recente falhou (${autoError}). ${last}`
    : autoSavedAt ? `Última cópia automática: ${ago(autoSavedAt).when}. Não leva as fotos nem o treino em andamento.` : '';
  if (!lastBackupAt) return { where, copy, auto, autoFailing, backup: 'Você ainda não fez nenhum backup.', stale: true };
  const { days, when } = ago(lastBackupAt);
  return { where, copy, auto, autoFailing, backup: `Último backup: ${when} (${new Date(lastBackupAt).toLocaleDateString('pt-BR')}).`, stale: days > 14 };
}
