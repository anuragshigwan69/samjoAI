import type { ReactNode } from 'react';

export function Notice({ children, tone = 'problem' }: { children: ReactNode; tone?: 'problem' | 'info' }) {
  return (
    <div
      role={tone === 'problem' ? 'alert' : 'status'}
      className={`rounded-lg px-4 py-3 leading-snug ${tone === 'problem' ? 'bg-alert-wash text-alert' : 'bg-accent-wash text-accent-deep'}`}
    >
      {children}
    </div>
  );
}
