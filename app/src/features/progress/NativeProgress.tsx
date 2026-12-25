import { useState } from 'react';
import type { AppData } from '../../domain/model';
import { groupsOf } from '../../domain/query-compare';
import type { ProgressCardId } from '../../domain/progress-layout';
import { openNativeScreen, useNativeScreens, type NativeRoute } from '../../platform/native-screens';
import { useAppStore } from '../../store';
import { currentLook } from '../profile/NativeAbout';

/** Só no APK de teste (KT17): a mesma parte do Progresso na tela nova, só para ver. */
function NativeButton({ route, label, failure, extra }: { route: NativeRoute; label: string; failure: string; extra?: (data: AppData) => object }) {
  const available = useNativeScreens(s => s.native.includes(route));
  const [failed, setFailed] = useState(false);
  if (failed) return <p role="status" className="text-sm text-muted">A tela nova não abriu neste aparelho. {failure}</p>;
  if (!available) return null;
  const open = async () => {
    const { data } = useAppStore.getState();
    if (data) setFailed(!await openNativeScreen(route, { look: currentLook(data.settings, new Date()), ...extra?.(data) }));
  };
  return <button type="button" onClick={() => void open()} className="h-11 w-full rounded-xl bg-surface-2 px-4 font-semibold">{label}</button>;
}

export const NativeHistoryButton = () => <NativeButton route="historico" label="Abrir o Histórico novo (em teste)" failure="O histórico continua aqui." />;

/** Leva o grupo muscular de cada exercício do histórico (o Android não tem a biblioteca) e os cartões escolhidos. */
export const NativeStatsButton = ({ cards }: { cards: readonly ProgressCardId[] }) => (
  <NativeButton route="estatisticas" label="Abrir as Estatísticas novas (em teste)" failure="As estatísticas continuam aqui." extra={data => ({ groups: groupsOf(data), cards })} />
);
