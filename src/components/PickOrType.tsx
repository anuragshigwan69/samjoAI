import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

/** A text field with a menu of suggestions. Used in place of <datalist>, which some browsers do not open. */
export function PickOrType({ id, value, options, onChange, placeholder, maxLength }: {
  id: string;
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
}) {
  const menu = useId();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  // The whole list shows until the student types, also when a field is already filled in.
  const [typed, setTyped] = useState(false);
  const [active, setActive] = useState(-1);

  const needle = value.trim().toLowerCase();
  const shown = typed && needle ? options.filter((o) => o.toLowerCase().includes(needle)) : options;
  const picked = options.findIndex((o) => o.toLowerCase() === needle);
  const visible = open && shown.length > 0;

  useEffect(() => {
    if (visible && active >= 0) list.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [visible, active]);

  function show() {
    setTyped(false);
    setActive(picked);
    setOpen(true);
  }

  function choose(option: string) {
    onChange(option);
    setOpen(false);
  }

  return (
    <div className="relative">
      <input
        ref={input}
        id={id}
        className="field !pr-12"
        role="combobox"
        aria-expanded={visible}
        aria-controls={menu}
        aria-autocomplete="list"
        aria-activedescendant={visible && active >= 0 ? `${menu}-${active}` : undefined}
        autoComplete="off"
        required
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        onClick={() => !open && show()}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          onChange(e.target.value);
          setTyped(true);
          setActive(-1);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (!visible) show();
            else {
              const step = e.key === 'ArrowDown' ? 1 : -1;
              setActive(active < 0 ? (step > 0 ? 0 : shown.length - 1) : (active + step + shown.length) % shown.length);
            }
          } else if (e.key === 'Enter' && visible && active >= 0) {
            e.preventDefault();
            choose(shown[active]);
          } else if (e.key === 'Escape') setOpen(false);
        }}
      />
      {/* Keyboard users open the menu with the arrow keys. */}
      <button
        type="button"
        tabIndex={-1}
        aria-label="Show the list"
        className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-lg"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          input.current?.focus();
          if (visible) setOpen(false);
          else show();
        }}
      >
        <ChevronDown className={`h-5 w-5 transition-transform ${visible ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      <ul
        ref={list}
        id={menu}
        role="listbox"
        aria-label="Suggestions"
        hidden={!visible}
        className="absolute inset-x-0 top-full z-20 mt-1.5 max-h-72 overflow-y-auto overscroll-contain rounded-[3px] border border-[#a78a80] bg-white py-1.5 text-ink shadow-lg"
        onMouseDown={(e) => e.preventDefault()}
      >
        {shown.map((o, i) => (
          <li
            key={o}
            id={`${menu}-${i}`}
            role="option"
            aria-selected={o === options[picked]}
            className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 px-3.5 leading-tight ${i === active ? 'bg-accent-wash' : ''} ${o === options[picked] ? 'font-semibold text-accent' : ''}`}
            onMouseMove={() => i !== active && setActive(i)}
            onClick={() => choose(o)}
          >
            {o}
            {o === options[picked] && <Check className="h-5 w-5 shrink-0" aria-hidden="true" />}
          </li>
        ))}
      </ul>
    </div>
  );
}
