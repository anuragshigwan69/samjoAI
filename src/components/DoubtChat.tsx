import { useState, type FormEvent } from 'react';
import { Send } from 'lucide-react';
import { askDoubt } from '../services/api';
import type { ChatMessage, SavedLesson } from '../types/samjo';
import { Notice } from './Notice';

/** The AI is told to use plain text; this only tidies the odd **bold** or `code` it still sends. */
function Reply({ text }: { text: string }) {
  return (
    <>
      {text.split(/\n+/).filter(Boolean).map((para, i) => (
        <p key={i} className="[&+p]:mt-2">
          {para.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, j) =>
            /^\*\*.+\*\*$/.test(part) ? (
              <strong key={j}>{part.slice(2, -2)}</strong>
            ) : /^`.+`$/.test(part) ? (
              <code key={j} className="rounded bg-accent-wash px-1">{part.slice(1, -1)}</code>
            ) : (
              part
            ),
          )}
        </p>
      ))}
    </>
  );
}

const STARTERS = ['Give me another example', 'Where is this used in real life?', 'What do students often get wrong?'];

export function DoubtChat({
  saved,
  onMessages,
}: {
  saved: SavedLesson;
  onMessages: (id: string, messages: ChatMessage[]) => void;
}) {
  const [input, setInput] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function send(question: string) {
    if (!question || pending) return;
    setPending(question);
    setInput('');
    setError(null);
    try {
      const reply = await askDoubt(saved, saved.messages, question);
      onMessages(saved.id, [
        ...saved.messages,
        { role: 'user', text: question },
        { role: 'model', text: reply },
      ]);
    } catch (err) {
      setInput(question);
      setError(err instanceof Error ? err.message : 'Could not send your doubt. Try again.');
    } finally {
      setPending(null);
    }
  }

  const shown: ChatMessage[] = pending
    ? [...saved.messages, { role: 'user', text: pending }]
    : saved.messages;

  return (
    <section>
      <h2 className="text-4xl sm:text-5xl">Still have a doubt?</h2>
      <div className="mt-6 space-y-5" aria-live="polite">
        {shown.map((m, i) =>
          m.role === 'user' ? (
            <p key={i} className="ml-auto w-fit max-w-[88%] rounded-lg bg-accent px-4 py-2.5 text-white sm:max-w-[70%]">{m.text}</p>
          ) : (
            <div key={i} className="max-w-[68ch] text-lg"><Reply text={m.text} /></div>
          ),
        )}
        {pending && <p className="text-ink-soft">Working on an answer…</p>}
        {error && <Notice>{error}</Notice>}
      </div>
      {!pending && (
        <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Questions to start with">
          {STARTERS.map((q) => <button key={q} type="button" className="chip" onClick={() => send(q)}>{q}</button>)}
        </div>
      )}
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); void send(input.trim()); }} className="mt-4 flex gap-3">
        <input
          className="field"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={600}
          aria-label="Your doubt"
          placeholder="Ask anything about this topic"
        />
        <button type="submit" className="btn-main !px-5" disabled={!input.trim() || !!pending}>
          <Send className="h-5 w-5" aria-hidden="true" /> <span className="sr-only sm:not-sr-only">Ask</span>
        </button>
      </form>
    </section>
  );
}
