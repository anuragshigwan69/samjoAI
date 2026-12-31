import { useState, type FormEvent } from 'react';
import { OnSilk, usePose } from '../components/Emblem';
import { Logo } from '../components/Logo';
import { Rise } from '../components/Rise';
import { TopicLine } from '../components/TopicLine';
import { chosenTopic } from '../lib/chosenTopic';

/** One screen, one question. What SAMJO does with it is left for the lesson to show. */
export function LandingPage() {
  const [topic, setTopic] = useState('');
  usePose('whole');

  function begin(e: FormEvent) {
    e.preventDefault();
    chosenTopic.keep(topic.trim());
    window.location.hash = '#/register';
  }

  return (
    <div className="opening flex min-h-svh flex-col px-6 text-accent sm:px-12 xl:px-20">
      <header className="settle flex h-24 shrink-0 items-center justify-between">
        <OnSilk><Logo /></OnSilk>
        <a href="#/signin" className="quiet-link"><OnSilk>Sign in</OnSilk></a>
      </header>
      <main className="flex flex-1 flex-col justify-end pb-9 pt-10 sm:pb-14">
        <h1 className="text-[min(4.6rem,14vw)] !leading-[0.95] tracking-[-0.03em] sm:text-[clamp(4.4rem,11.6vw,11rem)]">
          <OnSilk><Rise lines={['Finally', 'understand it.']} /></OnSilk>
        </h1>
        <div className="settle mt-8 max-w-xl lg:w-[37vw]" style={{ animationDelay: '0.7s' }}>
          <p className="max-w-[34ch] text-xl leading-snug text-ink sm:text-[1.45rem]">
            Name the topic that never made sense. Learn it at your level, in your own language.
          </p>
          <form onSubmit={begin} className="mt-7 sm:mt-9">
            <TopicLine value={topic} onChange={setTopic} action="Begin" />
          </form>
        </div>
      </main>
    </div>
  );
}
