import { useState } from 'react';
import { CREDITS } from '../../data/credits';
import { Sheet } from '../../ui/Sheet';

/** Créditos e licenças (Q3): a atribuição que a CC BY-SA pede, num lugar fixo do app. */
export function CreditsButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="h-11 font-semibold text-primary">Créditos e licenças</button>
      <Sheet title="Créditos e licenças" open={open} onClose={() => setOpen(false)}>
        <div className="space-y-4 px-1 pb-3 text-sm">
          {CREDITS.map(s => (
            <section key={s.title}>
              <h3 className="font-bold">{s.title}</h3>
              {s.paragraphs.map((p, i) => (
                <p key={i} className="mt-1 text-muted">
                  {p.map((t, j) => (typeof t === 'string' ? t : <a key={j} className="font-semibold text-info underline" href={t.href} target="_blank" rel="noreferrer">{t.text}</a>))}
                </p>
              ))}
            </section>
          ))}
        </div>
      </Sheet>
    </>
  );
}
