import { LOGO_PATH } from '../lib/mark';

/** The mark and the name, in the colour of the text around them. */
export function Logo() {
  return (
    <span className="inline-flex items-center gap-3 leading-none">
      <svg viewBox="-49 -55 98 110" className="h-9 w-8" fill="currentColor" aria-hidden="true"><path d={LOGO_PATH} /></svg>
      <span className="display text-[1.7rem] tracking-[0.02em]">SAMJO</span>
    </span>
  );
}
