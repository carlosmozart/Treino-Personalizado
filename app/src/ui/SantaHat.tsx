/** Y17: gorrinho de Natal (presente do advento), desenhado para ficar por cima de um número. */
export function SantaHat({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 32" aria-hidden="true" className={className}>
      <path d="M6 24 C9 12 17 4 27 6 C32 7 35 12 34 17 L30 14 C28 18 27 21 27 24 Z" fill="#c62828" />
      <path d="M27 6 C31 7 34 11 34 16" fill="none" stroke="#a51d1d" strokeWidth="1.5" />
      <rect x="3" y="22" width="27" height="7" rx="3.5" fill="#f2f2f2" />
      <circle cx="34" cy="18" r="4" fill="#f2f2f2" />
    </svg>
  );
}
