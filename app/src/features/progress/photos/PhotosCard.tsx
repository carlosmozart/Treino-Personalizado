import { useEffect, useState } from 'react';
import { usePhotos, type StoredPhoto } from '../../../storage/photos';
import { useInGoogleBackup } from '../../../platform/system-backup';
import { useUiStore } from '../../../store/ui-store';
import { shortDate } from '../../../ui/format';
import { PhotosSheet } from './PhotosSheet';
import { useObjectUrl } from './use-object-url';

/** Y20: o cartão em Progresso › Metas, com as últimas fotos e o atalho para a galeria. */
export function PhotosCard() {
  const photos = usePhotos(s => s.photos);
  const loaded = usePhotos(s => s.loaded);
  const [open, setOpen] = useState(false);
  const asked = useUiStore(s => s.openPhotos);
  useEffect(() => { if (!loaded) void usePhotos.getState().load().catch(() => undefined); }, [loaded]);
  const inGoogle = useInGoogleBackup();
  // o lembrete do Início pede para abrir a galeria
  useEffect(() => { if (asked) { setOpen(true); useUiStore.setState({ openPhotos: false }); } }, [asked]);

  return (
    <section aria-label="Fotos de progresso" data-help="fotos" className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold">Fotos de progresso</h2>
        <button type="button" onClick={() => setOpen(true)} className="h-11 rounded-xl bg-surface-2 px-3 text-sm font-semibold">
          {photos.length ? 'Abrir' : '+ Primeira foto'}
        </button>
      </div>
      {photos.length === 0 ? (
        <p className="mt-2 text-sm text-muted">O espelho engana, a foto não. Uma foto a cada duas ou quatro semanas, sempre na mesma luz e pose, mostra a mudança. {inGoogle ? 'As fotos ficam neste aparelho e na cópia da sua conta Google.' : 'As fotos ficam só neste aparelho.'}</p>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted">{photos.length === 1 ? '1 foto' : `${photos.length} fotos`} · a última em {shortDate(photos[0]!.date)}</p>
          <ul className="mt-3 grid grid-cols-4 gap-2">
            {photos.slice(0, 4).map(p => <li key={p.id}><Thumb photo={p} onClick={() => setOpen(true)} /></li>)}
          </ul>
        </>
      )}
      <PhotosSheet open={open} onClose={() => setOpen(false)} />
    </section>
  );
}

export function Thumb({ photo, onClick, selected, label }: { photo: StoredPhoto; onClick: () => void; selected?: boolean; label?: string }) {
  const url = useObjectUrl(photo.thumb);
  return (
    <button type="button" onClick={onClick} aria-label={label ?? `Foto de ${shortDate(photo.date)}`} aria-pressed={selected}
      className={`block aspect-[3/4] w-full overflow-hidden rounded-xl bg-surface-2 ${selected ? 'ring-4 ring-[var(--color-primary)]' : ''}`}>
      {url && <img src={url} alt="" className="size-full object-cover" />}
    </button>
  );
}
