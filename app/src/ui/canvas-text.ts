// Texto no canvas, usado pelas imagens (treino, retrospectiva) e pelo PDF do plano.

export function fontFamily(): string {
  return (typeof getComputedStyle === 'function' && getComputedStyle(document.body).fontFamily) || 'system-ui, sans-serif';
}

/** Corta o texto com reticências para caber na largura. */
export function fit(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  let lo = 0, hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(`${text.slice(0, mid).trimEnd()}…`).width <= width) lo = mid; else hi = mid - 1;
  }
  return `${text.slice(0, lo).trimEnd()}…`;
}

/** Quebra em até `max` linhas; a última leva reticências se sobrar texto. */
export function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, max: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (let i = 0; i < words.length; i++) {
    const next = cur ? `${cur} ${words[i]}` : words[i]!;
    if (ctx.measureText(next).width <= width || !cur) { cur = next; continue; }
    if (lines.length === max - 1) return [...lines, fit(ctx, `${cur} ${words.slice(i).join(' ')}`, width)];
    lines.push(cur);
    cur = words[i]!;
  }
  return [...lines, fit(ctx, cur, width)];
}

