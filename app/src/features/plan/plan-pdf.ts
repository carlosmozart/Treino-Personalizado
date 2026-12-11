// V18: desenha o plano em páginas A4 (150 ppp) num canvas e junta tudo num PDF. Fundo branco e
// tinta escura, para imprimir; a figura de cada exercício é a posição inicial da ilustração.
import { loadIllustration } from '../../data/illustrations';
import type { Plan } from '../../domain/model';
import { fit, fontFamily, wrap } from '../progress/workout-card-image';
import { pdfFromJpegs, type PdfPage } from './pdf-writer';
import { planPrintDays, type PrintDay } from './plan-print';

const W = 1240;
const H = 1754;
const M = 90;
const INK = '#111827';
const MUTED = '#4b5563';
const LINE = '#d1d5db';
const FIG_W = 96;
const FIG_H = 140;
const ROW_GAP = 22;
const FOOTER = 70;

async function figure(id: string | null): Promise<HTMLImageElement | null> {
  if (!id) return null;
  const frames = await loadIllustration(id).catch(() => null);
  if (!frames) return null;
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(frames.start.replace(/currentColor/g, '#374151'))}`;
  try { await img.decode(); return img; } catch { return null; }
}

function jpeg(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => canvas.toBlob(b => {
    if (!b) { reject(new Error('canvas vazio')); return; }
    void b.arrayBuffer().then(a => resolve(new Uint8Array(a)), reject);
  }, 'image/jpeg', 0.86));
}

export async function planPdfBlob(plan: Plan, accent: string, appName: string, today: string): Promise<Blob> {
  const days = planPrintDays(plan);
  const figs = new Map<string, HTMLImageElement | null>();
  await Promise.all([...new Set(days.flatMap(d => d.rows.map(r => r.illustration)).filter((x): x is string => !!x))]
    .map(async id => { figs.set(id, await figure(id)); }));

  const font = fontFamily();
  const canvases: HTMLCanvasElement[] = [];
  let ctx!: CanvasRenderingContext2D;
  let y = 0;
  const newPage = () => {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.textBaseline = 'top';
    canvases.push(c);
    y = M;
  };
  const room = (h: number) => { if (y + h > H - M - FOOTER) newPage(); };
  const text = (s: string, size: number, color: string, weight = 400, x = M, width = W - M * 2) => {
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.fillStyle = color;
    ctx.fillText(fit(ctx, s, width), x, y);
  };
  const lines = (s: string, size: number, width: number, max: number) => {
    ctx.font = `400 ${size}px ${font}`;
    return s ? wrap(ctx, s, width, max) : [];
  };

  newPage();
  // capa: nome, descrição e de quando é
  text(plan.name, 58, INK, 800);
  y += 76;
  ctx.fillStyle = accent;
  ctx.fillRect(M, y, 120, 8);
  y += 30;
  for (const l of lines(plan.description.trim(), 28, W - M * 2, 3)) { text(l, 28, MUTED); y += 38; }
  text(`${days.length} ${days.length === 1 ? 'treino' : 'treinos'}${plan.trainingTime ? ` · horário ${plan.trainingTime}` : ''} · ${today}`, 26, MUTED);
  y += 60;

  const rowHeight = (r: PrintDay['rows'][number]) => {
    const tip = lines(r.tip, 24, W - M * 2 - FIG_W - 30, 2).length;
    return Math.max(FIG_H, 46 + 40 + tip * 32) + ROW_GAP;
  };

  for (const day of days) {
    const head = 64 + (day.subtitle ? 40 : 0) + lines(day.note, 24, W - M * 2, 3).length * 32 + 16;
    room(head + rowHeight(day.rows[0]!)); // o título não fica sozinho no fim da página
    ctx.fillStyle = accent;
    ctx.fillRect(M, y + 6, 10, 44);
    text(day.title, 42, INK, 800, M + 26, W - M * 2 - 26);
    y += 64;
    if (day.subtitle) { text(day.subtitle, 26, MUTED, 400, M + 26, W - M * 2 - 26); y += 40; }
    for (const l of lines(day.note, 24, W - M * 2, 3)) { text(`✎ ${l}`, 24, MUTED); y += 32; }
    y += 16;
    for (const row of day.rows) {
      const h = rowHeight(row);
      room(h);
      const img = row.illustration ? figs.get(row.illustration) : null;
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(M, y, FIG_W, FIG_H, 14);
      ctx.stroke();
      if (img) ctx.drawImage(img, M + 4, y + 4, FIG_W - 8, FIG_H - 8);
      const x = M + FIG_W + 30;
      const width = W - x - M;
      const top = y;
      y = top + 8;
      text(row.name, 34, INK, 700, x, width);
      y += 46;
      text(row.detail, 28, INK, 400, x, width);
      y += 40;
      for (const l of lines(row.tip, 24, width, 2)) { text(l, 24, MUTED, 400, x, width); y += 32; }
      y = top + h - ROW_GAP / 2;
      ctx.fillStyle = LINE;
      ctx.fillRect(x, y, width, 1);
      y += ROW_GAP / 2;
    }
    y += 30;
  }

  // rodapé com o número da página, agora que o total é conhecido
  canvases.forEach((c, i) => {
    const g = c.getContext('2d')!;
    g.font = `400 22px ${font}`;
    g.fillStyle = MUTED;
    g.textBaseline = 'alphabetic';
    g.fillText(`${appName} · ${plan.name}`, M, H - M + 20);
    const n = `Página ${i + 1} de ${canvases.length}`;
    g.fillText(n, W - M - g.measureText(n).width, H - M + 20);
  });

  const pages: PdfPage[] = [];
  for (const c of canvases) pages.push({ jpeg: await jpeg(c), width: W, height: H });
  return new Blob([pdfFromJpegs(pages, plan.name)], { type: 'application/pdf' });
}
