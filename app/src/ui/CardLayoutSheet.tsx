import { useState } from 'react';
import type { CardLayout, CardLayoutApi } from '../domain/card-layout';
import { Icon } from './Icon';
import { Sheet } from './Sheet';

/** Quais cartões aparecem e em que ordem, guardado neste aparelho (X6 no Progresso, Y5 no Início). */
export function useCardLayout<Id extends string>(key: string, api: CardLayoutApi<Id>): [CardLayout<Id>, (next: CardLayout<Id>) => void] {
  const [layout, setLayout] = useState(() => { try { return api.parse(localStorage.getItem(key)); } catch { return api.DEFAULT; } });
  const save = (next: CardLayout<Id>) => {
    setLayout(next);
    try { if (api.isDefault(next)) localStorage.removeItem(key); else localStorage.setItem(key, api.serialize(next)); } catch { /* sem armazenamento: vale só até fechar o app */ }
  };
  return [layout, save];
}

/** Painel para esconder, mostrar e reordenar cartões. */
export function CardLayoutSheet<Id extends string>({ open, title = 'Organizar esta tela', intro, layout, api, onChange, onClose, omit = [] }: {
  open: boolean; title?: string; intro: string; layout: CardLayout<Id>; api: CardLayoutApi<Id>;
  /** Cartões que não existem agora (ex.: doses, com o Protocolo desligado): não aparecem na lista. */
  omit?: readonly Id[];
  onChange: (next: CardLayout<Id>) => void; onClose: () => void;
}) {
  return (
    <Sheet title={title} open={open} onClose={onClose}>
      <p className="px-1 pb-2 text-sm text-muted">{intro}</p>
      <ul className="divide-y divide-line">
        {layout.order.map((id, i) => {
          if (omit.includes(id)) return null;
          const label = api.label(id);
          const shown = !layout.hidden.includes(id);
          const fixed = api.isFixed(id);
          return (
            <li key={id} className="flex min-h-14 items-center gap-1">
              <label className="flex min-h-12 min-w-0 flex-1 items-center gap-3">
                <input type="checkbox" role="switch" checked={shown} disabled={fixed} aria-label={`Mostrar ${label}`} onChange={e => onChange(api.setShown(layout, id, e.target.checked))}
                  className="size-6 shrink-0 accent-[var(--color-primary)] disabled:opacity-40" />
                <span className={`truncate font-semibold ${shown ? '' : 'text-faint'}`}>{label}{fixed ? <span className="font-normal text-faint"> (sempre)</span> : null}</span>
              </label>
              <button type="button" aria-label={`Subir ${label}`} disabled={i === 0} onClick={() => onChange(api.move(layout, id, -1))}
                className="grid size-11 shrink-0 place-items-center rounded-xl bg-surface-2 disabled:opacity-30"><Icon name="subir" className="size-5" /></button>
              <button type="button" aria-label={`Descer ${label}`} disabled={i === layout.order.length - 1} onClick={() => onChange(api.move(layout, id, 1))}
                className="grid size-11 shrink-0 place-items-center rounded-xl bg-surface-2 disabled:opacity-30"><Icon name="descer" className="size-5" /></button>
            </li>
          );
        })}
      </ul>
      <div className="mt-3 grid gap-2">
        {!api.isDefault(layout) && (
          <button type="button" onClick={() => onChange(api.DEFAULT)} className="h-12 rounded-xl bg-surface-2 text-base font-bold">Voltar ao padrão</button>
        )}
        <button type="button" onClick={onClose} className="h-12 rounded-xl bg-primary text-base font-bold text-white">Pronto</button>
      </div>
    </Sheet>
  );
}
