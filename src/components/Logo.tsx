export function LogoMark({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sun via-coral to-lilac text-ink-950 shadow-[0_8px_30px_rgba(251,113,133,0.35)] ${className}`}
      aria-hidden
    >
      <svg viewBox="0 0 24 24" fill="none" className="h-[62%] w-[62%]">
        <path d="M4 9c2.5-3 5-3 7.5 0s5 3 8 0" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M4 15c2.5-3 5-3 7.5 0s5 3 8 0" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" opacity="0.6" />
      </svg>
    </span>
  );
}
