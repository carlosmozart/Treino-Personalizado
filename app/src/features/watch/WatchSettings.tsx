// Perfil › Relógio: ligar a leitura do relógio e a gravação dos treinos pelo Health Connect.
import { useEffect, useState } from 'react';
import { updateSettings } from '../../domain/actions';
import { durationText, nightOf, READ_KINDS, type HcKind } from '../../domain/watch';
import { addDays, toDateKey } from '../../domain/dates';
import { hcExercises, hcHeartRate, hcOpenSettings, hcProbe, hcRequest, hcSleep, hcStatus, hcSteps, healthConnectExists } from '../../platform/health-connect';
import { useInGoogleBackup } from '../../platform/system-backup';
import { useAppStore } from '../../store';
import { SettingsGroup, Toggle } from '../profile/SettingsSection';
import { HelpTopicLink } from '../help/HelpButton';
import { formatNumber } from '../../ui/format';
import { AHEAD_MS, errorText, kindsFor, useWatch } from './watch-store';

const KIND_LABEL: Record<HcKind, string> = {
  heart: 'batimentos', sleep: 'sono', steps: 'passos', 'exercise-read': 'atividades', 'exercise-write': 'gravar treinos', history: 'histórico'
};
const ORIGIN: Record<string, string> = {
  'com.mi.health': 'Mi Fitness', 'com.xiaomi.wearable': 'Mi Fitness', 'com.xiaomi.hm.health': 'Zepp Life',
  'com.sec.android.app.shealth': 'Samsung Health', 'com.google.android.apps.fitness': 'Google Fit',
  'com.huami.watch.hmwatchmanager': 'Zepp', 'com.treinopersonalizado.app': 'este app', 'com.treinopersonalizado.app.novo': 'este app'
};
const EXERCISE: Record<number, string> = { 8: 'bicicleta', 37: 'trilha', 56: 'corrida', 70: 'musculação', 79: 'caminhada', 81: 'musculação', 83: 'yoga' };
// os passos que o próprio celular conta chegam com um pacote longo (com.android.healthconnect.phone.…)
const originName = (p: string) => ORIGIN[p] ?? (p.startsWith('com.android.healthconnect') ? 'o próprio celular' : p);
const when = (ms: number) => new Date(ms).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

export function WatchSettings() {
  const inGoogle = useInGoogleBackup();
  const watch = useAppStore(s => s.data?.settings.watch);
  const run = useAppStore(s => s.run);
  const { status, granted, busy, refresh } = useWatch();
  const [error, setError] = useState('');
  useEffect(() => { void refresh(true); }, [refresh]);
  if (!healthConnectExists()) return null;

  const enable = async (patch: { read?: boolean; write?: boolean; remind?: boolean }, kinds: HcKind[]) => {
    const next = { ...watch, ...patch };
    run((d, t) => updateSettings(d, { watch: next }, t));
    setError('');
    // o estado pode ainda não ter chegado (bloco aberto agora): pergunta de novo antes de pedir
    const now = status ?? (await hcStatus().catch(() => ({ status: null }))).status;
    if (kinds.length && now === 'available') {
      try {
        const got = await hcRequest(kinds);
        // o histórico é opcional (nem todo Health Connect tem)
        if (!kinds.filter(k => k !== 'history').every(k => got.includes(k))) setError('O Health Connect não liberou tudo. Toque em "Liberar no Health Connect" ou libere em Abrir o Health Connect › Permissões de apps.');
      } catch { setError('Não deu para pedir a permissão. Abra o Health Connect e libere para o app em Permissões de apps.'); }
    }
    await refresh(true);
  };
  const missing = kindsFor(watch).filter(k => !granted.includes(k));
  const summary = !watch?.read && !watch?.write ? 'Desligado'
    : [watch.read ? 'lendo batimentos, sono e passos' : '', watch.write ? 'gravando os treinos' : ''].filter(Boolean).join(' · ');

  return (
    <SettingsGroup id="relogio" title="Relógio (Health Connect)" summary={summary}>
      <p className="pt-1 text-sm text-muted">Pelo Health Connect, com os dados {inGoogle ? 'neste aparelho e na cópia da sua conta Google' : 'só neste aparelho'}.</p>
      <HelpTopicLink topic="relogio">Como ligar no relógio</HelpTopicLink>
      {status === 'not-installed' || status === 'update-required' ? (
        <div className="py-2">
          <p className="text-sm font-semibold">{status === 'not-installed' ? 'O Health Connect não está instalado.' : 'O Health Connect precisa de atualização.'}</p>
          <button type="button" onClick={() => void hcOpenSettings()} className="mt-2 h-11 w-full rounded-xl bg-primary font-bold text-white">
            {status === 'not-installed' ? 'Instalar o Health Connect' : 'Atualizar o Health Connect'}
          </button>
        </div>
      ) : status === 'unsupported' ? (
        <p className="py-2 text-sm font-semibold">Este Android não tem o Health Connect (precisa do Android 9 ou mais novo).</p>
      ) : (
        <>
          <Toggle label="Ler do relógio: batimentos dos treinos, sono e passos" checked={!!watch?.read}
            onChange={v => void enable({ read: v }, v ? [...READ_KINDS, 'history'] : [])} />
          {watch?.read && (
            <Toggle label="Lembrar de iniciar o treino no relógio também" checked={watch.remind ?? true} onChange={v => void enable({ remind: v }, [])} />
          )}
          <Toggle label="Gravar os treinos no Health Connect" checked={!!watch?.write}
            onChange={v => void enable({ write: v }, v ? ['exercise-write'] : [])} />
          {missing.length > 0 && status === 'available' && (
            <div role="status" className="my-2 rounded-xl bg-surface-2 p-3 text-sm">
              <p>Falta liberar: {missing.map(k => KIND_LABEL[k]).join(', ')}.</p>
              <button type="button" onClick={() => void enable({}, missing)} className="mt-2 h-10 rounded-lg bg-primary px-3 font-bold text-white">Liberar no Health Connect</button>
            </div>
          )}
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <button type="button" onClick={() => void hcOpenSettings()} className="mt-1 h-11 w-full rounded-xl bg-surface-2 text-sm font-semibold">Abrir o Health Connect</button>
          {watch?.read && <WhatArrived busy={busy} granted={granted} />}
        </>
      )}
    </SettingsGroup>
  );
}

/** O que chegou do relógio nos últimos 7 dias: para conferir o que o app dele grava. */
function WhatArrived({ busy, granted: start }: { busy: boolean; granted: HcKind[] }) {
  const [lines, setLines] = useState<string[] | null>(null);
  const [techLines, setTechLines] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  // o Health Connect deste aparelho tem a permissão de histórico, ainda não liberada
  const [askHistory, setAskHistory] = useState(false);
  const look = async () => {
    setLoading(true);
    setAskHistory(false);
    const now = Date.now();
    const from = now - 7 * 86_400_000;
    const out: string[] = [];
    // as linhas para achar defeito (leitura um a um x totais) ficam em "Detalhes técnicos"
    const tech: string[] = [];
    const today = toDateKey(new Date());
    // sempre diz o que falta: sem permissão, a linha explica em vez de sumir
    const { granted } = await hcStatus().catch(() => ({ status: null, granted: start }));
    const no = READ_KINDS.filter(k => !granted.includes(k));
    if (no.length === READ_KINDS.length) out.push('Este app ainda não tem permissão para ler nada. Toque em "Liberar no Health Connect" acima.');
    else if (no.length) out.push(`Sem permissão para: ${no.map(k => KIND_LABEL[k]).join(', ')}.`);
    try {
      if (granted.includes('heart')) {
        // 30 dias para achar a última medida, mesmo antiga; e com folga à frente (fuso errado)
        const hr = await hcHeartRate(now - 30 * 86_400_000, now + AHEAD_MS);
        const week = hr.filter(([t]) => t >= from).length;
        const last = hr[hr.length - 1];
        out.push(last
          ? `Batimentos: ${formatNumber(week)} medidas em 7 dias, ${formatNumber(hr.length)} em 30; a última em ${when(last[0])}${last[0] > now + 5 * 60_000 ? ' (no futuro: confira o fuso do Mi Fitness)' : ''}`
          : 'Batimentos: nada em 30 dias');
      }
      if (granted.includes('sleep')) {
        const s = await hcSleep(from, now + AHEAD_MS);
        const night = nightOf(s, today);
        out.push(s.length ? `Sono: ${s.length} ${s.length === 1 ? 'noite' : 'noites'} (de ${[...new Set(s.map(x => originName(x.origin ?? '')))].join(', ')})${night ? `; esta noite ${durationText(night.asleepMin)}` : ''}` : 'Sono: nada');
      }
      if (granted.includes('steps')) {
        const days = await hcSteps(addDays(today, -6), addDays(today, 1));
        out.push(days.length ? `Passos: ${days.map(d => `${Number(d.date.slice(8))}/${Number(d.date.slice(5, 7))} ${formatNumber(d.count)}`).join(' · ')}` : 'Passos: nada');
      }
      if (granted.includes('exercise-read')) {
        const ex = await hcExercises(from, now + AHEAD_MS);
        out.push(ex.length
          ? `Atividades: ${ex.map(e => `${e.title || EXERCISE[e.type] || `tipo ${e.type}`} (${originName(e.origin)}, ${when(e.start)}, ${Math.round((e.end - e.start) / 60_000)} min)`).join('; ')}`
          : 'Atividades: nada');
      }
    } catch (e) {
      out.push(`Erro ao ler do Health Connect: ${errorText(e)}`);
    }
    // teste de leitura: um a um x total do Health Connect, nos mesmos 7 dias
    if (no.length < READ_KINDS.length) try {
      const r = await hcProbe(from, now + AHEAD_MS);
      const one = (k: string) => {
        const v = r[k] as { records?: number; origins?: string[] } | string | undefined;
        if (typeof v === 'string') return v;
        return v ? `${v.records ?? 0}${v.origins?.length ? ` (${v.origins.map(originName).join(', ')})` : ''}` : '?';
      };
      const ht = r.heartTotals as { count?: number; avg?: number | null; origins?: string[] } | string | undefined;
      const st = r.sleepTotals as { minutes?: number; origins?: string[] } | string | undefined;
      tech.push(`Leitura um a um:  batimentos ${one('heart')}, sono ${one('sleep')}, passos ${one('steps')}, atividades ${one('exercise')}`);
      // o batimento mais novo do último ano: diz se o app do relógio grava batimentos e de quando
      const lh = r.lastHeart as { at?: number; bpm?: number; origin?: string } | string | null | undefined;
      const hist = r.history as { available?: boolean; granted?: boolean } | undefined;
      out.push(typeof lh === 'string' ? `Último batimento: ${lh}`
        : lh?.at ? `Último batimento no Health Connect: ${when(lh.at)}, ${lh.bpm} bpm (${originName(lh.origin ?? '')})`
        : `Último batimento no Health Connect: nenhum no último ano${hist?.granted ? '' : ' que este app possa ler'}`);
      if (hist?.available && !hist.granted) setAskHistory(true);
      tech.push(`Totais do Health Connect: batimentos ${typeof ht === 'string' ? ht : `${formatNumber(ht?.count ?? 0)} medidas${ht?.avg != null ? `, média ${Math.round(ht.avg)} bpm` : ''}${ht?.origins?.length ? ` (${ht.origins.map(originName).join(', ')})` : ''}`}; sono ${typeof st === 'string' ? st : `${formatNumber(st?.minutes ?? 0)} min${st?.origins?.length ? ` (${st.origins.map(originName).join(', ')})` : ''}`}`);
    } catch (e) {
      tech.push(`Erro no teste de leitura: ${errorText(e)}`);
    }
    const found = out.some(l => /^(Batimentos|Sono|Passos|Atividades): (?!nada)/.test(l));
    if (!found && out.some(l => /: nada/.test(l))) {
      out.push('Nada chegou ainda. No Mi Fitness, confira Perfil › Health Connect (tudo liberado) e abra o app do relógio para sincronizar. No Health Connect, em Dados e acesso, dá para ver se os dados do Mi Fitness estão lá.');
    }
    setLines(out);
    setTechLines(tech);
    setLoading(false);
  };
  return (
    <div className="py-2">
      <button type="button" disabled={busy || loading} onClick={() => void look()} className="h-11 w-full rounded-xl bg-surface-2 text-sm font-semibold disabled:opacity-50">
        {loading ? 'Lendo…' : 'Ver o que chegou do relógio (7 dias)'}
      </button>
      {lines && <ul aria-label="O que chegou do relógio" className="mt-2 space-y-1 break-words text-sm text-muted">{lines.map(l => <li key={l}>{l}</li>)}</ul>}
      {techLines.length > 0 && (
        <details className="mt-2 text-sm text-muted">
          <summary className="cursor-pointer font-semibold">Detalhes técnicos (para relatar um problema)</summary>
          <ul aria-label="Detalhes técnicos do relógio" className="mt-1 space-y-1 break-words">{techLines.map(l => <li key={l}>{l}</li>)}</ul>
        </details>
      )}
      {askHistory && (
        <div className="mt-2 rounded-xl bg-surface-2 p-3 text-sm">
          <p>Sem o histórico, o Health Connect só deixa ler o que foi gravado a partir de 30 dias antes da primeira permissão.</p>
          <button type="button" onClick={() => void hcRequest(['history']).then(() => look())}
            className="mt-2 h-10 rounded-lg bg-primary px-3 font-bold text-white">Liberar o histórico</button>
        </div>
      )}
    </div>
  );
}
