import { useRef, useState } from 'react';
import { updateSettings } from '../../../domain/actions';
import { toDateKey } from '../../../domain/dates';
import { PHOTO_POSES, PHOTO_REMINDER_WEEKS, photosByMonth, photosFileName, photosFileParts, readPhotosFile, type PhotoPose } from '../../../domain/photos';
import { saveLargeFile, textChunks } from '../../../platform/backup-file';
import { useInGoogleBackup } from '../../../platform/system-backup';
import { useErrorLog } from '../../../platform/error-log';
import { blobToDataUrl, dataUrlToBlob } from '../../../platform/image';
import { usePhotos, type StoredPhoto } from '../../../storage/photos';
import { useAppStore } from '../../../store';
import { Sheet } from '../../../ui/Sheet';
import { plural } from '../../../ui/format';
import { CompareView } from './CompareView';
import { PhotoViewer } from './PhotoViewer';
import { Thumb } from './PhotosCard';

/** Y20: a galeria: tirar ou escolher fotos, ver por mês, comparar, lembrete e cópia em arquivo. */
export function PhotosSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const photos = usePhotos(s => s.photos);
  const weeks = useAppStore(s => s.data?.settings.photoReminderWeeks ?? 0);
  const run = useAppStore(s => s.run);
  const [pose, setPose] = useState<PhotoPose>('frente');
  const [busy, setBusy] = useState(false);
  const inGoogle = useInGoogleBackup();
  const [message, setMessage] = useState('');
  /** O que está sendo feito, na cópia e na restauração (podem demorar com muitas fotos). */
  const [progress, setProgress] = useState('');
  /** A última mensagem fala de algo que faltou ou falhou. */
  const [incomplete, setIncomplete] = useState(false);
  const [viewing, setViewing] = useState<StoredPhoto | null>(null);
  const [comparing, setComparing] = useState(false);
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const restore = useRef<HTMLInputElement>(null);

  const add = async (files: FileList | null, fromCamera: boolean) => {
    if (!files?.length) return;
    setBusy(true);
    setMessage('');
    setIncomplete(false);
    try {
      // da galeria, a data é a do arquivo (a foto antiga entra no dia em que foi tirada)
      const n = await usePhotos.getState().add([...files], pose, f => (fromCamera ? toDateKey(new Date()) : toDateKey(new Date((f as File).lastModified || Date.now()))));
      setMessage(n === 1 ? 'Foto guardada.' : `${n} fotos guardadas.`);
    } catch {
      setIncomplete(true);
      setMessage('Não foi possível ler essa foto. Tente outra.');
    } finally {
      setBusy(false);
    }
  };

  const saveCopy = async () => {
    setBusy(true);
    setMessage('');
    setIncomplete(false);
    let count = 0;
    const total = photos.length;
    async function* items() {
      const store = usePhotos.getState();
      for (const { thumb: _t, ...meta } of store.photos) {
        const full = await store.full(meta.id);
        if (!full) continue;
        setProgress(`Preparando a foto ${count + 1} de ${total}…`);
        yield { ...meta, data: await blobToDataUrl(full) };
        count++;
      }
    }
    try {
      const result = await saveLargeFile(photosFileName(toDateKey(new Date())), photosFileParts(items(), new Date().toISOString()));
      if (result === 'saved') {
        setIncomplete(count < total);
        setMessage(`Cópia salva com ${plural(count, 'foto', 'fotos')}${count < total ? ` de ${total}: não deu para ler as outras` : ''}. Guarde o arquivo junto com o backup.`);
      }
    } catch (e) {
      useErrorLog.getState().report(e, 'Cópia das fotos');
      setIncomplete(true);
      setMessage('Não foi possível salvar a cópia. Confira se o celular tem espaço livre e tente de novo.');
    } finally {
      setBusy(false);
      setProgress('');
    }
  };

  const restoreCopy = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setMessage('');
    setIncomplete(false);
    let read = 0, added = 0;
    const summary = () => {
      const skipped = read - added;
      return `${added === 1 ? '1 foto restaurada' : `${added} fotos restauradas`}${skipped ? ` (${skipped} já estava${skipped === 1 ? '' : 'm'} aqui)` : ''}.`;
    };
    try {
      const result = await readPhotosFile(textChunks(file), async ({ data, ...meta }) => {
        setProgress(`Restaurando a foto ${read + 1}…`);
        if (await usePhotos.getState().importOne(meta, await dataUrlToBlob(data))) added++;
        read++;
      });
      setIncomplete(!result?.complete);
      if (!result) setMessage('Esse arquivo não é uma cópia das fotos do app.');
      else setMessage(`${summary()}${result.complete ? '' : ' O arquivo está incompleto: pode faltar alguma foto.'}`);
    } catch (e) {
      useErrorLog.getState().report(e, 'Restaurar fotos');
      setIncomplete(true);
      setMessage(`Não foi possível ler o arquivo até o fim.${read ? ` ${summary()}` : ''}`);
    } finally {
      setBusy(false);
      setProgress('');
    }
  };

  return (
    <Sheet title="Fotos de progresso" open={open} onClose={onClose}>
      <div className="space-y-4 pb-2">
        <div>
          <p className="text-sm font-semibold text-muted">Pose das próximas fotos</p>
          <div role="radiogroup" aria-label="Pose das próximas fotos" className="mt-1 grid grid-cols-4 gap-1 rounded-xl bg-surface-2 p-1">
            {PHOTO_POSES.map(p => (
              <button key={p.id} type="button" role="radio" aria-checked={pose === p.id} onClick={() => setPose(p.id)}
                className={`min-h-11 rounded-lg text-sm font-semibold ${pose === p.id ? 'bg-primary text-white' : 'text-muted'}`}>{p.label}</button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" disabled={busy} onClick={() => camera.current?.click()} className="h-12 rounded-xl bg-primary font-bold text-white disabled:opacity-60">Tirar foto</button>
          <button type="button" disabled={busy} onClick={() => gallery.current?.click()} className="h-12 rounded-xl bg-surface-2 font-bold disabled:opacity-60">Escolher fotos</button>
        </div>
        <input ref={camera} type="file" accept="image/*" capture="environment" hidden aria-label="Tirar foto de progresso"
          onChange={e => { void add(e.target.files, true); e.target.value = ''; }} />
        <input ref={gallery} type="file" accept="image/*" multiple hidden aria-label="Escolher fotos de progresso"
          onChange={e => { void add(e.target.files, false); e.target.value = ''; }} />
        {busy && <p role="status" className="text-sm text-muted">{progress || 'Guardando…'}</p>}
        {!busy && message && <p role="status" className={`text-sm font-semibold ${incomplete ? 'text-warning' : 'text-success'}`}>{message}</p>}

        {photos.length >= 2 && (
          <button type="button" onClick={() => setComparing(true)} className="h-12 w-full rounded-xl border border-primary font-bold text-info">Comparar duas fotos</button>
        )}

        {photosByMonth(photos).map(g => (
          <section key={g.month} aria-label={g.title}>
            <h3 className="text-sm font-bold text-muted">{g.title}</h3>
            <ul className="mt-1 grid grid-cols-3 gap-2">
              {g.photos.map(p => <li key={p.id}><Thumb photo={p} onClick={() => setViewing(p)} /></li>)}
            </ul>
          </section>
        ))}

        <div className="space-y-2 border-t border-line pt-3">
          <label className="flex min-h-12 items-center justify-between gap-3 text-sm font-semibold">
            Lembrar de tirar foto
            <select value={weeks} onChange={e => run((d, now) => updateSettings(d, { photoReminderWeeks: Number(e.target.value) }, now))}
              aria-label="Lembrar de tirar foto" className="h-11 rounded-xl border border-line bg-surface-2 px-2 text-base text-ink">
              {PHOTO_REMINDER_WEEKS.map(w => <option key={w} value={w}>{w ? `A cada ${w} semanas` : 'Não lembrar'}</option>)}
            </select>
          </label>
          <p className="text-xs text-faint">{inGoogle ? 'As fotos não vão para o backup comum. Elas entram na cópia da sua conta Google, que só cabe até 25 MB.' : 'As fotos ficam só neste aparelho: não vão para o backup comum, para a nuvem nem para lugar nenhum.'} Para trocar de celular, salve uma cópia e restaure no novo.</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={busy || !photos.length} onClick={() => void saveCopy()} className="h-11 rounded-xl bg-surface-2 text-sm font-bold disabled:opacity-50">Salvar cópia das fotos</button>
            <button type="button" disabled={busy} onClick={() => restore.current?.click()} className="h-11 rounded-xl bg-surface-2 text-sm font-bold disabled:opacity-50">Restaurar fotos</button>
          </div>
          <input ref={restore} type="file" accept="application/json,.json" hidden aria-label="Arquivo com a cópia das fotos"
            onChange={e => { void restoreCopy(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
      </div>
      <PhotoViewer photo={viewing} onClose={() => setViewing(null)} />
      {comparing && <CompareView photos={photos} onClose={() => setComparing(false)} />}
    </Sheet>
  );
}
