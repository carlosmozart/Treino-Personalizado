export function capitalize(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : '';
}

/** Chave de comparação de nomes de exercício: sem acentos, minúscula e espaços simples. */
export function normalizeExerciseName(name: string | null | undefined): string {
  return String(name ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ');
}

const WEEKDAY_PREFIX = /^(?:segunda|terça|terca|quarta|quinta|sexta|sábado|sabado|domingo)(?:-feira)?\s*[:·-]\s*/i;

/**
 * O nome do treino sem o dia da semana do começo ("Quarta: B: Costas" → "B: Costas"): no treino,
 * na data a mais e no cabeçalho o dia já está claro, e o nome curto cabe numa linha.
 */
export function withoutWeekday(name: string): string {
  const rest = name.replace(WEEKDAY_PREFIX, '').trim();
  return rest || name.trim();
}
