import React, { useState } from 'react';
import { Check, ChevronDown, UsersRound } from 'lucide-react';
import type { StudyGoal, UserRole } from '../../types';
import { useI18n } from '../../i18n/I18nContext';
import { GOALS } from '../../utils/goals';

interface GoalPickerProps {
  value: StudyGoal | undefined;
  onChange: (goal: StudyGoal) => void;
  role?: UserRole;
  onRoleChange?: (role: UserRole) => void;
  /** Settings shows the picker without the intro text. */
  compact?: boolean;
}

/** What most applicants come for; the other goals wait behind «Другие цели» so the first choice stays short. */
const USUAL: StudyGoal[] = ['school', 'college', 'bachelor', 'master'];

/** «Куда вы хотите поступить?» — the choice that rebuilds the cabinet around the applicant's goal. */
export const GoalPicker: React.FC<GoalPickerProps> = ({ value, onChange, role = 'student', onRoleChange, compact }) => {
  const { t } = useI18n();
  const [all, setAll] = useState(Boolean(value && !USUAL.includes(value)));
  const shown = all ? [...GOALS].sort((a, b) => Number(USUAL.includes(b.id)) - Number(USUAL.includes(a.id))) : GOALS.filter((g) => USUAL.includes(g.id));
  return (
    <div className="space-y-4">
      {!compact && (
        <div>
          <h2 className="text-lg sm:text-xl font-semibold text-slate-950 dark:text-white">{t('goal.pick.title')}</h2>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1 leading-relaxed">{t('goal.pick.text')}</p>
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5" role="radiogroup" aria-label={t('goal.pick.title')}>
        {shown.map(({ id, icon: Icon }) => {
          const on = value === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(id)}
              className={`relative text-left rounded-xl border p-3.5 transition-[border-color,background-color,box-shadow] duration-150 ${
                on
                  ? 'border-[var(--brand)] shadow-[0_0_0_1px_var(--brand),0_14px_30px_-22px_rgb(11_14_22/0.35)] bg-[var(--surface-raised)]'
                  : 'border-[var(--line)] bg-[var(--surface-raised)] hover:border-[var(--line-strong)] hover:bg-[var(--surface-subtle)]'
              }`}
            >
              <span className="flex items-start gap-3">
                <span className="ar-icon-tile !w-9 !h-9">
                  <Icon className="w-[18px] h-[18px]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-slate-900 dark:text-white leading-snug">{t(`goal.${id}`)}</span>
                  <span className="block text-xs text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug">{t(`goal.${id}.hint`)}</span>
                </span>
              </span>
              {on && (
                <span className="absolute top-2.5 right-2.5 w-5 h-5 rounded-full bg-[var(--brand)] text-white flex items-center justify-center">
                  <Check className="w-3 h-3" />
                </span>
              )}
            </button>
          );
        })}
      </div>
      {!all && (
        <button type="button" onClick={() => setAll(true)} className="ar-link text-sm min-h-9">
          {t('goal.pick.more')} <ChevronDown className="w-4 h-4" />
        </button>
      )}
      {onRoleChange && (
        <label className="flex items-start gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] p-3.5 cursor-pointer">
          <input type="checkbox" checked={role === 'parent'} onChange={(e) => onRoleChange(e.target.checked ? 'parent' : 'student')} className="mt-0.5 w-4 h-4 rounded accent-blue-600 cursor-pointer" />
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
              <UsersRound className="w-4 h-4 text-slate-500 dark:text-zinc-400" /> {t('goal.parent')}
            </span>
            <span className="block text-xs text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug">{t('goal.parent.hint')}</span>
          </span>
        </label>
      )}
    </div>
  );
};
