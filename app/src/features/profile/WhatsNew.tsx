import { useEffect, useState } from 'react';
import { updateMeta } from '../../domain/actions';
import { RELEASE_NOTES, notesToShow, topNotes, type ReleaseNote } from '../../data/release-notes';
import { useAppStore } from '../../store';
import { Sheet } from '../../ui/Sheet';

/** Novidades depois de atualizar, uma vez (Y16: de todas as versões puladas). Instalação nova só registra a versão. */
export function WhatsNew() {
  const status = useAppStore(s => s.status);
  const run = useAppStore(s => s.run);
  const [notes, setNotes] = useState<ReleaseNote[] | null>(null);
  useEffect(() => {
    if (status !== 'ready') return;
    const data = useAppStore.getState().data;
    if (!data) return;
    if (data.meta.lastSeenVersion === __APP_VERSION__) return;
    const show = notesToShow(data.meta.lastSeenVersion, __APP_VERSION__);
    const used = data.workouts.length > 0 || Object.keys(data.plans).length > 0;
    if (show && used) setNotes(show);
    run(d => updateMeta(d, { lastSeenVersion: __APP_VERSION__ }));
  }, [status, run]);
  return <NotesSheet notes={notes} limit={5} onClose={() => setNotes(null)} />;
}

/** As novidades agrupadas por versão; com `limit`, só as principais e um aviso de onde ver o resto. */
export function NotesSheet({ notes, limit, onClose }: { notes: readonly ReleaseNote[] | null; limit?: number; onClose: () => void }) {
  if (!notes?.length) return null;
  const { notes: shown, hidden } = limit ? topNotes(notes, limit) : { notes: [...notes], hidden: 0 };
  const newest = notes[0]!.version;
  const oldest = notes[notes.length - 1]!.version;
  const title = notes.length === 1 ? `Novidades da versão ${newest}` : `Novidades das versões ${oldest} a ${newest}`;
  return (
    <Sheet title={title} open onClose={onClose}>
      <div className="space-y-4">
        {shown.map(n => (
          <section key={n.version} aria-label={`Versão ${n.version}`}>
            {shown.length > 1 && <h3 className="text-sm font-bold text-muted">Versão {n.version}</h3>}
            <ul className="mt-1 list-disc space-y-2 pl-5 text-muted">{n.items.map(i => <li key={i}>{i}</li>)}</ul>
          </section>
        ))}
        {hidden > 0 && <p className="text-sm text-faint">E mais {hidden === 1 ? '1 novidade' : `${hidden} novidades`} em Perfil › Sobre › Novidades.</p>}
      </div>
      <button type="button" onClick={onClose} className="mt-4 h-12 w-full rounded-xl bg-primary font-bold text-white">Entendi</button>
    </Sheet>
  );
}

/** Botão em Perfil → Sobre: as últimas versões, inteiras. */
export function WhatsNewButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="h-11 font-semibold text-primary">Novidades</button>
      <NotesSheet notes={open ? RELEASE_NOTES.slice(0, 4) : null} onClose={() => setOpen(false)} />
    </>
  );
}
