import { progressLayout, type ProgressLayout } from '../../domain/progress-layout';
import { CardLayoutSheet, useCardLayout } from '../../ui/CardLayoutSheet';

/** X6: quais cartões do Progresso aparecem e em que ordem, guardado neste aparelho. */
export const useProgressLayout = () => useCardLayout('tp-progresso-cartoes', progressLayout);

/** X6: painel para esconder, mostrar e reordenar os cartões da aba Estatísticas. */
export function ProgressLayoutSheet({ open, layout, onChange, onClose }: { open: boolean; layout: ProgressLayout; onChange: (next: ProgressLayout) => void; onClose: () => void }) {
  return (
    <CardLayoutSheet open={open} layout={layout} api={progressLayout} onChange={onChange} onClose={onClose}
      intro="Escolha o que aparece em Estatísticas e em que ordem. Esconder não apaga nada; vale só neste aparelho." />
  );
}
