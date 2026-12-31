import { ArrowRight, Check, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { FilmHero, ReelCaption, useReel } from '../components/FilmHero';
import { Logo } from '../components/Logo';
import { StagePhoto } from '../components/stage/Stage3D';
import { chosenTopic } from '../lib/chosenTopic';
import { FEATURED } from '../lib/ideas';
import { PLACE } from '../lib/look';
import { SAMPLE_STORY } from '../lib/sampleStory';

/** Keeps the topic and goes on to making an account. */
function begin(topic = '') {
  chosenTopic.keep(topic.trim());
  window.location.hash = '#/register';
}

export function LandingPage() {
  const [topic, setTopic] = useState('');
  const [typing, setTyping] = useState(false);
  const reel = useReel(!typing);

  function submit(e: FormEvent) {
    e.preventDefault();
    begin(topic);
  }

  return (
    <div className="bg-film">
      <header className="site-header on-film absolute inset-x-0 top-0 z-10 flex h-18 items-center justify-between px-5 text-white sm:px-10 xl:px-16">
        <Logo light />
        <a href="#/signin" className="btn-quiet bg-ink/70 !px-5 hover:!bg-ink">Sign in</a>
      </header>
      <main>
        <FilmHero shot={reel.show} onHold={reel.setHeld} className="min-h-svh" caption={<ReelCaption reel={reel} onChoose={begin} />}>
          <h1 className="text-[min(2.7rem,11.4vw)] sm:text-[clamp(3rem,5.3vw,5.2rem)] !leading-none">
            {['Understand', 'any topic', 'through a story'].map((words, i) => (
              <span key={words} className="rise" style={{ '--i': i, '--wait': '350ms' } as React.CSSProperties}><span>{words}{' '}</span></span>
            ))}
          </h1>
          <p className="mt-5 max-w-[34ch] text-xl leading-snug text-white/90 sm:text-2xl">
            Type what you are stuck on. Watch it happen to real people. Then see the exact concept behind it.
          </p>
          <form onSubmit={submit} className="mt-8 flex max-w-xl flex-col gap-2.5 sm:flex-row sm:rounded-xl sm:bg-white sm:p-2">
            <input
              aria-label="Topic"
              className="h-14 min-w-0 rounded-lg sm:flex-1 bg-white px-4 text-xl text-ink placeholder:text-ink-soft focus:outline-2 focus:outline-marigold"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              onFocus={() => setTyping(true)}
              onBlur={() => setTyping(false)}
              required
              minLength={2}
              maxLength={150}
              placeholder={`Try "${reel.show.topic}"`}
            />
            <button type="submit" className="btn-main !min-h-14 whitespace-nowrap hover:!bg-ink hover:!text-white">
              Make my story <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </form>
        </FilmHero>
        <Meeting />
        <Places />
        <TryTest />
        <Closing />
      </main>
    </div>
  );
}

const BOXES = SAMPLE_STORY.scenes[0];

/** The story and the concept slide together as the visitor scrolls, and become the logo. */
function Meeting() {
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = section.current!;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const { top, height } = el.getBoundingClientRect();
      const p = Math.max(0, Math.min(1, -top / (height - window.innerHeight)));
      // Together a little before the end, so there is time to read what they share.
      const near = Math.min(1, p / 0.72);
      el.style.setProperty('--p', String(near * near * (3 - 2 * near)));
      el.style.setProperty('--shared', String(Math.max(0, Math.min(1, (p - 0.55) / 0.17))));
    };
    const ask = () => { frame ||= requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('resize', ask);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', ask);
      window.removeEventListener('resize', ask);
    };
  }, []);

  return (
    <section ref={section} className="relative bg-story-wash motion-safe:h-[260svh]">
      <div className="sticky top-0 flex h-svh min-h-[36rem] flex-col overflow-hidden px-5 pt-8 sm:px-10 lg:pt-12">
        <h2 className="mx-auto max-w-[18em] text-center text-3xl sm:text-5xl lg:text-6xl">The story and the concept are the same thing</h2>
        <div className="meet relative flex-1">
          <div className="meet-b grid place-items-center bg-accent text-white">
            <StackDrawing />
          </div>
          <div className="meet-a bg-story">
            {/* Moved aside, so that the boxes stay in view when the circles overlap */}
            <div className="absolute inset-y-0 -left-[18%] w-[118%] max-md:left-0 max-md:w-full">
              <StagePhoto scene={BOXES} shot={0} width={820} height={760} />
            </div>
            <div className="meet-lens bg-white" />
          </div>
          <p className="absolute left-1/2 top-1/2 w-[calc(var(--d)*0.36)] -translate-x-1/2 -translate-y-1/2 text-center text-ink max-md:w-[calc(var(--d)*0.8)]" style={{ opacity: 'var(--shared, 1)' }}>
            <span className="display block text-[clamp(1.4rem,2.5vw,2.6rem)] leading-none">Last in, first out</span>
          </p>
        </div>
        <dl className="mx-auto grid w-full max-w-5xl grid-cols-2 gap-6 pb-7 text-center leading-snug sm:text-xl lg:pb-10">
          <div>
            <dt className="font-semibold text-story">In the story</dt>
            <dd>The last box loaded is the first one taken off.</dd>
          </div>
          <div>
            <dt className="font-semibold text-accent">In the topic</dt>
            <dd>In a stack, the last item pushed is the first one popped.</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}

/** A stack as a textbook draws it. Sits in the part of the circle that stays visible. */
function StackDrawing() {
  return (
    <svg viewBox="0 0 200 200" className="h-full w-full" role="img" aria-label="A stack of three items. Push adds to the top, pop takes from the top.">
      <g fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="max-md:[transform:translate(6px,63px)_scale(0.72)]">
        <path d="M104 78v66h52V78" />
        <rect x="108" y="122" width="44" height="18" fill="#0f6c7a" />
        <rect x="108" y="101" width="44" height="18" fill="#0f6c7a" />
        <rect x="108" y="80" width="44" height="18" fill="#f5ae2b" stroke="#f5ae2b" />
        <path d="M118 52v18m-5-5 5 5 5-5M142 70V52m-5 5 5-5 5 5" />
        <g fill="currentColor" stroke="none" fontSize="10" fontWeight="600" textAnchor="middle">
          <text x="118" y="46">push</text>
          <text x="142" y="46">pop</text>
          <text x="130" y="93" fill="#15232b">3rd in</text>
          <text x="130" y="114">2nd in</text>
          <text x="130" y="135">1st in</text>
        </g>
      </g>
    </svg>
  );
}

/** Seven topics as seven places. The one being looked at opens up. */
function Places() {
  const [open, setOpen] = useState(1);
  return (
    <section className="on-film bg-film py-20 text-white lg:py-28">
      <h2 className="px-5 text-4xl sm:px-10 sm:text-5xl lg:text-6xl xl:px-16">Every topic gets its own story</h2>
      <div className="mt-10 flex snap-x snap-mandatory gap-2 overflow-x-auto px-5 [scrollbar-width:none] sm:px-10 lg:h-[34rem] lg:overflow-visible xl:px-16">
        {FEATURED.map((f, i) => {
          const place = PLACE[f.scene.backdrop];
          return (
            <button
              key={f.topic}
              type="button"
              data-open={open === i}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setOpen(i)}
              onFocus={() => setOpen(i)}
              onClick={() => begin(f.topic)}
              className="place-panel group relative h-[27rem] min-w-[78%] snap-center overflow-hidden rounded-xl text-left sm:min-w-[24rem] lg:h-full lg:min-w-0"
              style={{ backgroundColor: place.colour }}
            >
              <span className="absolute inset-x-0 top-0 bottom-36 lg:left-1/2 lg:right-auto lg:w-[38rem] place-photo">
                <StagePhoto scene={f.scene} shot={f.scene.shot} cast={f.cast} width={760} height={500} />
              </span>
              <span className="place-colour absolute inset-x-0 bottom-0 h-36" style={{ backgroundColor: place.colour }} />
              {/* Full text while open; only the name, turned on its side, while closed. */}
              <span className={`absolute bottom-0 left-0 flex h-36 w-full flex-col justify-center px-6 transition-opacity duration-300 lg:w-[34rem] ${open === i ? 'lg:opacity-100 lg:delay-200' : 'lg:opacity-0'}`}>
                <span className="display text-3xl">{f.topic}</span>
                <span className="mt-1.5 text-lg leading-snug text-white/90">{f.story}</span>
              </span>
              <span aria-hidden="true" className={`display absolute bottom-5 left-1/2 hidden rotate-180 whitespace-nowrap text-2xl [writing-mode:vertical-rl] transition-opacity duration-300 lg:block lg:-translate-x-1/2 ${open === i ? 'opacity-0' : 'delay-200'}`}>
                {f.topic}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

const OPTIONS = ['The box loaded first', 'The box loaded last', 'Any box, the order does not matter'];
const RIGHT = 1;

/** One real question, so visitors feel what the test is like. */
function TryTest() {
  const [picked, setPicked] = useState<number | null>(null);
  return (
    <section className="on-film bg-plum px-5 py-20 text-white sm:px-10 lg:py-28 xl:px-16">
      <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-2 lg:items-center lg:gap-20">
        <div>
          <h2 className="text-4xl sm:text-5xl lg:text-6xl">Then prove that you got it</h2>
          <p className="mt-5 max-w-[42ch] text-xl leading-snug text-white/90">
            Every lesson ends with a test: ten questions, one mark each, with the right answers explained. Still have a doubt? Ask it right there.
          </p>
        </div>
        <div role="group" aria-labelledby="try-question">
          <h3 id="try-question" className="text-2xl">Kabir unloads the boxes. Which one can he take first?</h3>
          <div className="mt-5 space-y-2.5">
            {OPTIONS.map((option, i) => {
              const shown = picked !== null && (i === RIGHT || i === picked);
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={picked === i}
                  onClick={() => setPicked(i)}
                  className={`flex min-h-14 w-full items-center justify-between gap-4 rounded-lg px-5 py-3 text-left text-lg font-medium leading-tight text-ink transition-colors duration-300 ${shown ? (i === RIGHT ? 'bg-marigold' : 'bg-alert-wash') : 'bg-white hover:bg-plum-wash'}`}
                >
                  {option}
                  {shown && (i === RIGHT ? <Check className="h-6 w-6 shrink-0" aria-label="Right" /> : <X className="h-6 w-6 shrink-0 text-alert" aria-label="Not right" />)}
                </button>
              );
            })}
          </div>
          <p aria-live="polite" className="mt-4 min-h-14 text-lg leading-snug">
            {picked !== null && <span key={picked} className="fade-in block">{picked === RIGHT ? 'Right.' : 'Not this one.'} The last box went on top, so it has to come off first. That is a stack.</span>}
          </p>
        </div>
      </div>
    </section>
  );
}

const ASKED: [lang: string, text: string][] = [
  ['en', 'What do you want to understand?'],
  ['hi', 'आप क्या समझना चाहते हैं?'],
  ['mr', 'तुम्हाला काय समजून घ्यायचे आहे?'],
  ['ta', 'நீங்கள் எதைப் புரிந்துகொள்ள விரும்புகிறீர்கள்?'],
  ['te', 'మీరు ఏమి అర్థం చేసుకోవాలనుకుంటున్నారు?'],
  ['bn', 'আপনি কী বুঝতে চান?'],
  ['gu', 'તમે શું સમજવા માંગો છો?'],
  ['kn', 'ನೀವು ಏನನ್ನು ಅರ್ಥಮಾಡಿಕೊಳ್ಳಲು ಬಯಸುತ್ತೀರಿ?'],
  ['ml', 'നിങ്ങൾക്ക് എന്താണ് മനസ്സിലാക്കേണ്ടത്?'],
  ['pa', 'ਤੁਸੀਂ ਕੀ ਸਮਝਣਾ ਚਾਹੁੰਦੇ ਹੋ?'],
];
/** The first letter of each language's own name. */
const LETTERS = ['E', 'हि', 'म', 'த', 'తె', 'বা', 'ગુ', 'ಕ', 'മ', 'ਪੰ'];
const NAMES = ['English', 'हिन्दी', 'मराठी', 'தமிழ்', 'తెలుగు', 'বাংলা', 'ગુજરાતી', 'ಕನ್ನಡ', 'മലയാളം', 'ਪੰਜਾਬੀ'];

const READERS = [{ name: 'Meera', look: 'girl' as const }, { name: 'Vivek', look: 'man' as const }];
const READING = { backdrop: 'library', action: 'show', prop: 'book', speaker: 0, moods: { left: 'happy', right: 'happy' } } as const;

/** The same question in every language SAMJO teaches in. */
function Closing() {
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  const [seen, setSeen] = useState(false);
  const section = useRef<HTMLElement>(null);

  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => setSeen(entry.isIntersecting), { threshold: 0.3 });
    watch.observe(section.current!);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    if (!seen || held || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % ASKED.length), 2600);
    return () => clearInterval(timer);
  }, [seen, held]);

  const [lang, asked] = ASKED[index];
  return (
    <section ref={section} className="overflow-hidden bg-marigold px-5 pb-10 pt-16 sm:px-10 lg:pt-24 xl:px-16">
      <div className="mx-auto max-w-7xl">
        <div className="lg:grid lg:grid-cols-[1fr_30rem] lg:items-center lg:gap-10">
        <div>
        <h2 lang={lang} className="flex min-h-[3.5em] max-w-[13em] items-end text-[clamp(2.4rem,4.9vw,4.6rem)] !leading-[1.15]">
          <span key={lang} className="rise"><span>{asked}</span></span>
        </h2>
        <ul className="mt-8 flex flex-wrap gap-x-1 gap-y-1" aria-label="Languages" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}>
          {NAMES.map((name, i) => (
            <li key={name}>
              <button type="button" lang={ASKED[i][0]} aria-pressed={i === index} onClick={() => { setIndex(i); setHeld(true); }} className={`min-h-11 rounded-lg px-3.5 text-lg font-medium transition-colors duration-300 ${i === index ? 'bg-ink text-white' : 'hover:bg-ink/10'}`}>{name}</button>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => begin()} className="btn-main mt-10 !min-h-16 !bg-accent-deep !px-9 !text-2xl hover:!bg-ink">
          Start learning <ArrowRight className="h-6 w-6" aria-hidden="true" />
        </button>
        </div>
        {/* The logo again: a story, a concept, and the student's own language where they meet. */}
        <div aria-hidden="true" className="relative mx-auto mt-14 h-[13.5rem] w-[21rem] sm:h-72 sm:w-[28rem] lg:mt-0 lg:h-[19rem] lg:w-[30rem]">
          <div className="absolute right-0 aspect-square h-full rounded-full bg-accent" />
          <div className="absolute left-0 aspect-square h-full overflow-hidden rounded-full bg-story">
            <StagePhoto scene={READING} cast={READERS} shot={0} width={700} height={700} />
            <div className="closing-lens absolute aspect-square h-full rounded-full bg-white" />
          </div>
          <span key={lang} lang={lang} className="display fade-in absolute inset-0 grid place-items-center text-6xl sm:text-7xl">{LETTERS[index]}</span>
        </div>
        </div>
        <footer className="mt-20 flex flex-wrap items-center justify-between gap-4 border-t border-ink/25 pt-6">
          <Logo />
          <p>Stories and answers are written by AI, so check important facts.</p>
        </footer>
      </div>
    </section>
  );
}
