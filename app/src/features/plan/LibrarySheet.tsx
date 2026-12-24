import { useEffect, useMemo, useRef, useState } from 'react';
import { EQUIPMENT, MUSCLE_GROUPS, filterLibrary, groupOf, libraryEntries, type Equipment, type LibraryEntry } from '../../data/exercise-library';
import { addCustomExercise, removeCustomExercise, toggleFavorite } from '../../domain/actions';
import { setAliases } from '../../domain/exercise-merge';
import { DAY_KEYS, type DayKey } from '../../domain/ai-plan';
import { DAY_FULL_NAMES, MAX_EXERCISES_PER_DAY, type CustomExercise, type Plan } from '../../domain/model';
import { addExercise, editPlan, newPlanExercise } from '../../domain/plan-edit';
import { rotationLetter, rotationOrder, rotationTitle } from '../../domain/rotation';
import { normalizeExerciseName } from '../../domain/text';
import { useSearchPool } from '../../hooks/use-search-pool';
import { useAppStore } from '../../store';
import { ExerciseIllustration, ExerciseThumb } from '../../ui/ExerciseIllustration';
import { Icon } from '../../ui/Icon';
import { Sheet, SheetAction } from '../../ui/Sheet';
import { dayTitle } from '../../ui/format';

const CHIP = 'h-11 shrink-0 rounded-full border px-3 text-sm font-semibold';
const chip = (on: boolean) => `${CHIP} ${on ? 'border-primary bg-primary/10 text-ink' : 'border-line text-muted'}`;
const INPUT = 'h-12 w-full rounded-xl border border-line bg-surface-2 px-3 text-base text-ink';

/** Miniatura só quando a linha aparece na tela: a lista inteira teria 150 ilustrações carregando juntas. */
function LazyThumb({ name }: { name: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [seen, setSeen] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (seen || !ref.current) return;
    const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { setSeen(true); io.disconnect(); } }, { rootMargin: '200px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [seen]);
  return seen ? <ExerciseThumb name={name} /> : <span ref={ref} aria-hidden="true" className="size-10 shrink-0 rounded-lg bg-surface-2" />;
}

/** Os dias do plano onde dá para adicionar: na rotação, os treinos A/B/C; senão, a semana. */
function planSlots(plan: Plan): { key: DayKey; label: string }[] {
  if (plan.rotation) return rotationOrder(plan).map(k => {
    const letter = `Treino ${rotationLetter(plan, k)}`, title = rotationTitle(plan, k);
    return { key: k, label: title === letter ? letter : `${letter} · ${title}` };
  });
  return DAY_KEYS.map(k => {
    const day = plan.days[k];
    return { key: k, label: day.exercises.length ? `${DAY_FULL_NAMES[k]} · ${dayTitle(day, k).title.replace(new RegExp(`^${DAY_FULL_NAMES[k]}:\\s*`, 'i'), '')}` : `${DAY_FULL_NAMES[k]} · Descanso` };
  });
}

/**
 * M46: Biblioteca de exercícios: busca tolerante, filtros por grupo e equipamento, ilustração,
 * favoritar, adicionar a um dia do plano e criar exercício próprio.
 */
/** `group`: abre já filtrada nesse grupo (T8: do equilíbrio muscular no Progresso). */
export function LibrarySheet({ open, onClose, group: initialGroup }: { open: boolean; onClose: () => void; group?: string | null }) {
  const data = useAppStore(s => s.data);
  const run = useAppStore(s => s.run);
  const pool = useSearchPool();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<string | null>(null);
  const [mine, setMine] = useState(false);
  // Y10: vários equipamentos de uma vez (ex.: halteres e polia)
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [picked, setPicked] = useState<LibraryEntry | null>(null);
  // Y3: vários dias de uma vez (null = um toque por dia, como antes)
  const [days, setDays] = useState<DayKey[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [copying, setCopying] = useState<{ name: string; group: string; equipment: string } | null>(null);
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (open && initialGroup) { setGroup(initialGroup); setMine(false); setEquipment([]); setQuery(''); }
  }, [open, initialGroup]);

  const custom = data?.settings.customExercises;
  const entries = useMemo(() => libraryEntries(custom ?? []), [custom]);
  const list = useMemo(() => filterLibrary(entries, { query, group, equipment, mine }, pool.done, pool.favorites, pool.aliases), [entries, query, group, equipment, mine, pool]);
  if (!data) return null;
  const plan = data.activePlanId ? data.plans[data.activePlanId] : undefined;

  const close = () => { setPicked(null); setDays(null); setCreating(false); setMessage(''); onClose(); };
  const addTo = (entry: LibraryEntry, slot: { key: DayKey; label: string }) => {
    if (!plan) return;
    if (plan.days[slot.key].exercises.length >= MAX_EXERCISES_PER_DAY) { setMessage(`${slot.label} já tem ${MAX_EXERCISES_PER_DAY} exercícios.`); return; }
    run((d, now) => editPlan(d, plan.id, p => addExercise(p, slot.key, newPlanExercise(entry.name, undefined, { sets: d.settings.newExerciseSets, reps: d.settings.newExerciseReps })), now));
    setMessage(`${entry.name} adicionado em ${slot.label.split(' · ')[0]}.`);
    setPicked(null);
  };
  /** Y3: o mesmo exercício em vários dias, numa mudança só; dia cheio fica de fora (e é dito). */
  const addToMany = (entry: LibraryEntry, keys: DayKey[]) => {
    if (!plan || !keys.length) return;
    const slots = planSlots(plan).filter(s => keys.includes(s.key));
    const fits = slots.filter(s => plan.days[s.key].exercises.length < MAX_EXERCISES_PER_DAY);
    const full = slots.filter(s => !fits.includes(s));
    if (fits.length) {
      run((d, now) => editPlan(d, plan.id, p => fits.reduce((acc, s) => addExercise(acc, s.key,
        newPlanExercise(entry.name, undefined, { sets: d.settings.newExerciseSets, reps: d.settings.newExerciseReps })), p), now));
    }
    const names = (list: typeof slots) => list.map(s => s.label.split(' · ')[0]).join(', ');
    setMessage([fits.length ? `${entry.name} adicionado em ${names(fits)}.` : '', full.length ? `${names(full)} já ${full.length > 1 ? 'têm' : 'tem'} ${MAX_EXERCISES_PER_DAY} exercícios.` : ''].filter(Boolean).join(' '));
    setPicked(null);
    setDays(null);
  };

  return (
    <>
      <Sheet title="Biblioteca de exercícios" open={open && !picked && !creating && !copying} onClose={close}>
        <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar exercício" aria-label="Buscar na biblioteca" className={INPUT} />
        <div role="group" aria-label="Grupo muscular" className="-mx-1 mt-2 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
          <button type="button" aria-pressed={!group && !mine} onClick={() => { setGroup(null); setMine(false); }} className={chip(!group && !mine)}>Todos</button>
          {MUSCLE_GROUPS.map(g => (
            <button key={g} type="button" aria-pressed={group === g} onClick={() => { setGroup(group === g ? null : g); setMine(false); }} className={chip(group === g)}>{g}</button>
          ))}
          {!!custom?.length && <button type="button" aria-pressed={mine} onClick={() => { setMine(!mine); setGroup(null); }} className={chip(mine)}>Meus</button>}
        </div>
        <div role="group" aria-label="Equipamento" className="-mx-1 mt-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
          {EQUIPMENT.filter(e => e !== 'Outros' || entries.some(x => x.equipment === 'Outros')).map(e => (
            <button key={e} type="button" aria-pressed={equipment.includes(e)} onClick={() => setEquipment(v => (v.includes(e) ? v.filter(x => x !== e) : [...v, e]))} className={chip(equipment.includes(e))}>{e}</button>
          ))}
        </div>
        <p className="mt-2 text-sm text-muted" aria-live="polite">{list.length === 1 ? '1 exercício' : `${list.length} exercícios`}</p>
        {message && <p role="status" className="text-sm text-success">{message}</p>}
        <ul className="mt-1">
          {list.map(e => {
            const fav = pool.favorites.has(normalizeExerciseName(e.name));
            return (
              <li key={e.name}>
                <button type="button" onClick={() => { setPicked(e); setMessage(''); }} className="flex min-h-14 w-full items-center gap-3 rounded-xl px-2 text-left active:bg-surface-2">
                  <LazyThumb name={e.name} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{e.name}{fav ? ' ★' : ''}</span>
                    <span className="block text-sm text-muted">{e.group} · {e.equipment}{e.custom ? ' · seu' : ''}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {!list.length && <p className="py-4 text-center text-muted">Nenhum exercício com esses filtros.</p>}
        <button type="button" onClick={() => setCreating(true)} className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-surface-2 font-semibold">
          <Icon name="mais" /> Criar exercício
        </button>
      </Sheet>

      {picked && (
        <Sheet title={picked.name} open={open} onClose={() => { setPicked(null); setDays(null); }}>
          <div className="flex items-center gap-3">
            <ExerciseIllustration name={picked.name} size="large" />
            <p className="text-muted">{picked.group} · {picked.equipment}{picked.custom ? ' · criado por você' : ''}</p>
          </div>
          <AliasField name={picked.name} />
          <SheetAction onClick={() => run((d, now) => toggleFavorite(d, picked.name, now))}>
            <Icon name="trofeu" />{pool.favorites.has(normalizeExerciseName(picked.name)) ? 'Tirar dos favoritos' : 'Favoritar'}
          </SheetAction>
          {/* Y31: copiar (um seu ou um da biblioteca) com outro nome, mesmo grupo, histórico novo */}
          <SheetAction onClick={() => { setCopying({ name: copyName(picked.name, custom), group: picked.group, equipment: picked.equipment }); setPicked(null); }}>
            <Icon name="mais" />{picked.custom ? 'Duplicar' : 'Fazer uma cópia sua'}
          </SheetAction>
          {picked.custom && (
            <SheetAction tone="danger" onClick={() => {
              if (!confirm(`Apagar “${picked.name}” da biblioteca? Os treinos e planos que já usam o nome continuam iguais.`)) return;
              run((d, now) => removeCustomExercise(d, picked.name, now));
              setPicked(null);
            }}><Icon name="lixo" />Apagar da biblioteca</SheetAction>
          )}
          <h3 className="mt-3 px-3 text-sm font-semibold text-muted">{plan ? `Adicionar em “${plan.name}”` : 'Crie um plano para adicionar exercícios'}</h3>
          {plan && days === null && planSlots(plan).map(slot => (
            <SheetAction key={slot.key} onClick={() => addTo(picked, slot)}><Icon name="mais" />{slot.label}</SheetAction>
          ))}
          {plan && days === null && planSlots(plan).length > 1 && (
            <SheetAction onClick={() => setDays([])}><Icon name="plano" />Em vários dias…</SheetAction>
          )}
          {plan && days !== null && (
            <div role="group" aria-label="Dias para adicionar" className="px-1">
              {planSlots(plan).map(slot => (
                <label key={slot.key} className="flex min-h-12 items-center gap-3 px-2 font-semibold">
                  <input type="checkbox" checked={days.includes(slot.key)} className="size-5 accent-[var(--color-primary)]"
                    onChange={e => setDays(e.target.checked ? [...days, slot.key] : days.filter(k => k !== slot.key))} />
                  {slot.label}
                </label>
              ))}
              <div className="mt-2 flex gap-2">
                <button type="button" onClick={() => setDays(null)} className="h-12 flex-1 rounded-xl bg-surface-2 font-semibold">Voltar</button>
                <button type="button" disabled={!days.length} onClick={() => addToMany(picked, days)}
                  className="h-12 flex-[2] rounded-xl bg-primary font-bold text-white disabled:opacity-50">
                  {days.length > 1 ? `Adicionar em ${days.length} dias` : 'Adicionar'}
                </button>
              </div>
            </div>
          )}
          {message && <p role="status" className="px-3 text-sm text-warning">{message}</p>}
        </Sheet>
      )}

      {creating && <CreateExercise open={open} onClose={() => setCreating(false)} onCreated={name => { setCreating(false); setMine(false); setGroup(null); setEquipment([]); setQuery(name); setMessage(`${name} criado.`); }} />}
      {copying && <CreateExercise open={open} initial={copying} onClose={() => setCopying(null)} onCreated={name => { setCopying(null); setMine(false); setGroup(null); setEquipment([]); setQuery(name); setMessage(`${name} criado.`); }} />}
    </>
  );
}

/** Y31: o nome sugerido para a cópia: "Supino Reto 2", "Supino Reto 3"… o primeiro que estiver livre. */
export function copyName(name: string, custom?: readonly CustomExercise[]): string {
  const base = name.trim().replace(/\s+\d+$/, '');
  for (let i = 2; i < 100; i++) if (groupOf(`${base} ${i}`, custom) === null) return `${base} ${i}`;
  return `${base} (cópia)`;
}

function CreateExercise({ open, onClose, onCreated, initial }: { open: boolean; onClose: () => void; onCreated: (name: string) => void; initial?: { name: string; group: string; equipment: string } }) {
  const run = useAppStore(s => s.run);
  const custom = useAppStore(s => s.data?.settings.customExercises);
  const [name, setName] = useState(initial?.name ?? '');
  const [group, setGroup] = useState(initial && MUSCLE_GROUPS.includes(initial.group) ? initial.group : MUSCLE_GROUPS[0]!);
  const trimmed = name.trim().replace(/\s+/g, ' ');
  const exists = !!trimmed && groupOf(trimmed, custom) !== null;
  const save = () => {
    if (!trimmed || exists) return;
    // Y31: a cópia leva o equipamento do original
    run((d, now) => addCustomExercise(d, { name: trimmed, group, ...(initial ? { equipment: initial.equipment } : {}) }, now, MUSCLE_GROUPS, n => groupOf(n, d.settings.customExercises) !== null));
    onCreated(trimmed);
  };
  return (
    <Sheet title={initial ? 'Copiar exercício' : 'Criar exercício'} open={open} onClose={onClose}>
      <form className="space-y-3" onSubmit={e => { e.preventDefault(); save(); }}>
        <label className="block text-sm font-semibold text-muted">Nome
          <input autoFocus value={name} onChange={e => setName(e.target.value)} maxLength={80} placeholder="Ex.: Remada no cabo unilateral" className={`${INPUT} mt-1`} />
        </label>
        {exists && <p className="text-sm text-warning">Esse exercício já está na biblioteca.</p>}
        <label className="block text-sm font-semibold text-muted">Grupo muscular
          <select value={group} onChange={e => setGroup(e.target.value)} className={`${INPUT} mt-1`}>
            {MUSCLE_GROUPS.map(g => <option key={g} value={g}>{g}</option>)}
          </select>
        </label>
        <p className="text-xs text-faint">{initial ? `Mesmo grupo e equipamento (${initial.equipment}) do original, com histórico novo.` : 'O exercício entra nas buscas, na troca e nas séries por grupo do Progresso. Ainda sem ilustração.'}</p>
        <button type="submit" disabled={!trimmed || exists} className="h-12 w-full rounded-xl bg-primary font-bold text-white disabled:opacity-50">Criar</button>
      </form>
    </Sheet>
  );
}

/** T16: outros nomes do exercício (separados por vírgula), usados na busca, na troca e na biblioteca. */
function AliasField({ name }: { name: string }) {
  const saved = useAppStore(s => s.data?.settings.aliases?.[normalizeExerciseName(name)]);
  const run = useAppStore(s => s.run);
  const [text, setText] = useState((saved ?? []).join(', '));
  useEffect(() => setText((saved ?? []).join(', ')), [saved, name]);
  const dirty = text.split(',').map(t => t.trim()).filter(Boolean).join(', ') !== (saved ?? []).join(', ');
  return (
    <div className="mt-3 px-1">
      <label className="block text-sm font-semibold text-muted">Outros nomes (para a busca)
        <input value={text} onChange={e => setText(e.target.value)} placeholder="Ex.: supino, bench" maxLength={300}
          className="mt-1 h-12 w-full rounded-xl border border-line bg-surface-2 px-3 text-base text-ink" />
      </label>
      {dirty && (
        <button type="button" onClick={() => run((d, now) => setAliases(d, name, text.split(','), now))}
          className="mt-2 h-11 rounded-xl bg-primary px-4 font-bold text-white">Salvar os nomes</button>
      )}
    </div>
  );
}
