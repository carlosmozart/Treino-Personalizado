import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { clampView, coverRect, daysBetween, defaultPair, NO_ZOOM, poseLabel, type PhotoView } from '../../../domain/photos';
import { shareImage } from '../../../platform/share-image';
import { usePhotos, type StoredPhoto } from '../../../storage/photos';
import { backNav } from '../../../store/ui-store';
import { Icon } from '../../../ui/Icon';
import { shortDate } from '../../../ui/format';
import { Thumb } from './PhotosCard';

type Mode = 'lado' | 'deslizar';

/** As duas fotos inteiras, como endereços para <img> (liberados ao fechar). */
function useFullUrls(ids: readonly string[]): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const key = ids.join('|');
  useEffect(() => {
    let alive = true;
    const made: string[] = [];
    void Promise.all(ids.map(async id => [id, await usePhotos.getState().full(id)] as const)).then(list => {
      if (!alive) return;
      const next: Record<string, string> = {};
      for (const [id, blob] of list) if (blob) { const u = URL.createObjectURL(blob); made.push(u); next[id] = u; }
      setUrls(next);
    });
    return () => { alive = false; made.forEach(u => URL.revokeObjectURL(u)); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` resume os ids
  }, [key]);
  return urls;
}

/** Pinça para dar zoom e arrastar para mover, o mesmo nas duas fotos; dois toques voltam ao normal. */
function usePinchZoom(box: React.RefObject<HTMLDivElement | null>) {
  const [view, setView] = useState<PhotoView>(NO_ZOOM);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const start = useRef<{ view: PhotoView; dist: number; mid: { x: number; y: number } } | null>(null);
  const lastTap = useRef(0);
  const size = () => { const r = box.current?.getBoundingClientRect(); return { w: r?.width ?? 1, h: r?.height ?? 1 }; };
  const snapshot = () => {
    const pts = [...pointers.current.values()];
    const mid = pts.length > 1 ? { x: (pts[0]!.x + pts[1]!.x) / 2, y: (pts[0]!.y + pts[1]!.y) / 2 } : pts[0]!;
    const dist = pts.length > 1 ? Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y) : 0;
    return { dist, mid };
  };
  const handlers = {
    onPointerDown(e: ReactPointerEvent) {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.current.size === 1) {
        const now = Date.now();
        if (now - lastTap.current < 300) setView(NO_ZOOM);
        lastTap.current = now;
      }
      start.current = { view, ...snapshot() };
    },
    onPointerMove(e: ReactPointerEvent) {
      if (!pointers.current.has(e.pointerId) || !start.current) return;
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const now = snapshot();
      const s0 = start.current;
      const scale = s0.dist && now.dist ? s0.view.scale * (now.dist / s0.dist) : s0.view.scale;
      const { w, h } = size();
      setView(clampView({ scale, x: s0.view.x + (now.mid.x - s0.mid.x), y: s0.view.y + (now.mid.y - s0.mid.y) }, w, h));
    },
    onPointerUp(e: ReactPointerEvent) {
      pointers.current.delete(e.pointerId);
      start.current = pointers.current.size ? { view, ...snapshot() } : null;
    },
    onWheel(e: React.WheelEvent) {
      const { w, h } = size();
      setView(v => clampView({ ...v, scale: v.scale * Math.exp(-e.deltaY * 0.002) }, w, h));
    }
  };
  return { view, setView, handlers };
}

/** Y20: comparar duas fotos lado a lado ou deslizando, com zoom igual nas duas, e compartilhar. */
export function CompareView({ photos, onClose }: { photos: readonly StoredPhoto[]; onClose: () => void }) {
  const pair = defaultPair(photos);
  const [before, setBefore] = useState(pair?.[0].id ?? '');
  const [after, setAfter] = useState(pair?.[1].id ?? '');
  const [mode, setMode] = useState<Mode>('lado');
  const [split, setSplit] = useState(50);
  const [picking, setPicking] = useState<'antes' | 'depois' | null>(null);
  const [status, setStatus] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const { view, setView, handlers } = usePinchZoom(box);
  const urls = useFullUrls([before, after]);
  const a = photos.find(p => p.id === before);
  const b = photos.find(p => p.id === after);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => backNav.pushLayer(() => closeRef.current()), []);
  useEffect(() => { setView(NO_ZOOM); }, [before, after, mode, setView]);
  if (!a || !b) return null;
  const days = daysBetween(a.date, b.date);
  const zoomStyle = { transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` };

  const share = async () => {
    setStatus('');
    try {
      const img = (u: string) => new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = u; });
      const [ia, ib] = await Promise.all([img(urls[a.id]!), img(urls[b.id]!)]);
      const W = 1080, BOX_H = 720, FOOT = 150;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = BOX_H + FOOT;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#060709';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      // a largura de cada foto na tela, para o deslocamento do zoom sair igual na imagem
      const screenW = mode === 'lado' ? (box.current?.getBoundingClientRect().width ?? 1) / 2 : (box.current?.getBoundingClientRect().width ?? 1);
      [ia, ib].forEach((im, i) => {
        const cell = { x: i * (W / 2), y: 0, w: W / 2, h: BOX_H };
        ctx.save();
        ctx.beginPath();
        ctx.rect(cell.x, cell.y, cell.w, cell.h);
        ctx.clip();
        const r = coverRect(im.naturalWidth, im.naturalHeight, cell, view, screenW);
        ctx.drawImage(im, r.x, r.y, r.w, r.h);
        ctx.restore();
      });
      ctx.fillStyle = '#f4f4f6';
      ctx.font = '700 40px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(shortDate(a.date), W / 4, BOX_H + 62);
      ctx.fillText(shortDate(b.date), (3 * W) / 4, BOX_H + 62);
      ctx.fillStyle = '#a3a3ad';
      ctx.font = '500 30px system-ui, sans-serif';
      ctx.fillText(days > 0 ? `${days} dias de diferença` : 'Comparação', W / 2, BOX_H + 120);
      const blob = await new Promise<Blob>((res, rej) => canvas.toBlob(x => (x ? res(x) : rej(new Error('imagem'))), 'image/jpeg', 0.9));
      const result = await shareImage(blob, `comparacao-${a.date}-${b.date}.jpg`, 'Fotos de progresso');
      if (result === 'saved') setStatus('Imagem salva nos downloads.');
    } catch {
      setStatus('Não foi possível montar a imagem.');
    }
  };

  const cell = (p: StoredPhoto, label: string, right = false) => (
    <div className="relative h-full min-w-0 flex-1 overflow-hidden">
      {urls[p.id] && <img src={urls[p.id]} alt={`${label}: ${shortDate(p.date)}`} draggable={false} className="size-full select-none object-cover" style={zoomStyle} />}
      <span className={`pointer-events-none absolute bottom-2 rounded-lg bg-black/60 px-2 py-1 text-xs font-bold text-white ${right ? 'right-2' : 'left-2'}`}>{label} · {shortDate(p.date)}</span>
    </div>
  );

  return (
    <div role="dialog" aria-modal="true" aria-label="Comparar fotos" className="fixed inset-0 z-[60] flex flex-col bg-page text-ink">
      <div className="safe-top flex items-center gap-2 px-4 pt-3">
        <h2 className="min-w-0 flex-1 text-lg font-bold">Comparar fotos</h2>
        <button type="button" onClick={onClose} aria-label="Fechar a comparação" className="flex size-11 items-center justify-center rounded-full text-muted"><Icon name="fechar" /></button>
      </div>
      <p className="px-4 text-sm text-muted">{days > 0 ? `${days} dias entre as duas` : 'As duas são do mesmo dia'} · {poseLabel(a.pose)}{a.pose !== b.pose ? ` e ${poseLabel(b.pose).toLowerCase()}` : ''}</p>
      <div role="radiogroup" aria-label="Jeito de comparar" className="mx-4 mt-2 grid grid-cols-2 gap-1 rounded-xl bg-surface-2 p-1">
        {([['lado', 'Lado a lado'], ['deslizar', 'Deslizar']] as const).map(([id, label]) => (
          <button key={id} type="button" role="radio" aria-checked={mode === id} onClick={() => setMode(id)}
            className={`min-h-10 rounded-lg text-sm font-semibold ${mode === id ? 'bg-primary text-white' : 'text-muted'}`}>{label}</button>
        ))}
      </div>

      <div ref={box} data-testid="area-da-comparacao" {...handlers} className="relative mx-4 mt-3 flex min-h-0 flex-1 touch-none gap-1 overflow-hidden rounded-2xl bg-surface-2">
        {mode === 'lado' ? (
          <>{cell(a, 'Antes')}{cell(b, 'Depois')}</>
        ) : (
          <div className="relative size-full">
            <div className="absolute inset-0">{cell(a, 'Antes')}</div>
            <div className="absolute inset-0" style={{ clipPath: `inset(0 0 0 ${split}%)` }}>{cell(b, 'Depois', true)}</div>
            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-0.5 bg-white" style={{ left: `${split}%` }} />
          </div>
        )}
      </div>
      {mode === 'deslizar' && (
        <label className="mx-4 mt-2 block text-xs font-semibold text-muted">Antes ← → Depois
          <input type="range" min={0} max={100} value={split} onChange={e => setSplit(Number(e.target.value))} aria-label="Divisão entre as fotos" className="mt-1 w-full accent-[var(--color-primary)]" />
        </label>
      )}
      <p className="mx-4 mt-1 text-xs text-faint">Pinça para dar zoom nas duas ao mesmo tempo; dois toques voltam ao normal.</p>

      <div className="safe-bottom mx-4 mt-2 space-y-2 pb-3">
        <div className="grid grid-cols-3 gap-2">
          <button type="button" onClick={() => setPicking(picking === 'antes' ? null : 'antes')} aria-pressed={picking === 'antes'} className="h-11 rounded-xl bg-surface-2 text-sm font-semibold">Trocar antes</button>
          <button type="button" onClick={() => setPicking(picking === 'depois' ? null : 'depois')} aria-pressed={picking === 'depois'} className="h-11 rounded-xl bg-surface-2 text-sm font-semibold">Trocar depois</button>
          <button type="button" onClick={() => void share()} className="h-11 rounded-xl bg-primary text-sm font-bold text-white">Compartilhar</button>
        </div>
        {picking && (
          <ul aria-label={picking === 'antes' ? 'Escolher a foto de antes' : 'Escolher a foto de depois'} className="flex gap-2 overflow-x-auto pb-1">
            {photos.map(p => (
              <li key={p.id} className="w-16 shrink-0">
                <Thumb photo={p} selected={p.id === (picking === 'antes' ? before : after)} label={`Usar a foto de ${shortDate(p.date)}`}
                  onClick={() => { if (picking === 'antes') setBefore(p.id); else setAfter(p.id); setPicking(null); }} />
              </li>
            ))}
          </ul>
        )}
        {status && <p role="status" className="text-sm text-muted">{status}</p>}
      </div>
    </div>
  );
}
