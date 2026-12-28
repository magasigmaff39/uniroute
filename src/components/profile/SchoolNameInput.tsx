// «Где вы учитесь сейчас»: a free-text field with suggestions from the base. There are thousands of schools and
// colleges in the country and the base knows only a part of them, so any name can be typed — the suggestions only
// save typing (and spelling) when the school is a known one.
import React, { useMemo, useRef, useState } from 'react';
import type { University } from '../../types';
import { UNIVERSITY_DATABASE } from '../../data/universities';
import { searchInstitutions } from '../../../shared/logic/search.js';
import { useI18n } from '../../i18n/I18nContext';
import { uniName } from '../../utils/uniName';

interface Props {
  value: string | undefined;
  onChange: (name: string) => void;
  /** Schools for a school pupil, colleges for a college student */
  kind: 'school' | 'college';
  placeholder?: string;
}

export const SchoolNameInput: React.FC<Props> = ({ value, onChange, kind, placeholder }) => {
  const { tx } = useI18n();
  const [open, setOpen] = useState(false);
  const blurTimer = useRef<number | undefined>(undefined);
  const pool = useMemo(() => UNIVERSITY_DATABASE.filter((u) => u.category === kind && u.region === 'kazakhstan'), [kind]);
  const text = (value || '').trim();
  const options: University[] = useMemo(() => {
    if (text.length < 2) return [];
    return searchInstitutions(pool, text, { limit: 5 }).filter((u) => uniName(u) !== text);
  }, [pool, text]);

  return (
    <div className="relative">
      <input
        value={value ?? ''}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          blurTimer.current = window.setTimeout(() => setOpen(false), 150);
        }}
        placeholder={placeholder}
        autoComplete="off"
        className="ar-input"
      />
      {open && options.length > 0 && (
        <ul className="absolute z-30 left-0 right-0 mt-1 rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] shadow-[var(--shadow-overlay)] overflow-hidden animate-fadeIn">
          {options.map((u) => (
            <li key={u.id}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  window.clearTimeout(blurTimer.current);
                  onChange(uniName(u));
                  setOpen(false);
                }}
                className="w-full text-left px-3.5 py-2.5 hover:bg-[var(--surface-subtle)] transition-colors"
              >
                <span className="block text-sm font-medium text-slate-900 dark:text-white leading-snug">{uniName(u)}</span>
                <span className="block text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  {u.city}, {tx(u.country)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
