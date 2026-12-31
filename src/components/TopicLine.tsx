import { ArrowRight } from 'lucide-react';

/** The one question of the opening pages, written on a line. */
export function TopicLine({ value, onChange, action }: { value: string; onChange: (topic: string) => void; action: string }) {
  return (
    <div className="topic-line flex items-center gap-4">
      <label htmlFor="topic" className="sr-only">Topic</label>
      <input
        id="topic"
        className="display h-18 min-w-0 flex-1 bg-transparent text-[1.7rem] text-accent outline-none placeholder:text-ink-soft sm:h-20 sm:text-[2.1rem]"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required
        minLength={2}
        maxLength={150}
        autoComplete="off"
        placeholder="Type any topic"
      />
      <button type="submit" className="btn-royal max-sm:!w-13 max-sm:!px-0">
        <span className="max-sm:sr-only">{action}</span> <ArrowRight className="h-5 w-5" aria-hidden="true" />
      </button>
    </div>
  );
}
