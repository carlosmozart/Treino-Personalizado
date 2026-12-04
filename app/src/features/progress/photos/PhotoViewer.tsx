import { useEffect, useState } from 'react';
import { toDateKey } from '../../../domain/dates';
import { PHOTO_POSES, type PhotoPose } from '../../../domain/photos';
import { shareImage } from '../../../platform/share-image';
import { usePhotos, type StoredPhoto } from '../../../storage/photos';
import { Sheet } from '../../../ui/Sheet';
import { shortDate } from '../../../ui/format';
import { useObjectUrl } from './use-object-url';

/** Y20: uma foto aberta: data, pose, compartilhar e excluir. */
export function PhotoViewer({ photo, onClose }: { photo: StoredPhoto | null; onClose: () => void }) {
  const [full, setFull] = useState<Blob | null>(null);
  const live = usePhotos(s => s.photos.find(p => p.id === photo?.id)) ?? photo;
  useEffect(() => {
    setFull(null);
    if (photo) void usePhotos.getState().full(photo.id).then(b => setFull(b ?? null));
  }, [photo]);
  const url = useObjectUrl(full ?? live?.thumb);
  if (!photo || !live) return null;
  const store = usePhotos.getState();
  return (
    <Sheet title={`Foto de ${shortDate(live.date)}`} open onClose={onClose}>
      <div className="space-y-3 pb-2">
        <div className="overflow-hidden rounded-2xl bg-surface-2">
          {url && <img src={url} alt={`Foto de progresso de ${shortDate(live.date)}`} className="mx-auto max-h-[52dvh] w-auto object-contain" />}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs font-semibold text-muted">Data
            <input type="date" value={live.date} max={toDateKey(new Date())} onChange={e => { if (e.target.value) void store.update(live.id, { date: e.target.value }); }}
              className="mt-1 h-11 w-full rounded-xl border border-line bg-surface-2 px-2 text-base text-ink" />
          </label>
          <label className="text-xs font-semibold text-muted">Pose
            <select value={live.pose} onChange={e => void store.update(live.id, { pose: e.target.value as PhotoPose })}
              className="mt-1 h-11 w-full rounded-xl border border-line bg-surface-2 px-2 text-base text-ink">
              {PHOTO_POSES.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </label>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" disabled={!full} onClick={() => { if (full) void shareImage(full, `foto-${live.date}.jpg`, 'Foto de progresso').catch(() => undefined); }}
            className="h-11 rounded-xl bg-surface-2 font-semibold disabled:opacity-50">Compartilhar</button>
          <button type="button" onClick={() => { if (confirm('Excluir esta foto? Ela sai deste aparelho e não dá para desfazer.')) { void store.remove(live.id); onClose(); } }}
            className="h-11 rounded-xl font-semibold text-danger">Excluir</button>
        </div>
      </div>
    </Sheet>
  );
}
