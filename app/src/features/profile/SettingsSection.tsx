import { DumbbellsField } from './DumbbellsField';
import { WatchSettings } from '../watch/WatchSettings';
import { useEffect, useState } from 'react';
import { updateSettings } from '../../domain/actions';
import { errorReport, useErrorLog } from '../../platform/error-log';
import { problemReportUrl } from '../../platform/problem-report';
import { loadSourceOf, type LoadSource, type Settings } from '../../domain/model';
import { useAppStore } from '../../store';
import { NumberField } from '../../ui/NumberField';
import { DurationWheel } from '../../ui/DurationWheel';
import type { WeekStart } from '../../domain/dates';
import { WarmupRampEditor } from './WarmupRampEditor';
import { searchSettings, type SettingEntry } from '../../data/settings-index';
import { flashFirst } from '../help/help-nav';
import { formatClock } from '../../ui/format';
import { Icon } from '../../ui/Icon';
import { Card, INPUT } from './profile-ui';
import { AlarmSettings } from './AlarmSettings';
import { UpdateControls } from './UpdateOffer';
import { WhatsNewButton } from './WhatsNew';
import { CreditsButton } from './Credits';
import { NativeAboutButton } from './NativeAbout';
import { TestReportButton } from './TestReport';
import { BaseSwitchCard } from '../recovery/BaseSwitch';
import { ensureNotificationPermission, notificationsAvailable } from '../../platform/notifications';
import { resyncReminders } from '../plan/reminders-sync';
import { parseTrainingTime } from '../../domain/reminders';

/** Perfil → Treino: os mesmos ajustes do painel do treino, mais avisos e semana. */
export function TrainingSettings() {
  const settings = useAppStore(s => s.data?.settings);
  const run = useAppStore(s => s.run);
  if (!settings) return null;
  const set = (patch: Partial<Settings>) => run((d, t) => updateSettings(d, patch, t));
  return (
    <Card title="Treino" help="ajustes-treino">
      <WorkoutSettingsFields />
      <SettingsGroup id="avisos" title="Avisos e semana"
        summary={`Semana começa ${{ seg: 'na segunda', dom: 'no domingo', sab: 'no sábado' }[settings.weekStart ?? 'seg']}${notificationsAvailable() ? ` · lembrete ${settings.trainingReminders ? 'ligado' : 'desligado'}` : ''}`}>
        <AlarmSettings />
        {notificationsAvailable() && <ReminderToggle on={!!settings.trainingReminders} set={set} />}
        <WeekStartChoice value={settings.weekStart ?? 'seg'} onChange={v => set({ weekStart: v })} />
        {/* W10 */}
        <Toggle label="Dia com atividade registrada (corrida, futebol…) não quebra a sequência" checked={settings.activitiesKeepStreak ?? false} onChange={v => set({ activitiesKeepStreak: v })} />
      </SettingsGroup>
    </Card>
  );
}

export function AboutCard() {
  return (
    <Card title="Sobre" help="sobre">
      <p className="text-sm text-muted">Versão {__APP_VERSION__}. Ilustrações dos exercícios: Everkinetic (CC BY-SA 4.0), detalhes em Créditos e licenças.</p>
      <NativeAboutButton />
      <UpdateControls />
      {/* os atalhos lado a lado, com espaço entre eles (antes saíam grudados) */}
      <div className="flex flex-wrap gap-x-5 gap-y-1">
        <WhatsNewButton />
        <CreditsButton />
        <TestReportButton />
        <ErrorLogButton />
        <ReportProblemLink />
      </div>
      <BaseSwitchCard />
    </Card>
  );
}

const OPEN_KEY = 'tp-ajustes-abertos';
const OPEN_SETTING_EVENT = 'abrir-ajuste';

/** Y21: busca nos ajustes: acha pelo nome ou por outras palavras e leva até a linha. */
export function SettingsSearch() {
  const [query, setQuery] = useState('');
  const hits = searchSettings(query);
  const go = (e: SettingEntry) => {
    setQuery('');
    if (e.group) window.dispatchEvent(new CustomEvent(OPEN_SETTING_EVENT, { detail: e.group }));
    const key = (e.find ?? e.label).replace(/"/g, '\\"');
    void flashFirst([`[data-ajuste="${key}"]`, `[aria-label="${key}"]`, ...(e.group ? [`[data-help="${e.group}"]`] : []), ...(e.anchor ? [`[data-help="${e.anchor}"]`] : [])], { exact: 2, exactMs: 600 });
  };
  return (
    <section aria-label="Buscar nos ajustes" data-help="buscar-ajustes" className="mt-4">
      <input type="search" value={query} onChange={e => setQuery(e.target.value)} aria-label="Buscar nos ajustes"
        placeholder="Buscar nos ajustes: tela, alarme, backup…" className={`${INPUT} mt-0`} />
      {query.trim() && (
        hits.length ? (
          <ul aria-label="Ajustes encontrados" className="mt-2 divide-y divide-line rounded-2xl border border-line bg-surface">
            {hits.map(h => (
              <li key={h.label}>
                <button type="button" onClick={() => go(h)} className="block min-h-12 w-full px-4 py-2 text-left">
                  <span className="block font-semibold">{h.label}</span>
                  <span className="block text-sm text-muted">{h.where}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : <p role="status" className="mt-2 text-sm text-muted">Nenhum ajuste com "{query.trim()}". Tente outra palavra ou veja a Ajuda (o ? no topo).</p>
      )}
    </section>
  );
}
const loadOpen = (): string[] => { try { const v: unknown = JSON.parse(localStorage.getItem(OPEN_KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []; } catch { return []; } };
const saveOpen = (ids: string[]) => { try { localStorage.setItem(OPEN_KEY, JSON.stringify(ids)); } catch { /* sem armazenamento: abre fechado da próxima vez */ } };

/**
 * X5: um bloco de ajustes que abre e fecha. Fechado, mostra só o título e um resumo de como está;
 * o que a pessoa deixou aberto fica aberto neste aparelho.
 */
export function SettingsGroup({ id, title, summary, children, startOpen = false }: { id: string; title: string; summary: string; children: React.ReactNode; startOpen?: boolean }) {
  const [open, setOpen] = useState(() => startOpen || loadOpen().includes(id));
  // Y21: a busca nos ajustes abre o bloco do ajuste escolhido
  useEffect(() => {
    const onOpen = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== id) return;
      setOpen(true);
      saveOpen([...loadOpen().filter(x => x !== id), id]);
    };
    window.addEventListener(OPEN_SETTING_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_SETTING_EVENT, onOpen);
  }, [id]);
  const toggle = () => {
    const next = !open;
    setOpen(next);
    const ids = loadOpen().filter(x => x !== id);
    saveOpen(next ? [...ids, id] : ids);
  };
  return (
    <section data-help={id} className="border-t border-line first:border-t-0">
      <h3>
        <button type="button" onClick={toggle} aria-expanded={open} aria-controls={`ajustes-${id}`}
          className="flex min-h-14 w-full items-center gap-3 py-2 text-left">
          <span className="min-w-0 flex-1">
            <span className="block font-bold">{title}</span>
            {!open && <span className="block truncate text-sm text-muted">{summary}</span>}
          </span>
          <Icon name={open ? 'subir' : 'descer'} className="size-5 shrink-0 text-faint" />
        </button>
      </h3>
      {open && <div id={`ajustes-${id}`} className="pb-3">{children}</div>}
    </section>
  );
}

const onOff = (labels: [boolean, string][]) => {
  const on = labels.filter(([v]) => v).map(([, l]) => l);
  return on.length ? on.join(', ') : 'tudo desligado';
};

/**
 * Ajustes do treino em si: aparecem em Perfil → Treino e no painel aberto durante o treino (R5),
 * para mudar descanso, som ou o gesto sem sair da sessão. X5: em blocos (Descanso, Carga e
 * progressão, Durante o treino, Recordes e volume, Ilustrações); `openFirst` abre o Descanso.
 */
export function WorkoutSettingsFields({ openFirst = false }: { openFirst?: boolean }) {
  const settings = useAppStore(s => s.data?.settings);
  const run = useAppStore(s => s.run);
  if (!settings) return null;
  const set = (patch: Partial<Settings>) => run((d, t) => updateSettings(d, patch, t));
  const toggle = (k: 'restAutoStart' | 'restSound' | 'restVibrate', label: string) =>
    <Toggle label={label} checked={settings[k]} onChange={v => set({ [k]: v })} />;
  const source = LOAD_SOURCES.find(o => o.id === loadSourceOf(settings))?.label ?? '';
  const during: boolean[] = [settings.swipeSets ?? true, settings.compareSets ?? true, settings.previewBeforeStart ?? false, settings.autoHold ?? true,
    settings.autoNextExercise ?? false, settings.offerLeftovers ?? true, settings.keepScreenOn ?? true, settings.weighBeforeWorkout ?? false, settings.dailyForm ?? false];
  return (
    <>
      <SettingsGroup id="descanso" title="Descanso" startOpen={openFirst}
        summary={`${formatClock(settings.restSeconds)} · ${onOff([[settings.restAutoStart, 'começa sozinho'], [settings.restSound, 'som'], [settings.restVibrate, 'vibra']])}`}>
        <div>
          <p className="text-sm font-semibold text-muted">Descanso padrão</p>
          {/* R3: roda de minutos e segundos; o domínio mantém o descanso entre 15 s e 10 min */}
          <DurationWheel label="Descanso padrão" seconds={settings.restSeconds} min={15} max={600} onChange={n => set({ restSeconds: n })} />
        </div>
        <WarmupRestChoice value={settings.warmupRest} onChange={v => set({ warmupRest: v })} />
        {toggle('restAutoStart', 'Iniciar o descanso ao marcar a série')}
        {toggle('restSound', 'Som no fim do descanso')}
        {toggle('restVibrate', 'Vibrar no fim do descanso')}
        {/* M21: só o APK tem a barra de notificações */}
        {notificationsAvailable() && (
          <Toggle label="Contagem na barra de notificações (−15s, +15s e Pular sem abrir o app)" checked={settings.restCountdown !== false}
            onChange={v => { set({ restCountdown: v }); if (v) void ensureNotificationPermission(true).catch(() => undefined); }} />
        )}
      </SettingsGroup>

      <SettingsGroup id="carga" title="Carga e progressão"
        summary={`${source}${settings.autoWarmup ? ' · aquecimento automático' : ''} · exercício novo ${settings.newExerciseSets ?? 3} × ${settings.newExerciseReps ?? 10}`}>
        <LoadSourceChoice value={loadSourceOf(settings)} onChange={v => set({ loadSource: v, autoProgression: v === 'auto' })} />
        {/* V8: rampa nos compostos (barra × 10, 40%, 60%, 80%), que acompanha a carga do dia */}
        <Toggle label="Aquecimento automático nos exercícios compostos (supino, agachamento, terra, remada…)" checked={settings.autoWarmup ?? false} onChange={v => set({ autoWarmup: v })} />
        {/* Y7: os passos da rampa */}
        {settings.autoWarmup && <WarmupRampEditor value={settings.warmupRamp} onChange={v => set({ warmupRamp: v })} />}
        <Toggle label="Botões de ajuste de carga no treino" checked={settings.weightButtons ?? true} onChange={v => set({ weightButtons: v })} />
        {/* Y48: a carga com halteres anda nos halteres que existem */}
        <DumbbellsField value={settings.dumbbells} onChange={v => set({ dumbbells: v })} />
        {/* W14: com quanto um exercício novo começa */}
        <div className="flex min-h-12 items-center justify-between gap-3">
          <span className="font-semibold">Exercício novo começa com</span>
          <span className="flex shrink-0 items-center gap-1 text-sm text-muted">
            <span className="w-14"><NumberField label="Séries de exercício novo" value={settings.newExerciseSets ?? 3} onChange={n => { if (n >= 1 && n <= 20) set({ newExerciseSets: Math.round(n) }); }} /></span>
            ×
            <span className="w-14"><NumberField label="Repetições de exercício novo" value={settings.newExerciseReps ?? 10} onChange={n => { if (n >= 1 && n <= 100) set({ newExerciseReps: Math.round(n) }); }} /></span>
          </span>
        </div>
        {/* W9: sugestão de semana de deload */}
        <Toggle label="Sugerir deload quando as cargas caem ou o check-in anda ruim" checked={settings.deloadSuggest ?? true} onChange={v => set({ deloadSuggest: v })} />
        <label className="flex min-h-12 items-center justify-between gap-3">
          <span className="font-semibold">Sugerir deload a cada</span>
          <select value={settings.deloadEvery ?? 0} onChange={e => set({ deloadEvery: Number(e.target.value) })} aria-label="Sugerir deload a cada"
            className="h-11 shrink-0 rounded-xl border border-line bg-surface-2 px-2 text-base text-ink">
            {[[0, 'Nunca'], [4, '4 semanas'], [5, '5 semanas'], [6, '6 semanas'], [8, '8 semanas']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
      </SettingsGroup>

      <SettingsGroup id="durante" title="Durante o treino"
        summary={`${during.filter(Boolean).length} de ${during.length} ligados · "Ainda treinando?" ${settings.forgottenMinutes === 0 ? 'nunca' : `em ${settings.forgottenMinutes ?? 45} min`}`}>
        <Toggle label="Deslizar para apagar (esquerda) ou copiar (direita): séries, exercícios do plano, pesagens e treinos do histórico" checked={settings.swipeSets ?? true} onChange={v => set({ swipeSets: v })} />
        <Toggle label="Comparar cada série com a última vez (↑ = ↓)" checked={settings.compareSets ?? true} onChange={v => set({ compareSets: v })} />
        <Toggle label="Abrir o treino numa prévia, com Começar embaixo" checked={settings.previewBeforeStart ?? false} onChange={v => set({ previewBeforeStart: v })} />
        <Toggle label="Prancha e isometrias começam sozinhas (3, 2, 1) depois do descanso" checked={settings.autoHold ?? true} onChange={v => set({ autoHold: v })} />
        <Toggle label="Ir ao próximo exercício quando o descanso da última série acabar" checked={settings.autoNextExercise ?? false} onChange={v => set({ autoNextExercise: v })} />
        <Toggle label="Oferecer os exercícios que ficaram para trás no treino anterior" checked={settings.offerLeftovers ?? true} onChange={v => set({ offerLeftovers: v })} />
        {/* W4: treino esquecido aberto */}
        <label className="flex min-h-12 items-center justify-between gap-3">
          <span className="font-semibold">Perguntar "Ainda treinando?" depois de</span>
          <select value={settings.forgottenMinutes ?? 45} onChange={e => set({ forgottenMinutes: Number(e.target.value) })} aria-label="Perguntar se ainda está treinando depois de"
            className="h-11 shrink-0 rounded-xl border border-line bg-surface-2 px-2 text-base text-ink">
            {[[30, '30 min'], [45, '45 min'], [60, '60 min'], [90, '90 min'], [0, 'Nunca']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        {/* M22: esforço de cada série, no menu da série (toque no número) */}
        <label className="flex min-h-12 items-center justify-between gap-3">
          <span><span className="block font-semibold">Anotar o esforço de cada série</span>
            <span className="block text-sm text-muted">No menu da série; não muda a progressão</span></span>
          <select value={settings.effortScale ?? ''} onChange={e => set({ effortScale: (e.target.value || undefined) as Settings['effortScale'] })} aria-label="Anotar o esforço de cada série"
            className="h-11 shrink-0 rounded-xl border border-line bg-surface-2 px-2 text-base text-ink">
            <option value="">Não</option><option value="rir">RIR</option><option value="rpe">RPE</option>
          </select>
        </label>
        <Toggle label="Manter a tela ligada no treino" checked={settings.keepScreenOn ?? true} onChange={v => set({ keepScreenOn: v })} />
        <Toggle label="Pedir o peso do dia ao começar o treino" checked={settings.weighBeforeWorkout ?? false} onChange={v => set({ weighBeforeWorkout: v })} />
        {/* W2: sono, energia, dor e estresse; num dia puxado, oferece ir mais leve */}
        <Toggle label="Check-in do dia ao começar o treino (sono, energia, dor, estresse)" checked={settings.dailyForm ?? false} onChange={v => set({ dailyForm: v })} />
      </SettingsGroup>

      <SettingsGroup id="recordes" title="Recordes e volume"
        summary={onOff([[settings.recordTrophies ?? true, 'troféu no recorde'], [settings.recordHints ?? true, 'quanto falta'], [settings.volumeWarmup ?? false, 'aquecimento no volume'], [settings.volumeBodyweight ?? false, 'peso do corpo no volume']])}>
        {/* W8: recorde na hora e quanto falta */}
        <Toggle label="Troféu na série que bate um recorde" checked={settings.recordTrophies ?? true} onChange={v => set({ recordTrophies: v })} />
        <Toggle label="Mostrar quanto falta para o recorde na próxima série" checked={settings.recordHints ?? true} onChange={v => set({ recordHints: v })} />
        {/* T22 e V13: só a conta do volume; recordes e progressão não mudam */}
        <Toggle label="Contar o aquecimento no volume" checked={settings.volumeWarmup ?? false} onChange={v => set({ volumeWarmup: v })} />
        <Toggle label="Contar o peso do corpo no volume de barra fixa e paralelas" checked={settings.volumeBodyweight ?? false} onChange={v => set({ volumeBodyweight: v })} />
      </SettingsGroup>

      <SettingsGroup id="ilustracoes" title="Ilustrações"
        summary={(settings.showIllustrations ?? true) ? `No treino, tamanho ${{ small: 'pequeno', medium: 'médio', large: 'grande' }[settings.illustrationSize ?? 'medium']}` : 'Escondidas'}>
        <Toggle label="Mostrar ilustrações dos exercícios" checked={settings.showIllustrations ?? true} onChange={v => set({ showIllustrations: v })} />
        {(settings.showIllustrations ?? true) && (
          <div className="py-2">
            <p className="text-sm font-semibold text-muted">Tamanho da ilustração</p>
            <div role="radiogroup" aria-label="Tamanho da ilustração" className="mt-1 flex flex-wrap gap-1 rounded-xl bg-surface-2 p-1">
              {([['small', 'Pequena'], ['medium', 'Média'], ['large', 'Grande']] as const).map(([id, label]) => {
                const on = (settings.illustrationSize ?? 'medium') === id;
                return (
                  <button key={id} type="button" role="radio" aria-checked={on} onClick={() => set({ illustrationSize: id })}
                    className={`min-h-11 flex-auto rounded-lg px-2 text-sm font-semibold ${on ? 'bg-primary text-white' : 'text-muted'}`}>{label}</button>
                );
              })}
            </div>
          </div>
        )}
      </SettingsGroup>
      {/* relógio pelo Health Connect (só no APK) */}
      <WatchSettings />
    </>
  );
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label data-ajuste={label} className="flex min-h-12 items-center justify-between gap-3">
      <span className="font-semibold">{label}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={e => onChange(e.target.checked)} className="size-6 shrink-0 accent-[var(--color-primary)]" />
    </label>
  );
}

function ErrorLogButton() {
  const entries = useErrorLog(s => s.entries);
  const [copied, setCopied] = useState(false);
  if (!entries.length) return null;
  return (
    <button type="button" className="h-11 font-semibold text-primary" onClick={() => {
      navigator.clipboard.writeText(errorReport(entries, __APP_VERSION__, navigator.userAgent)).then(() => setCopied(true), () => setCopied(false));
    }}>
      {copied ? 'Registro copiado' : `Copiar registro de erros (${entries.length})`}
    </button>
  );
}

/** Y6: abre o formulário de problema do GitHub no navegador, já com a versão, o aparelho e os últimos erros. */
function ReportProblemLink() {
  const entries = useErrorLog(s => s.entries);
  return (
    <a href={problemReportUrl(__APP_VERSION__, navigator.userAgent, entries)} target="_blank" rel="noreferrer"
      className="flex h-11 items-center font-semibold text-primary">Relatar um problema</a>
  );
}

/** M19: em que dia a semana começa (faixa do Início, meta da semana, gráficos e deload). */
function WeekStartChoice({ value, onChange }: { value: WeekStart; onChange: (v: WeekStart) => void }) {
  return (
    <div className="py-2">
      <p className="text-sm font-semibold text-muted">A semana começa na</p>
      <div role="radiogroup" aria-label="A semana começa na" className="mt-1 flex flex-wrap gap-1 rounded-xl bg-surface-2 p-1">
        {([['seg', 'Segunda'], ['dom', 'Domingo'], ['sab', 'Sábado']] as const).map(([id, label]) => (
          <button key={id} type="button" role="radio" aria-checked={value === id} onClick={() => onChange(id)}
            className={`min-h-11 flex-auto rounded-lg px-2 text-sm font-semibold ${value === id ? 'bg-primary text-white' : 'text-muted'}`}>{label}</button>
        ))}
      </div>
      <p className="mt-1 text-xs text-faint">Vale para a semana do Início, a meta de treinos da semana, a refeição livre e os gráficos por semana.</p>
    </div>
  );
}

function ReminderToggle({ on, set }: { on: boolean; set: (patch: Partial<Settings>) => void }) {
  const plan = useAppStore(s => (s.data?.activePlanId ? s.data.plans[s.data.activePlanId] : undefined));
  const hasTime = !!plan && !!parseTrainingTime(plan.trainingTime);
  const [denied, setDenied] = useState(false);
  return (
    <>
      <Toggle label="Lembrete nos dias de treino" checked={on} onChange={async v => {
        if (v && !(await ensureNotificationPermission(true))) { setDenied(true); return; }
        setDenied(false);
        set({ trainingReminders: v });
        if (v) resyncReminders();
      }} />
      {on && !hasTime && <p className="text-xs text-warning">Defina o horário do treino em Plano → Planos para receber o lembrete.</p>}
      {on && hasTime && <p className="text-xs text-faint">Às {plan!.trainingTime}, nos dias de treino do plano. Não toca no dia em que você já treinou nem no dia marcado como sem treino.</p>}
      {denied && <p className="text-xs text-warning">Permissão de notificações não concedida.</p>}
    </>
  );
}

const LOAD_SOURCES: { id: LoadSource; label: string; hint: string }[] = [
  { id: 'auto', label: 'Sugerida', hint: 'A progressão automática sugere a carga pelo histórico e diz o porquê.' },
  { id: 'last', label: 'Última vez', hint: 'Repete a carga da última vez, com as repetições do plano.' },
  { id: 'plan', label: 'Do plano', hint: 'Usa a carga e as repetições escritas no plano.' }
];

/** T6: descanso depois de uma série de aquecimento: igual às outras, nenhum ou um tempo próprio. */
function WarmupRestChoice({ value, onChange }: { value: number | undefined; onChange: (v: number | undefined) => void }) {
  const mode = value === undefined ? 'same' : value === 0 ? 'none' : 'own';
  const options = [['same', 'Igual'], ['none', 'Sem'], ['own', 'Próprio']] as const;
  return (
    <div className="py-2">
      <p className="text-sm font-semibold text-muted">Descanso depois do aquecimento</p>
      <div role="radiogroup" aria-label="Descanso depois do aquecimento" className="mt-1 flex flex-wrap gap-1 rounded-xl bg-surface-2 p-1">
        {options.map(([id, label]) => (
          <button key={id} type="button" role="radio" aria-checked={mode === id}
            onClick={() => onChange(id === 'same' ? undefined : id === 'none' ? 0 : (value || 45))}
            className={`min-h-11 flex-auto rounded-lg px-2 text-sm font-semibold ${mode === id ? 'bg-primary text-white' : 'text-muted'}`}>{label}</button>
        ))}
      </div>
      {mode === 'own' && <DurationWheel label="Descanso depois do aquecimento" seconds={value!} min={15} max={600} onChange={onChange} />}
      <p className="mt-1 text-xs text-faint">{mode === 'same' ? 'Usa o mesmo descanso das outras séries.' : mode === 'none' ? 'Marcar uma série de aquecimento não começa o descanso.' : 'Vale para todos os exercícios.'}</p>
    </div>
  );
}

/** M13: de onde vêm carga e repetições ao abrir o treino. */
function LoadSourceChoice({ value, onChange }: { value: LoadSource; onChange: (v: LoadSource) => void }) {
  return (
    <div className="py-2">
      <p className="text-sm font-semibold text-muted">Carga ao abrir o treino</p>
      <div role="radiogroup" aria-label="Carga ao abrir o treino" className="mt-1 flex flex-wrap gap-1 rounded-xl bg-surface-2 p-1">
        {LOAD_SOURCES.map(o => (
          <button key={o.id} type="button" role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)}
            className={`min-h-11 flex-auto rounded-lg px-2 text-sm font-semibold ${value === o.id ? 'bg-primary text-white' : 'text-muted'}`}>
            {o.label}
          </button>
        ))}
      </div>
      <p className="mt-1 text-xs text-faint">{LOAD_SOURCES.find(o => o.id === value)?.hint}</p>
    </div>
  );
}
