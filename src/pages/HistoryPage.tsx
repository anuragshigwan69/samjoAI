import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Notice } from '../components/Notice';
import { LessonPoster } from '../components/Poster';
import type { SavedLesson } from '../types/samjo';

export function HistoryPage({ lessons, onDelete }: {
  lessons: SavedLesson[];
  onDelete: (id: string) => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const needle = search.trim().toLowerCase();
  const shown = lessons.filter((l) =>
    [l.topic, l.lesson.title, l.field].some((t) => t.toLowerCase().includes(needle)),
  );

  async function remove(id: string) {
    setError(null);
    try {
      await onDelete(id);
    } catch {
      setError('Could not delete that lesson. Check your connection and try again.');
    }
    setConfirming(null);
  }

  return (
    <>
      <div className="on-film bg-accent px-5 py-9 text-white sm:px-8 sm:py-11">
        <div className="mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-x-10 gap-y-5">
          <h1 className="text-5xl sm:text-6xl">History</h1>
          {lessons.length > 0 && (
            <input className="field max-w-md" type="search" aria-label="Search your history" placeholder="Search your topics" value={search} onChange={(e) => setSearch(e.target.value)} />
          )}
        </div>
      </div>
      <div className="mx-auto w-full max-w-7xl px-5 py-9 sm:px-8 sm:py-11">
      {lessons.length === 0 ? (
        <div>
          <p className="max-w-[52ch] text-lg">Every topic you learn is kept here, along with the doubts you asked.</p>
          <a href="#/" className="btn-main mt-5">Learn your first topic</a>
        </div>
      ) : (
        <>
          {error && <div className="mb-6"><Notice>{error}</Notice></div>}
          {shown.length === 0 && <p>No topic matches “{search.trim()}”.</p>}
          <ul className="grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
            {shown.map((l) => {
              const doubts = Math.ceil(l.messages.length / 2);
              return (
                <li key={l.id} className="flex flex-col">
                  <div className="flex-1"><LessonPoster saved={l} /></div>
                  <div className="mt-1 flex min-h-11 items-center justify-between gap-2 text-ink-soft">
                    {confirming === l.id ? (
                      <>
                        <span className="text-ink">Delete this lesson?</span>
                        <span className="flex">
                          <button type="button" className="btn-quiet text-alert" onClick={() => remove(l.id)}>Delete</button>
                          <button type="button" className="btn-quiet" onClick={() => setConfirming(null)}>Keep</button>
                        </span>
                      </>
                    ) : (
                      <>
                        <span>
                          {new Date(l.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
                          {doubts > 0 && `, ${doubts} ${doubts === 1 ? 'doubt' : 'doubts'}`}
                        </span>
                        <button type="button" className="btn-quiet w-11 !px-0" aria-label={`Delete ${l.lesson.title}`} onClick={() => setConfirming(l.id)}>
                          <Trash2 className="h-5 w-5" aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
      </div>
    </>
  );
}
