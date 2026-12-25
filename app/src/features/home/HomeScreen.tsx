import { Icon } from '../../ui/Icon';
import { WatchHomeCard } from '../watch/WatchHomeCard';
import { extraTitle, extrasOn } from '../../domain/date-extras';
import { MeasuresHome } from './MeasuresHome';
import { ActivitySheet } from '../progress/ActivitySheet';
import { activityGroup, activityLabel, durationText } from '../../domain/activities';
import { Fragment, lazy, Suspense, useState, type ReactNode } from 'react';
import { RecapCards } from './RecapCards';
import { WeeklySetsHomeLine } from '../progress/WeeklySetsCard';
import { YearReviewCard } from '../year-review/YearReview';
import { AdventSlot, HolidaySlot } from '../seasonal/SeasonalLayer';
import { addWater, toggleCheckin } from '../../domain/actions';
import { progressCard, todayCard, waterCard, weekStrip, weightCard, type WeightCard as WeightData } from '../../domain/home';
import { useAppStore } from '../../store';
import { useUiStore } from '../../store/ui-store';
import { askRestAlarmPermission } from '../workout/rest-alarm-instance';
import { HomeNotices } from './HomeNotices';
import { SystemBackupNotice } from './SystemBackupNotice';
import { HelpButton } from '../help/HelpButton';
import { homeLayout, type HomeCardId } from '../../domain/home-layout';
import { CardLayoutSheet, useCardLayout } from '../../ui/CardLayoutSheet';
import { TodayWorkouts } from './TodayWorkouts';
import { SantaHat } from '../../ui/SantaHat';
import { streakHatOn } from '../../domain/prizes';
import { TourInvite } from '../help/Tour';
import { IosInstallNotice } from './IosInstallNotice';
import { WeightLogSheet } from './WeightLogSheet';
import { DayNoteSheet, reasonLabel } from './DayNoteSheet';
import { MoveWorkoutSheet, moveDayLabel } from './MoveWorkoutSheet';
import { undoMove } from '../../domain/reschedule';
import { isDeloadDate, setDeloadWeek } from '../../domain/deload';
import { DeloadSuggestionCard } from './DeloadSuggestionCard';
import { toDateKey } from '../../domain/dates';
import { PlanChooser, type ChooserMode } from '../plan/PlanChooser';
import { dayTitle, formatNumber, plural, shortDate } from '../../ui/format';
import { startFreeSession } from '../../domain/session';
import { DAY_FULL_NAMES, trainingDaysPerWeek } from '../../domain/model';

// Z1: o cartão das doses (e a lógica do protocolo) só baixa com a seção ligada
// V15: a conta da recuperação só baixa quando há treino no histórico
// Y37: só baixa quando a pessoa abre
const AnotherWorkoutSheet = lazy(() => import('./AnotherWorkoutSheet').then(m => ({ default: m.AnotherWorkoutSheet })));
const RecoveryTip = lazy(() => import('./RecoveryTip').then(m => ({ default: m.RecoveryTip })));
const HomeDoses = lazy(() => import('../protocol/HomeDoses').then(m => ({ default: m.HomeDoses })));

function greeting(now: Date): string {
  const h = now.getHours();
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

export function HomeScreen() {
  const data = useAppStore(s => s.data);
  const session = useAppStore(s => s.session);
  // fica fora dos cartões: o painel continua montado quando o plano criado muda o cartão de hoje
  const [chooser, setChooser] = useState<ChooserMode>(null);
  const [layout, setLayout] = useCardLayout('tp-inicio-cartoes', homeLayout);
  const [organizing, setOrganizing] = useState(false);
  if (!data) return null;
  const now = new Date();
  const name = data.profile.name.trim().split(/\s+/)[0];
  const card = todayCard(data, now, session);
  // sem plano (primeira abertura), montar o plano vem antes de qualquer aviso
  const planFirst = card.kind === 'no-plan';
  // KT09: treino em andamento também sobe: voltar a ele é o mais provável
  const todayFirst = planFirst || card.kind === 'in-progress';
  const today = <div data-help="hoje"><TodayCard card={card} onChoose={setChooser} /></div>;
  const cards: Record<HomeCardId, ReactNode> = {
    semana: <WeekStrip />,
    hoje: todayFirst ? null : today,
    feitos: <TodayWorkouts />,
    relogio: <WatchHomeCard />,
    doses: data.settings.protocolEnabled ? <Suspense fallback={null}><HomeDoses /></Suspense> : null,
    epoca: <><YearReviewCard /><AdventSlot /><DeloadSuggestionCard /></>,
    plano: <PlanSection onChoose={setChooser} />,
    resumos: <RecapCards />,
    // zeros de quem ainda não começou não ajudam
    progresso: planFirst && !data.workouts.length ? null : <ProgressSection />,
    series: <WeeklySetsHomeLine />,
    peso: <WeightSection card={weightCard(data)} />,
    medidas: <MeasuresHome />,
    agua: <WaterSection />
  };

  return (
    <div className="space-y-4 pt-6">
      <header>
        <p className="text-muted">{greeting(now)}{name ? `, ${name}` : ''}</p>
        <div className="flex items-center gap-2">
          <h1 className="text-3xl font-black tracking-tight">Início</h1>
          <HelpButton />
        </div>
      </header>
      {/* no dia da festa, o cartão vem antes de tudo */}
      <HolidaySlot />
      {todayFirst && today}
      <IosInstallNotice />
      <HomeNotices />
      <SystemBackupNotice />
      <TourInvite />
      {/* Y5: o resto na ordem que a pessoa escolheu (Organizar o Início, no fim da tela) */}
      {homeLayout.visible(layout).map(id => <Fragment key={id}>{cards[id]}</Fragment>)}
      <button type="button" data-help="organizar-inicio" onClick={() => setOrganizing(true)} className="h-11 w-full rounded-xl text-sm font-semibold text-muted">
        Organizar o Início
      </button>
      <CardLayoutSheet open={organizing} title="Organizar o Início" layout={layout} api={homeLayout} onChange={setLayout} onClose={() => setOrganizing(false)}
        omit={data.settings.protocolEnabled ? [] : ['doses']}
        intro="Escolha o que aparece no Início e em que ordem. Esconder não apaga nada; vale só neste aparelho. Os avisos continuam no topo." />
      <PlanChooser mode={chooser} setMode={setChooser} />
    </div>
  );
}

/** Plano ativo com atalhos para editar ou começar outro (modelo, do zero, IA). */
function PlanSection({ onChoose }: { onChoose: (m: ChooserMode) => void }) {
  const data = useAppStore(s => s.data)!;
  const setTab = useUiStore(s => s.setTab);
  const run = useAppStore(s => s.run);
  const plan = data.activePlanId ? data.plans[data.activePlanId] : undefined;
  if (!plan) return null;
  const deload = isDeloadDate(data, toDateKey(new Date()));
  return (
    <section aria-label="Plano de treino" data-help="plano-inicio" className="rounded-2xl border border-line bg-surface p-4">
      <p className="text-xs font-semibold text-muted">Plano de treino</p>
      <h2 className="truncate text-lg font-bold">{plan.name}</h2>
      <p className="text-sm text-muted">{plural(trainingDaysPerWeek(plan), 'dia', 'dias')} por semana</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setTab('plano')} className="min-h-11 rounded-xl bg-surface-2 px-1 py-1 font-bold leading-tight">Editar plano</button>
        <button type="button" onClick={() => onChoose('menu')} className="min-h-11 rounded-xl bg-surface-2 px-1 py-1 font-bold leading-tight">Novo plano</button>
      </div>
      {/* M32: semana leve para recuperar, fora da base da progressão */}
      {deload && (
        <p className="mt-3 rounded-xl bg-surface-2 p-3 text-sm">
          <span className="font-semibold">Semana de deload.</span> Use cerca de 60% da carga e menos séries. Os treinos desta semana ficam no histórico, mas não contam para a progressão.
        </p>
      )}
      <button type="button" onClick={() => run((d, now) => setDeloadWeek(d, !deload, now))}
        className="mt-2 h-11 w-full rounded-xl text-sm font-semibold text-muted">
        {deload ? 'Desmarcar a semana de deload' : 'Marcar esta semana como deload'}
      </button>
    </section>
  );
}

/** N6: semana com os dias treinados e hoje em destaque. */
function WeekStrip() {
  const data = useAppStore(s => s.data)!;
  const days = weekStrip(data, new Date());
  const [noteDay, setNoteDay] = useState<(typeof days)[number] | null>(null);
  // W10: atalho para registrar a atividade do dia sem ir até o Histórico
  const [activityOpen, setActivityOpen] = useState(false);
  return (
    <section aria-label="Esta semana" data-help="semana" className="rounded-2xl border border-line bg-surface p-3">
      <ol className="grid grid-cols-7 gap-1 text-center">
        {days.map(d => {
          // S8 e Y32: dia sem treino aceita uma falta com o motivo, também os que ainda vêm (feriado)
          const canNote = !d.trained;
          const label = `${DAY_FULL_NAMES[d.dayKey]} ${d.dayOfMonth}${d.trained ? ', treinou' : d.note ? `, ${reasonLabel(d.note.reason).toLowerCase()}` : d.planned && !d.future ? ', não treinou' : ''}${d.activities.length ? `, ${d.activities.map(a => activityLabel(a).toLowerCase()).join(' e ')}` : ''}${d.moved === 'out' ? ', treino remarcado' : d.moved === 'in' ? ', treino remarcado para este dia' : ''}${d.extras.length ? `, mais: ${d.extras.join(' e ')}` : ''}${d.today ? ', hoje' : ''}`;
          const body = (
            <>
              <span className={`text-xs font-semibold ${d.today ? 'text-ink' : 'text-faint'}`}>{d.letter}</span>
              <span className={`text-base font-bold tabular-nums ${d.today ? 'text-ink' : 'text-muted'}`}>{d.dayOfMonth}</span>
              {/* W10: dia com atividade (corrida, sauna...) ganha uma marca à parte, ao lado da do treino;
                  Y47: atividade (laranja) e recuperação (roxa) em pontos separados */}
              <span aria-hidden="true" className="flex h-2 items-center gap-0.5">
                <span className={`size-2 rounded-full ${d.trained ? 'bg-success' : d.note ? 'bg-info' : d.planned ? 'border border-line' : 'bg-transparent'}`} />
                {/* Y49: treino a mais marcado para o dia */}
                {d.extras.length > 0 && !d.trained && <span data-dot="extra" className="size-2 rounded-full bg-primary" />}
                {d.activities.some(a => activityGroup(a) === 'atividade') && <span data-dot="atividade" className="size-2 rounded-full bg-warning" />}
                {d.activities.some(a => activityGroup(a) === 'recuperacao') && <span data-dot="recuperacao" className="size-2 rounded-full bg-[#8b5cf6]" />}
              </span>
            </>
          );
          return (
            <li key={d.date} aria-label={label}>
              {canNote ? (
                <button type="button" onClick={() => setNoteDay(d)} aria-label={`${d.note ? 'Ver a falta' : d.today || d.future ? 'Mais treinos ou falta' : 'Registrar falta'} em ${DAY_FULL_NAMES[d.dayKey]} ${d.dayOfMonth}`}
                  className={`flex w-full flex-col items-center gap-1 rounded-xl py-2 ${d.today ? 'bg-surface-2' : ''}`}>{body}</button>
              ) : (
                <div className={`flex flex-col items-center gap-1 rounded-xl py-2 ${d.today ? 'bg-surface-2' : ''}`}>{body}</div>
              )}
            </li>
          );
        })}
      </ol>
      {/* Y47: o que cada ponto quer dizer, quando a semana tem atividade ou recuperação */}
      {days.some(d => d.activities.length || (d.extras.length && !d.trained)) && (
        <p aria-hidden="true" className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-xs text-faint" data-testid="legenda-da-semana">
          <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-success" />treino</span>
          {days.some(d => d.extras.length && !d.trained) && <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-primary" />treino a mais</span>}
          {days.some(d => d.activities.some(a => activityGroup(a) === 'atividade')) && <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-warning" />atividade</span>}
          {days.some(d => d.activities.some(a => activityGroup(a) === 'recuperacao')) && <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-[#8b5cf6]" />recuperação</span>}
        </p>
      )}
      {days.some(d => d.activities.length) && (
        <p className="mt-2 px-1 text-xs text-muted" data-testid="atividades-da-semana">
          {days.filter(d => d.activities.length).map(d => `${DAY_FULL_NAMES[d.dayKey]}: ${d.activities.map(a => `${activityLabel(a).toLowerCase()} (${durationText(a.minutes)})`).join(', ')}`).join(' · ')}
        </p>
      )}
      {/* Y49: os treinos a mais da semana */}
      {days.some(d => d.extras.length) && (
        <p className="mt-2 px-1 text-xs text-muted" data-testid="treinos-a-mais">
          {days.filter(d => d.extras.length).map(d => `${DAY_FULL_NAMES[d.dayKey]}: mais ${d.extras.join(' e ')}`).join(' · ')}
        </p>
      )}
      {days.some(d => d.note) && (
        <p className="mt-2 px-1 text-xs text-muted">
          {days.filter(d => d.note).map(d => `${DAY_FULL_NAMES[d.dayKey]}: ${reasonLabel(d.note!.reason).toLowerCase()}${d.note!.text ? ` (${d.note!.text})` : ''}`).join(' · ')}
        </p>
      )}
      <button type="button" onClick={() => setActivityOpen(true)} className="mt-1 flex min-h-11 w-full items-center justify-center gap-1 rounded-xl text-sm font-semibold text-muted">
        <Icon name="mais" className="size-4" />Registrar atividade ou recuperação
      </button>
      {activityOpen && <ActivitySheet onClose={() => setActivityOpen(false)} />}
      <DayNoteSheet date={noteDay?.date ?? null} title={!noteDay ? '' : noteDay.today || noteDay.future ? `${DAY_FULL_NAMES[noteDay.dayKey]}, ${noteDay.dayOfMonth}` : `Falta: ${DAY_FULL_NAMES[noteDay.dayKey].toLowerCase()}, ${noteDay.dayOfMonth}`} onClose={() => setNoteDay(null)} />
    </section>
  );
}

function TodayCard({ card, onChoose }: { card: ReturnType<typeof todayCard>; onChoose: (m: ChooserMode) => void }) {
  const setTab = useUiStore(s => s.setTab);
  const start = useAppStore(s => s.startWorkout);
  const openSession = useAppStore(s => s.openSession);
  const run = useAppStore(s => s.run);
  const data = useAppStore(s => s.data)!;
  const [moving, setMoving] = useState(false);
  const [noting, setNoting] = useState(false);
  const [another, setAnother] = useState(false);
  const todayNote = data.dayNotes?.[toDateKey(new Date())];

  if (card.kind === 'no-plan') {
    return (
      <section className="rounded-2xl border border-primary bg-surface p-4">
        <h2 className="text-lg font-bold">Comece pelo seu plano</h2>
        <p className="mt-1 text-muted">Responda cinco perguntas e o app monta o seu plano em menos de um minuto; dá para ajustar tudo depois.</p>
        <button type="button" onClick={() => onChoose('guided')} className="mt-4 h-12 w-full rounded-xl bg-primary text-base font-bold text-white">Montar meu plano</button>
        <button type="button" onClick={() => onChoose('templates')} className="mt-2 h-12 w-full rounded-xl bg-surface-2 text-base font-bold">Escolher um modelo</button>
        <button type="button" onClick={() => { askRestAlarmPermission(); if (openSession(startFreeSession(new Date(), crypto.randomUUID()))) setTab('treino'); }}
          className="mt-2 h-12 w-full rounded-xl border border-line font-semibold">Treinar agora, sem plano</button>
        <button type="button" onClick={() => onChoose('menu')} className="mt-1 h-11 w-full rounded-xl text-sm font-semibold text-muted">Criar do zero ou com IA</button>
      </section>
    );
  }
  if (card.kind === 'empty-plan') {
    return (
      <section className="rounded-2xl border border-primary bg-surface p-4">
        <p className="text-xs font-semibold text-muted">{card.name}</p>
        <h2 className="text-lg font-bold">Agora, os exercícios</h2>
        <p className="mt-1 text-muted">Seu plano está criado e vazio. Em Plano, toque em "Adicionar exercício" em cada treino: dá para buscar pelo nome ou escolher pelo grupo muscular.</p>
        <button type="button" onClick={() => setTab('plano')} className="mt-4 h-12 w-full rounded-xl bg-primary text-base font-bold text-white">Adicionar exercícios</button>
      </section>
    );
  }
  if (card.kind === 'in-progress') {
    return (
      <section className="rounded-2xl border border-primary bg-surface p-4">
        <p className="text-xs font-semibold text-muted">Treino em andamento</p>
        <h2 className="text-lg font-bold">{card.title}</h2>
        <p className="text-sm text-muted">{card.setsDone} de {plural(card.setsTotal, 'série', 'séries')}</p>
        <button type="button" onClick={() => setTab('treino')} className="mt-4 h-12 w-full rounded-xl bg-primary text-base font-bold text-white">Continuar treino</button>
      </section>
    );
  }
  if (card.kind === 'rest') {
    const restPlan = data.activePlanId ? data.plans[data.activePlanId] : undefined;
    const today = toDateKey(new Date());
    const restExtras = restPlan ? extrasOn(data, restPlan.id, today).map(k => ({ key: k, title: extraTitle(restPlan, k), done: data.workouts.some(w => w.date === today && w.planId === restPlan.id && w.dayKey === k) })) : [];
    return (
      <section className="rounded-2xl border border-line bg-surface p-4">
        <p className="text-xs font-semibold text-muted">Hoje</p>
        <h2 className="text-lg font-bold">{card.rotation ? 'Descanso da rotação' : 'Dia de descanso'}</h2>
        {/* Y49: dia de descanso no plano, mas com treino a mais marcado para hoje */}
        {restExtras.map(x => (
          <button key={x.key} type="button" onClick={() => { askRestAlarmPermission(); if (data.activePlanId && start(data.activePlanId, x.key)) setTab('treino'); }}
            disabled={x.done} className="mt-3 h-12 w-full rounded-xl bg-primary text-base font-bold text-white disabled:bg-surface-2 disabled:text-success">
            {x.done ? `${x.title}: feito hoje` : `Marcado para hoje: ${x.title}`}
          </button>
        ))}
        {card.next && (
          <p className="mt-1 text-muted">
            Próximo treino {card.next.inDays === 1 ? 'amanhã' : `em ${card.next.inDays} dias`}: {card.next.title}
          </p>
        )}
        {/* T14: o descanso da volta é sugestão; treinar hoje passa direto para o próximo treino */}
        {card.rotation && card.next && (
          <button type="button" onClick={() => { askRestAlarmPermission(); if (data.activePlanId && start(data.activePlanId, card.next!.dayKey)) setTab('treino'); }}
            className="mt-3 h-11 w-full rounded-xl bg-surface-2 text-sm font-semibold">
            Treinar mesmo assim: treino {card.rotation.letter}
          </button>
        )}
        {card.movedTo && (
          <>
            <p className="mt-2 text-sm text-muted">Você remarcou o treino de hoje para {moveDayLabel(card.movedTo)}.</p>
            <button type="button" onClick={() => run((d, now) => undoMove(d, toDateKey(now), now))}
              className="mt-1 h-11 text-sm font-semibold text-primary">
              Desfazer: treinar hoje
            </button>
          </>
        )}
      </section>
    );
  }
  const checkedIn = card.doneToday;
  // V15: os grupos do treino de hoje que ainda se recuperam de um treino recente
  // Y37: o segundo treino fixo do dia (no plano); depois do primeiro, ele vira o botão principal
  const plan = data.activePlanId ? data.plans[data.activePlanId] : undefined;
  const todayKey = toDateKey(new Date());
  const doneDay = (checkedIn && data.checkins[todayKey]?.dayKey) || card.dayKey;
  const secondKey = plan?.days[doneDay]?.second;
  const second = plan && secondKey && plan.days[secondKey]?.exercises.length ? { key: secondKey, title: dayTitle(plan.days[secondKey], secondKey).title } : null;
  const secondDone = !!second && data.workouts.some(w => w.date === todayKey && w.planId === plan?.id && w.dayKey === second.key);
  // Y49: os treinos a mais marcados só para hoje (fora o do dia e o segundo fixo)
  const extras = plan ? extrasOn(data, plan.id, todayKey).filter(k => k !== doneDay && k !== secondKey)
    .map(k => ({ key: k, title: extraTitle(plan, k), done: data.workouts.some(w => w.date === todayKey && w.planId === plan.id && w.dayKey === k) })) : [];
  const later = [...(second ? [second.title] : []), ...extras.map(x => x.title)];
  return (
    <section className={`rounded-2xl border bg-surface p-4 ${checkedIn ? 'border-success/60' : 'border-primary'}`}>
      <p className="text-xs font-semibold text-muted">
        {card.rotation
          ? `${checkedIn ? 'Próximo treino' : `Hoje · treino ${card.rotation.letter}`} · ${card.rotation.done} de ${card.rotation.total} da volta`
          : `Hoje${card.optional ? ' · opcional' : ''}${card.movedFrom ? ` · remarcado de ${moveDayLabel(card.movedFrom)}` : ''}`}
      </p>
      <h2 className="text-lg font-bold leading-snug">{card.title}</h2>
      <p className="text-sm text-muted">{plural(card.exercises, 'exercício', 'exercícios')}{card.focus ? ` · ${card.focus}` : ''}</p>
      {later.length > 0 && !checkedIn && <p className="text-sm text-muted">Depois, no mesmo dia: {later.join(' e ')}</p>}
      {!checkedIn && data.activePlanId && data.workouts.length > 0 && <Suspense fallback={null}><RecoveryTip planId={data.activePlanId} dayKey={card.dayKey} /></Suspense>}
      {checkedIn && (
        <>
          <p className="mt-3 font-semibold text-success">Treino de hoje feito.{card.rotation ? ' Este é o próximo da rotação.' : ''}{secondDone ? ` ${second!.title} também.` : ''}</p>
          {second && !secondDone && (
            <button type="button" onClick={() => { askRestAlarmPermission(); if (plan && start(plan.id, second.key)) setTab('treino'); }}
              className="mt-3 h-12 w-full rounded-xl bg-primary text-base font-bold text-white">
              Começar o segundo treino: {second.title}
            </button>
          )}
          {/* Y49: os treinos a mais marcados para hoje */}
          {extras.filter(x => !x.done).map(x => (
            <button key={x.key} type="button" onClick={() => { askRestAlarmPermission(); if (plan && start(plan.id, x.key)) setTab('treino'); }}
              className={`mt-3 h-12 w-full rounded-xl text-base font-bold ${second && !secondDone ? 'bg-surface-2' : 'bg-primary text-white'}`}>
              Começar também: {x.title}
            </button>
          ))}
          {/* Y37: mais um treino do plano no mesmo dia */}
          <button type="button" onClick={() => setAnother(true)} className="mt-2 h-11 w-full rounded-xl bg-surface-2 text-sm font-semibold">
            Fazer mais um treino hoje
          </button>
          {another && <Suspense fallback={null}><AnotherWorkoutSheet open done={doneDay} onClose={() => setAnother(false)} /></Suspense>}
        </>
      )}
      {checkedIn ? null : (
        <>
          <button type="button" onClick={() => { askRestAlarmPermission(); if (data.activePlanId && start(data.activePlanId, card.dayKey)) setTab('treino'); }}
            className="mt-4 h-12 w-full rounded-xl bg-primary text-base font-bold text-white">
            Começar treino
          </button>
          <button type="button" onClick={() => run((d, now) => toggleCheckin(d, card.dayKey, now))}
            className="mt-2 h-11 w-full rounded-xl text-sm font-semibold text-muted">
            Já treinei hoje, só marcar presença
          </button>
          {!card.rotation && (
            <button type="button" onClick={() => setMoving(true)} className="h-11 w-full rounded-xl text-sm font-semibold text-muted">
              Hoje não dá: remarcar para outro dia
            </button>
          )}
          {/* Y32: falta de hoje (feriado, doente…), à vista no cartão */}
          {todayNote ? (
            <p className="mt-1 flex min-h-11 items-center justify-center gap-2 text-sm">
              <span className="text-info">Falta registrada: {reasonLabel(todayNote.reason).toLowerCase()}{todayNote.text ? ` (${todayNote.text})` : ''}</span>
              <button type="button" onClick={() => setNoting(true)} className="h-11 px-1 font-semibold text-primary">Mudar</button>
            </p>
          ) : (
            <button type="button" onClick={() => setNoting(true)} className="h-11 w-full rounded-xl text-sm font-semibold text-muted">
              Hoje não vou treinar: registrar falta
            </button>
          )}
          <MoveWorkoutSheet open={moving} title={card.title} onClose={() => setMoving(false)} />
          <DayNoteSheet date={noting ? toDateKey(new Date()) : null} title="Falta de hoje" onClose={() => setNoting(false)} />
        </>
      )}
      {checkedIn && (
        <button type="button" onClick={() => run((d, now) => toggleCheckin(d, card.dayKey, now))} className="mt-1 h-11 text-sm font-semibold text-faint">
          Desfazer presença de hoje
        </button>
      )}
    </section>
  );
}

/** N8: sequência, semana e nível em números grandes. */
function ProgressSection() {
  const data = useAppStore(s => s.data)!;
  const card = progressCard(data, new Date());
  const levelPct = card.level.xpToNext ? Math.round((card.level.xpIntoLevel / card.level.xpToNext) * 100) : 100;
  return (
    <section aria-label="Progresso" className="rounded-2xl border border-line bg-surface p-4">
      <dl className="grid grid-cols-3 gap-2 text-center">
        <div><dt className="text-xs font-semibold text-muted">Sequência</dt>
          <dd className="relative text-2xl font-black tabular-nums">
            {/* Y17: o gorrinho de Natal, presente do calendário do advento */}
            {streakHatOn(data.settings) && <SantaHat className="pointer-events-none absolute -top-3 left-1/2 ml-1 h-5 w-6 -rotate-12" />}
            {card.streak}
          </dd></div>
        <div><dt className="text-xs font-semibold text-muted">Semana</dt><dd className="text-2xl font-black tabular-nums">{card.weekDone}/{card.weekTarget}</dd></div>
        <div><dt className="text-xs font-semibold text-muted">Treinos</dt><dd className="text-2xl font-black tabular-nums">{card.totalWorkouts}</dd></div>
      </dl>
      <p className="mt-3 text-center text-sm text-muted">
        {card.freeMealUnlocked ? 'Refeição livre liberada nesta semana.'
          : `Faltam ${plural(card.freeMealMissing, 'treino', 'treinos')} para liberar a refeição livre.`}
      </p>
      <div className="mt-3">
        <div className="flex justify-between text-sm"><span className="font-bold">Nível {card.level.level}</span><span className="text-muted tabular-nums">{card.level.xpIntoLevel}/{card.level.xpToNext} XP</span></div>
        <div className="mt-1 h-2 rounded-full bg-surface-2" aria-hidden="true"><div className="h-2 rounded-full bg-success" style={{ width: `${levelPct}%` }} /></div>
      </div>
    </section>
  );
}

/** N7: peso com variação, meta e registro direto. */
function WeightSection({ card }: { card: WeightData | null }) {
  const [open, setOpen] = useState(false);
  const deltaTone = card?.towardGoal === null || card?.towardGoal === undefined ? 'text-muted' : card.towardGoal ? 'text-success' : 'text-danger';

  return (
    <section aria-label="Peso" data-help="peso" className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-muted">Peso</p>
          {card ? (
            <p className="text-3xl font-black tabular-nums">{formatNumber(card.current)} <span className="text-base font-bold text-muted">kg</span></p>
          ) : <p className="mt-1 text-muted">Nenhuma pesagem ainda.</p>}
          {card?.delta !== null && card?.delta !== undefined && (
            <p className={`text-sm font-semibold ${deltaTone}`}>{card.delta > 0 ? '+' : ''}{formatNumber(card.delta)} kg desde a anterior</p>
          )}
        </div>
        <button type="button" onClick={() => setOpen(true)} className="h-11 shrink-0 rounded-xl bg-surface-2 px-4 font-bold">+ Registrar</button>
      </div>
      {card && card.target !== null && (
        <p className="mt-2 text-sm text-muted">
          Meta {formatNumber(card.target)} kg · faltam {formatNumber(card.remaining ?? 0)} kg{card.goalPercent !== null ? ` · ${card.goalPercent}% do caminho` : ''}
        </p>
      )}
      {/* O6: diz exatamente o que falta (o peso já existe; falta o alvo) */}
      {card && card.target === null && <p className="mt-2 text-sm text-muted">Sem meta: falta só o peso que você quer atingir, em Progresso → Metas.</p>}
      {card && card.points.length >= 2 && <WeightChart points={card.points} target={card.target} />}
      <WeightLogSheet open={open} onClose={() => setOpen(false)} initial={card?.current ?? null} />
    </section>
  );
}

function WeightChart({ points, target }: { points: { date: string; weight: number }[]; target: number | null }) {
  const W = 300, H = 90, PAD = 8;
  const values = [...points.map(p => p.weight), ...(target ? [target] : [])];
  const min = Math.min(...values) - 0.5, max = Math.max(...values) + 0.5;
  const x = (i: number) => PAD + (i / (points.length - 1)) * (W - 2 * PAD);
  const y = (v: number) => PAD + (1 - (v - min) / (max - min)) * (H - 2 * PAD);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.weight).toFixed(1)}`).join(' ');
  const last = points[points.length - 1]!;
  return (
    <figure className="mt-3">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-24 w-full" role="img" aria-label={`Peso nas últimas ${points.length} pesagens, de ${formatNumber(points[0]!.weight)} a ${formatNumber(last.weight)} kg`}>
        {target && <line x1={PAD} x2={W - PAD} y1={y(target)} y2={y(target)} stroke="var(--color-success)" strokeDasharray="4 4" strokeWidth={1.5} />}
        <path d={path} fill="none" stroke="var(--color-primary)" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(points.length - 1)} cy={y(last.weight)} r={4} fill="var(--color-primary)" />
      </svg>
      <figcaption className="flex justify-between text-xs text-faint"><span>{shortDate(points[0]!.date)}</span>{target && <span className="text-success">— meta</span>}<span>{shortDate(last.date)}</span></figcaption>
    </figure>
  );
}

/** Água do dia com atalhos de copo e garrafa (O22). */
function WaterSection() {
  const data = useAppStore(s => s.data)!;
  const run = useAppStore(s => s.run);
  const card = waterCard(data, new Date());
  if (!card) return null;
  const add = (ml: number) => run((d, now) => addWater(d, ml, now));
  return (
    <section aria-label="Água" data-help="agua" className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-baseline justify-between">
        <p className="text-xs font-semibold text-muted">Água hoje</p>
        <p className="text-sm text-muted tabular-nums">{formatNumber(card.ml / 1000)} de {formatNumber(card.target / 1000)} L</p>
      </div>
      <div className="mt-2 h-2 rounded-full bg-surface-2" aria-hidden="true"><div className="h-2 rounded-full bg-info" style={{ width: `${card.percent}%` }} /></div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => add(-250)} disabled={card.ml === 0} className="h-11 flex-auto rounded-xl px-2 bg-surface-2 font-bold disabled:opacity-40">−250 ml</button>
        <button type="button" onClick={() => add(250)} className="h-11 flex-auto rounded-xl px-2 bg-surface-2 font-bold">+ Copo</button>
        <button type="button" onClick={() => add(500)} className="h-11 flex-auto rounded-xl px-2 bg-surface-2 font-bold">+ Garrafa</button>
      </div>
    </section>
  );
}
