import { useRef, useState } from 'react';
import { updateSettings } from '../../../domain/actions';
import { toDateKey } from '../../../domain/dates';
import { parsePhotosFile, PHOTO_POSES, PHOTO_REMINDER_WEEKS, photosByMonth, photosFileName, PHOTOS_FILE_TYPE, type PhotoPose, type PhotosFile } from '../../../domain/photos';
import { saveBackupFile } from '../../../platform/backup-file';
import { blobToDataUrl, dataUrlToBlob } from '../../../platform/image';
import { usePhotos, type StoredPhoto } from '../../../storage/photos';
import { useAppStore } from '../../../store';
import { Sheet } from '../../../ui/Sheet';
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
  const [message, setMessage] = useState('');
  const [viewing, setViewing] = useState<StoredPhoto | null>(null);
  const [comparing, setComparing] = useState(false);
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const restore = useRef<HTMLInputElement>(null);

  const add = async (files: FileList | null, fromCamera: boolean) => {
    if (!files?.length) return;
    setBusy(true);
    setMessage('');
    try {
      // da galeria, a data é a do arquivo (a foto antiga entra no dia em que foi tirada)
      const n = await usePhotos.getState().add([...files], pose, f => (fromCamera ? toDateKey(new Date()) : toDateKey(new Date((f as File).lastModified || Date.now()))));
      setMessage(n === 1 ? 'Foto guardada.' : `${n} fotos guardadas.`);
    } catch {
      setMessage('Não foi possível ler essa foto. Tente outra.');
    } finally {
      setBusy(false);
    }
  };

  const saveCopy = async () => {
    setBusy(true);
    setMessage('');
    try {
      const store = usePhotos.getState();
      const items: PhotosFile['photos'] = [];
      for (const { thumb: _t, ...meta } of store.photos) {
        const full = await store.full(meta.id);
        if (full) items.push({ ...meta, data: await blobToDataUrl(full) });
      }
      const file: PhotosFile = { type: PHOTOS_FILE_TYPE, version: 1, exportedAt: new Date().toISOString(), photos: items };
      const result = await saveBackupFile(photosFileName(toDateKey(new Date())), JSON.stringify(file));
      if (result === 'saved') setMessage(`Cópia salva com ${items.length === 1 ? '1 foto' : `${items.length} fotos`}. Guarde o arquivo junto com o backup.`);
    } catch {
      setMessage('Não foi possível salvar a cópia.');
    } finally {
      setBusy(false);
    }
  };

  const restoreCopy = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setMessage('');
    try {
      const items = parsePhotosFile(await file.text());
      if (!items) { setMessage('Esse arquivo não é uma cópia das fotos do app.'); return; }
      let added = 0;
      for (const { data, ...meta } of items) if (await usePhotos.getState().importOne(meta, await dataUrlToBlob(data))) added++;
      const skipped = items.length - added;
      setMessage(`${added === 1 ? '1 foto restaurada' : `${added} fotos restauradas`}${skipped ? ` (${skipped} já estava${skipped === 1 ? '' : 'm'} aqui)` : ''}.`);
    } catch {
      setMessage('Não foi possível ler esse arquivo.');
    } finally {
      setBusy(false);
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
                className={`min-h-10 rounded-lg text-sm font-semibold ${pose === p.id ? 'bg-primary text-white' : 'text-muted'}`}>{p.label}</button>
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
        {busy && <p role="status" className="text-sm text-muted">Guardando…</p>}
        {!busy && message && <p role="status" className="text-sm font-semibold text-success">{message}</p>}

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
          <p className="text-xs text-faint">As fotos ficam só neste aparelho: não vão para o backup comum, para a nuvem nem para lugar nenhum. Para trocar de celular, salve uma cópia e restaure no novo.</p>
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
