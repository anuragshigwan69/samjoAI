/** Two circles, the story and the concept, and what they have in common. */
export function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className="inline-flex items-center display gap-2.5 text-2xl leading-none">
      <svg viewBox="0 0 32 24" className="h-6 w-8" aria-hidden="true">
        <circle cx="11" cy="12" r="10" fill="#F5AE2B" />
        <circle cx="21" cy="12" r="10" fill={light ? '#3FA3B3' : '#0B5563'} />
        <path d="M16 3.34a10 10 0 0 1 0 17.32 10 10 0 0 1 0-17.32Z" fill={light ? '#073D48' : '#fff'} />
      </svg>
      SAMJO
    </span>
  );
}
