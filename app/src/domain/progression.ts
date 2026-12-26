// Progressão automática de carga (M10–M12). Regras em docs/dev/progressao.md.
// Função pura: a sugestão sai do histórico a cada treino, nada é gravado.
import type { PlanExercise, Workout, WorkoutEntry } from './model';
import { isAssisted } from './assisted';
import { addDays } from './dates';
import { progressionWorkouts } from './deload';
import { TECHNIQUE_LABEL } from './finisher';
import { easier, fitLoad, isBodyweight, loadText } from './load';
import { sessionsOf, straightSets } from './workouts';

export { isBodyweight } from './load';

export const DEFAULT_INCREMENT = 2.5;
/** Sessões seguidas na mesma carga, sem evoluir, que pedem deload. */
const STALL_SESSIONS = 3;
/** No máximo uma subida de carga por exercício a cada tantos dias (uma por semana). */
export const MIN_DAYS_BETWEEN_UPS = 7;
/**
 * B5: a partir de quantos dias sem o exercício o app não sobe sozinho e pergunta. Valor provisório,
 * de cautela: falta a revisão de um profissional (docs/dev/progressao.md).
 */
export const RETURN_DAYS = 28;
/** Y23: RPE a partir do qual a série foi sem reserva (RIR 0) e até onde ela foi folgada (RIR 3 ou mais). */
const NO_RESERVE_RPE = 10;
const EASY_RPE = 7;
/** Sem incremento escolhido: cargas leves sobem 1 kg; a partir daqui, 2,5 kg. */
const LIGHT_LOAD = 20;

/** Quanto subir: o escolhido no exercício ou, sem escolha, 1 kg abaixo de 20 kg e 2,5 kg a partir daí. */
export function incrementFor(t: Pick<PlanExercise, 'increment'>, weight: number): number {
  if (t.increment && t.increment > 0) return t.increment;
  return weight < LIGHT_LOAD ? 1 : DEFAULT_INCREMENT;
}

export type ProgressionKind = 'first' | 'up' | 'keep' | 'deload';

export interface Progression {
  kind: ProgressionKind;
  weight: number;
  reps: number;
  /** Linha explicando o porquê; vazia na primeira vez. */
  reason: string;
  /** B5: volta depois de uma pausa: abre na carga de antes e a pessoa escolhe manter, subir ou ir mais leve. */
  pause?: { days: number; up?: number; down?: number };
}

/** KT14: o motivo sem texto, igual ao `Reason` do Kotlin (tests/contratos/treino). Não é gravado. */
export type ReasonCode = 'FIRST' | 'RETURN_AFTER_PAUSE' | 'OTHER_RANGE' | 'OLD_RECORD' | 'REACHED_WITH_FAILURE' | 'REACHED_WITHOUT_RESERVE'
  | 'MORE_LOAD' | 'LESS_ASSISTANCE' | 'NO_ASSISTANCE' | 'MORE_REPS' | 'LAST_STEP' | 'TOO_SOON' | 'FEWER_SETS' | 'AIM_FOR_REPS' | 'STALLED' | 'STALLED_AT_MINIMUM';
export type Decision = Progression & { code: ReasonCode };

type Target = Pick<PlanExercise, 'sets' | 'reps' | 'weight' | 'repMin' | 'repMax' | 'increment'> & Partial<Pick<PlanExercise, 'backoff' | 'finisher'>> & {
  /** M10: progressão linear do plano: reps fixas no topo, a carga sobe a cada treino completo. */
  linear?: boolean;
  /** Os pesos que existem: a pilha da máquina ou os halteres da pessoa (T23, Y48). */
  stack?: number[] | undefined;
  owned?: 'pilha' | 'halteres' | undefined;
  /** O mesmo exercício está no plano com outra faixa ou método: de qual posição é cada registro. */
  position?: PositionOf | undefined;
};
export type PositionOf = (workout: Workout, entry: WorkoutEntry) => 'same' | 'other' | 'unknown';

export function repRange(t: Pick<PlanExercise, 'reps' | 'repMin' | 'repMax'>): { min: number; max: number } {
  const min = t.repMin && t.repMin > 0 ? t.repMin : t.reps;
  const max = t.repMax && t.repMax >= min ? t.repMax : Math.max(min, t.reps);
  return { min, max };
}

type RangeTarget = Pick<PlanExercise, 'reps' | 'repMin' | 'repMax'>;
type RangePatch = { reps: number; repMin: number; repMax: number };

/** Os dois números como gravados, sem a correção do repRange: é o que os campos mostram enquanto se digita. */
export function rangeFields(t: RangeTarget): { min: number; max: number } {
  return { min: t.repMin && t.repMin > 0 ? t.repMin : t.reps, max: t.repMax && t.repMax > 0 ? t.repMax : t.reps };
}

const rangePatch = (min: number, max: number): RangePatch => {
  const repMin = Math.max(1, Math.round(min)), repMax = Math.max(1, Math.round(max));
  return { reps: Math.max(repMin, repMax), repMin, repMax };
};

/**
 * Um dos limites da faixa a cada tecla. O outro limite não muda: apagar o "2" de "12" grava 1
 * de passagem, e corrigir isso agora puxaria o campo para o mínimo enquanto se digita.
 */
export function editRange(t: RangeTarget, side: 'min' | 'max', value: number): RangePatch {
  const f = rangeFields(t);
  return side === 'min' ? rangePatch(value, f.max) : rangePatch(f.min, value);
}

/** Ao sair do campo: se os limites ficaram invertidos, o outro acompanha o que acabou de ser digitado. */
export function settleRange(t: RangeTarget, side: 'min' | 'max'): RangePatch | null {
  const { min, max } = rangeFields(t);
  if (min <= max) return null;
  return side === 'min' ? rangePatch(min, min) : rangePatch(max, max);
}

/** Y34: falha que não estava no plano (a do plano é o objetivo da série, não sinal de carga pesada). */
/** "nas 3 séries"; uma só é a principal do back-off (Y40). */
const inSets = (n: number, backoff: unknown) => (backoff ? 'na série principal' : n === 1 ? 'na série' : `nas ${n} séries`);
const unplannedFailure = (s: { failure?: true; amrap?: true }) => !!s.failure && !s.amrap;

// cargas em centésimos: 41,25 kg (anilhas de 1,25) existe; arredondar em décimos dava 41,3
const roundKg = (n: number) => Math.round(n * 100) / 100;
const kg = (n: number) => `${String(roundKg(n)).replace('.', ',')} kg`;

/** M49: drop-set e rest-pause não entram na referência; Y40: nem os back-off (só a principal decide). */
const mainSets = (entry: WorkoutEntry) => straightSets(entry).filter(s => !s.backoff);

/** Carga de referência da sessão (última série de trabalho) e as séries feitas com ela. */
function reference(entry: WorkoutEntry) {
  const sets = mainSets(entry);
  const weight = sets.length ? sets[sets.length - 1]!.weight : 0;
  return { weight, sets, atWeight: sets.filter(s => s.weight === weight) };
}

/**
 * Estagnação: as últimas sessões na mesma carga, nenhuma no topo, o total de repetições sem crescer
 * e a última com alguma série abaixo do começo da faixa. Ficar no começo da faixa (o que o treino
 * já preenche) não é estagnar: é a carga certa, ainda sem subir.
 */
function stalled(history: WorkoutEntry[], weight: number, min: number, max: number, planned: number): boolean {
  if (history.length < STALL_SESSIONS) return false;
  const lastN = history.slice(-STALL_SESSIONS).map(reference);
  if (lastN.some(r => r.weight !== weight || r.atWeight.length >= planned && r.atWeight.every(s => s.reps >= max))) return false;
  // B6: 3 séries num dia e 2 no outro: a soma de repetições não diz nada
  if (lastN.some(r => r.atWeight.length !== lastN[0]!.atWeight.length)) return false;
  const total = (r: ReturnType<typeof reference>) => r.atWeight.reduce((n, s) => n + s.reps, 0);
  const lastRef = lastN[lastN.length - 1]!;
  return total(lastRef) <= total(lastN[0]!) && lastRef.atWeight.some(s => s.reps < min);
}

const DAY_MS = 86_400_000;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00`) - Date.parse(`${from}T12:00:00`)) / DAY_MS);
const dayMonth = (key: string) => `${key.slice(8, 10)}/${key.slice(5, 7)}`;

/** Data da primeira sessão seguida com a carga de agora (quando a carga mudou pela última vez). */
function weightSince(sessions: { date: string; entry: WorkoutEntry }[], weight: number): string {
  let since = sessions[sessions.length - 1]!.date;
  for (let i = sessions.length - 1; i >= 0 && reference(sessions[i]!.entry).weight === weight; i--) since = sessions[i]!.date;
  return since;
}

/** "Mantém 40 kg" ou, quando a carga da última vez não existe no equipamento, para onde ela foi. */
function hold(key: string, from: number, target: Target): { weight: number; text: string } {
  const { weight } = fitLoad(key, from, from, 'igual', target.stack);
  return { weight, text: weight === from ? `Mantém ${loadText(key, from)}` : `De ${loadText(key, from)} para ${loadText(key, weight)}, o peso mais perto que existe` };
}

/** A5: não há peso mais difícil: mantém e oferece repetições, sem mudar nada sozinho. */
function atLimit(key: string, held: { weight: number; text: string }, target: Target, sets: readonly { reps: number }[], min: number, max: number, planned: number): Decision {
  const what = target.owned === 'halteres' ? 'o seu halter mais pesado' : isAssisted(key) ? 'o último pino da ajuda' : 'o último pino da máquina';
  const more = Math.max(max, Math.min(...sets.map(s => s.reps))) + 1;
  return { code: 'LAST_STEP', kind: 'keep', weight: held.weight, reps: min, reason: `${held.text}: ${max} reps ${inSets(planned, target.backoff)}, e já é ${what}. Para seguir evoluindo, tente ${more} reps.` };
}

type Session = { date: string; entry: WorkoutEntry };

/**
 * KT06: as sessões que servem de base, em ordem. Ficam de fora as mais leves (deload e dia leve), as
 * por tempo e as que só têm técnica ou back-off. Com o exercício em faixas diferentes no plano, valem
 * as desta posição; sem nenhuma, volta o histórico geral com `otherRange` (a pessoa confere a carga).
 */
export function comparableSessions(workouts: readonly Workout[], key: string, target: Pick<Target, 'reps' | 'repMin' | 'repMax' | 'position'>, date: string): { sessions: Session[]; otherRange: boolean } {
  const all = sessionsOf(progressionWorkouts(workouts), key).filter(s => s.workout.date < date && s.entry.mode === 'reps' && mainSets(s.entry).length);
  const out = (list: typeof all, otherRange: boolean) => ({ sessions: list.map(s => ({ date: s.workout.date, entry: s.entry })), otherRange });
  const { position } = target;
  if (!position) return out(all, false);
  const { min, max } = repRange(target);
  const mine = all.filter(s => {
    const from = position(s.workout, s.entry);
    // sem vínculo com o plano, só serve se as repetições cabem nesta faixa
    return from === 'same' || (from === 'unknown' && mainSets(s.entry).every(x => x.reps >= min && x.reps <= max));
  });
  return mine.length ? out(mine, false) : out(all, all.length > 0);
}

/** Um passo mais leve, uns 10%: o incremento abaixo (no assistido, ajuda acima) ou o pino que existe. */
function lighterStep(key: string, weight: number, target: Target) {
  const inc = incrementFor(target, weight);
  const goal = easier(key, weight, 0.1);
  // a folga de 1e-9 evita que 22,5 / 2,5 = 8,9999… ande um degrau a mais
  const round = isAssisted(key) ? Math.ceil(goal / inc - 1e-9) : Math.floor(goal / inc + 1e-9);
  return fitLoad(key, weight, target.stack?.length ? goal : round * inc, 'menos', target.stack);
}

/**
 * Sugestão para o próximo treino do exercício, a partir das sessões anteriores a `date`: a evidência
 * (quais sessões), a qualidade e o esforço dela, a meta e, no fim, o peso que existe e o porquê.
 * `null` quando não há o que sugerir (sem carga em exercício que não é de peso do corpo).
 */
export function suggestProgression(workouts: readonly Workout[], key: string, target: Target, date: string): Progression | null {
  const decision = decideProgression(workouts, key, target, date);
  if (!decision) return null;
  const { code: _code, ...progression } = decision;
  return progression;
}

/** A sugestão com o código do motivo, para comparar com o motor em Kotlin. */
export function decideProgression(workouts: readonly Workout[], key: string, target: Target, date: string): Decision | null {
  const range = repRange(target);
  // linear: sem faixa; as reps do plano (o topo) valem para subir e continuam as mesmas depois
  const { min, max } = target.linear ? { min: range.max, max: range.max } : range;
  const { sessions, otherRange } = comparableSessions(workouts, key, target, date);
  const last = sessions[sessions.length - 1]?.entry;
  // as repetições abrem no começo da faixa: o topo é a meta, não o ponto de partida
  if (!last) return target.weight > 0 ? { code: 'FIRST', kind: 'first', weight: hold(key, target.weight, target).weight, reps: min, reason: '' } : null;

  const ref = reference(last);
  const assisted = isAssisted(key);
  const body = ref.weight <= 0;
  if (body && !isBodyweight(key) && !assisted) return null;
  // Y40: com back-off, só a série principal conta; B2: as da técnica do fim ficam fora da conta
  const planned = target.backoff ? 1 : Math.max(1, target.sets - (target.finisher && target.finisher.sets < target.sets ? target.finisher.sets : 0));
  const did = ref.atWeight.map(s => s.reps);
  // M30: no peso do corpo a meta anda junto com as repetições já feitas
  const goal = body ? Math.max(max, Math.min(...did)) : max;
  const held = body ? { weight: 0, text: `Mantém ${goal} reps` } : hold(key, ref.weight, target);
  const keep = (code: ReasonCode, why: string): Decision => ({ code, kind: 'keep', weight: held.weight, reps: body ? goal : min, reason: why });

  // qualidade e esforço, iguais para carga, ajuda e peso do corpo (B3)
  const full = !last.aggregated && ref.atWeight.length >= planned && did.every(r => r >= goal);
  const failed = ref.atWeight.some(unplannedFailure);
  // Y23: esforço anotado sem reserva (RPE 10 / RIR 0) conta como ir até a falha; a falha do plano, não
  const noReserve = ref.atWeight.some(s => !s.amrap && (s.rpe ?? 0) >= NO_RESERVE_RPE);
  const ready = full && !failed && !noReserve && !otherRange;
  // Y23: com o esforço anotado em todas e reserva de sobra (RIR 3 ou mais), sobe dois degraus
  const easy = !assisted && ref.atWeight.every(s => s.rpe !== undefined && s.rpe <= EASY_RPE);
  const inc = incrementFor(target, ref.weight);
  const harder = (steps: number) => fitLoad(key, ref.weight, ref.weight + (assisted ? -1 : 1) * steps * inc, 'mais', target.stack);

  // B5: depois de uma pausa nada muda sozinho (o dia leve também é prática: conta como ter treinado)
  const done = sessionsOf(workouts, key).filter(s => s.workout.date < date && s.entry.mode === 'reps');
  const away = daysBetween(done[done.length - 1]!.workout.date, date);
  if (away >= RETURN_DAYS) {
    const pause: NonNullable<Progression['pause']> = { days: away };
    if (!body) {
      const up = harder(1), down = lighterStep(key, ref.weight, target);
      if (ready && !up.limit) pause.up = up.weight;
      if (!down.limit && down.weight > 0) pause.down = down.weight;
    }
    return { ...keep('RETURN_AFTER_PAUSE', `${pauseText(away)}: abre com ${body ? `${goal} reps` : loadText(key, held.weight)}. Confirme ou ajuste ${body ? 'as repetições' : 'a carga'}.`), pause };
  }
  if (otherRange) return keep('OTHER_RANGE', `${held.text}: a última vez foi em outra faixa de repetições (${did.join(' · ')}). Confira a carga.`);
  if (last.aggregated) return keep('OLD_RECORD', `${held.text}: a última vez é um registro antigo, sem as séries.`);
  if (full && failed) return keep('REACHED_WITH_FAILURE', `${held.text}: chegou a ${goal} reps, mas indo até a falha.`);
  if (full && noReserve) return keep('REACHED_WITHOUT_RESERVE', `${held.text}: chegou a ${goal} reps, mas sem reserva (RIR 0).`);

  if (ready) {
    // B2: a técnica do plano que não foi feita é dita à parte, sem segurar a carga
    const missed = target.finisher ? target.finisher.sets - last.sets.filter(s => s.technique === target.finisher!.technique).length : 0;
    const note = missed > 0 && target.sets > target.finisher!.sets ? ` ${missed === 1 ? 'Faltou o' : `Faltaram ${missed}`} ${TECHNIQUE_LABEL[target.finisher!.technique]}.` : '';
    // M30: sem carga, a progressão anda nas repetições: todas as séries no alvo pedem uma rep a mais
    if (body) return { code: 'MORE_REPS', kind: 'up', weight: 0, reps: goal + 1, reason: `+1 rep: ${goal} ${inSets(planned, target.backoff)}; agora ${goal + 1}.${note}` };
    const next = harder(easy ? 2 : 1);
    if (next.limit) return atLimit(key, held, target, ref.atWeight, min, max, planned);
    // uma mudança por semana, no máximo: o corpo leva dias para se adaptar à carga nova
    const since = weightSince(sessions, ref.weight);
    const days = daysBetween(since, date);
    if (days < MIN_DAYS_BETWEEN_UPS) {
      if (assisted) return keep('TOO_SOON', `${held.text}: ${max} reps em todas, mas essa ajuda é recente (no máximo uma mudança por semana).`);
      const from = dayMonth(addDays(since, MIN_DAYS_BETWEEN_UPS));
      return keep('TOO_SOON', `${held.text}: ${max} reps em todas, mas essa carga é de ${days === 1 ? '1 dia' : `${days} dias`} atrás. Sobe a partir de ${from} (no máximo uma vez por semana).`);
    }
    const where = `${max} reps ${inSets(planned, target.backoff)}`;
    // T11: no assistido, chegar ao topo tira ajuda; sem ajuda, o exercício vira peso do corpo
    const reason = !assisted ? `+${kg(next.delta)}: ${where}${easy ? ' e ainda sobravam 3 ou mais (RIR 3+)' : ''}.`
      : next.weight > 0 ? `−${kg(-next.delta)} de ajuda: ${where}.` : `Sem ajuda: ${where}. Agora é o peso do corpo.`;
    return { code: !assisted ? 'MORE_LOAD' : next.weight > 0 ? 'LESS_ASSISTANCE' : 'NO_ASSISTANCE', kind: 'up', weight: next.weight, reps: min, reason: reason + note };
  }
  if (body) return ref.atWeight.length < planned && did.every(r => r >= goal) ? keep('FEWER_SETS', `${held.text}: ${did.length} de ${planned} séries na última vez.`) : keep('AIM_FOR_REPS', `Busque ${goal} reps em todas (última: ${did.join(' · ')}).`);
  if (!assisted && stalled(sessions.map(s => s.entry), ref.weight, range.min, max, planned)) {
    const next = lighterStep(key, ref.weight, target);
    if (next.weight > 0 && !next.limit) {
      const pct = String(Math.round((-next.delta / ref.weight) * 1000) / 10).replace('.', ',');
      return { code: 'STALLED', kind: 'deload', weight: next.weight, reps: min, reason: `−${kg(-next.delta)} (−${pct}%): ${STALL_SESSIONS} treinos sem evoluir com ${kg(ref.weight)}.` };
    }
    // carga tão leve que o −10% chegaria a zero: não há para onde baixar
    return keep('STALLED_AT_MINIMUM', `${held.text}: ${STALL_SESSIONS} treinos sem evoluir, mas a carga já é a menor${target.stack?.length ? ' que existe' : ' do incremento'}.`);
  }
  if (ref.atWeight.length < planned) return keep('FEWER_SETS', `${held.text}: ${ref.atWeight.length} de ${planned} séries na última vez.`);
  return keep('AIM_FOR_REPS', `${held.text}: busque ${max} reps em todas (última: ${did.join(' · ')}).`);
}

/** "82 dias sem este exercício" (também depois que a pessoa escolhe a carga). */
export const pauseText = (days: number) => `${days} dias sem este exercício`;
