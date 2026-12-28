// Shared pieces of every «choose an institution» screen (the test, «Добавить в мой список», «Где вы учитесь»):
// the search that understands Russian names and abbreviations, the «вуз / колледж / школа» tabs and the form that
// adds an institution by hand when neither the base nor the world list has it — so nobody is left with «не найдено».
import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import type { University, WorldUniversity } from '../../types';
import { UNIVERSITY_DATABASE } from '../../data/universities';
import { rankInstitutions, searchInstitutions } from '../../../shared/logic/search.js';
import { COUNTRY_RU, manualInstitution } from '../../../shared/logic/world.js';
import { useI18n } from '../../i18n/I18nContext';
import { Chips, Field, TextInput } from '../profile/fields';

export type InstitutionKind = 'university' | 'college' | 'school';
export type KindFilter = InstitutionKind | 'all';
export const KINDS: InstitutionKind[] = ['university', 'college', 'school'];

export const kindOf = (u: Pick<University, 'category'>): InstitutionKind => (u.category === 'college' || u.category === 'school' ? u.category : 'university');

/** Institutions of the base that match the typed text (best first), narrowed by kind and country. */
export function findInstitutions(query: string, opts: { kind?: KindFilter; country?: string; limit?: number } = {}): University[] {
  const narrowed = opts.country || (opts.kind && opts.kind !== 'all');
  const pool = narrowed ? UNIVERSITY_DATABASE.filter((u) => (!opts.kind || opts.kind === 'all' || kindOf(u) === opts.kind) && (!opts.country || u.country === opts.country)) : UNIVERSITY_DATABASE;
  return searchInstitutions(pool, query, { limit: opts.limit ?? 40 });
}

/**
 * Closer matches under another tab: «медколледж» typed while «Вузы» is open finds medical universities by the word
 * «мед…», yet the colleges are what was asked for. Only hits that are strictly better than the best one of the open
 * tab are returned, so a city typed under «Колледжи» does not bring the universities of that city.
 */
export function findElsewhere(query: string, opts: { kind: KindFilter; country?: string; limit?: number }): University[] {
  if (!query.trim() || opts.kind === 'all') return [];
  const pool = opts.country ? UNIVERSITY_DATABASE.filter((u) => u.country === opts.country) : UNIVERSITY_DATABASE;
  const ranked = rankInstitutions(pool, query);
  const bestHere = ranked.find((x) => kindOf(x.item) === opts.kind)?.score ?? 0;
  return ranked
    .filter((x) => kindOf(x.item) !== opts.kind && x.score > bestHere)
    .slice(0, opts.limit ?? 3)
    .map((x) => x.item);
}

/** «Все · Вузы · Колледжи · Школы» */
export const KindTabs: React.FC<{ value: KindFilter; onChange: (k: KindFilter) => void; withAll?: boolean }> = ({ value, onChange, withAll = true }) => {
  const { t } = useI18n();
  const options: KindFilter[] = withAll ? ['all', ...KINDS] : KINDS;
  return (
    <div role="tablist" aria-label={t('pick.type.label')} className="flex flex-wrap gap-1.5">
      {options.map((k) => (
        <button key={k} type="button" role="tab" aria-selected={value === k} onClick={() => onChange(k)} className="ar-chip min-h-9 px-3 text-[13px]">
          {t(`pick.type.${k}`)}
        </button>
      ))}
    </div>
  );
};

/** Countries of the hand-made record: Kazakhstan and the neighbours first, then the alphabet. */
const FIRST = ['KZ', 'RU', 'KG', 'UZ', 'TR', 'CN', 'KR', 'US', 'CA', 'DE', 'GB'];
const COUNTRY_OPTIONS: [string, string][] = (() => {
  const all = Object.entries(COUNTRY_RU as Record<string, string>);
  const rest = all.filter(([code]) => !FIRST.includes(code)).sort((a, b) => a[1].localeCompare(b[1], 'ru'));
  return [...(FIRST.map((code) => all.find(([c]) => c === code)).filter(Boolean) as [string, string][]), ...rest];
})();

interface ManualFormProps {
  /** What the applicant has typed into the search — the likely name */
  initialName: string;
  initialKind?: InstitutionKind;
  onAdd: (entry: WorldUniversity) => void;
  onCancel?: () => void;
  submitLabel?: string;
}

/** «Нет в списке? Добавьте вручную»: the name, what it is, the country, the city and the site when known. */
export const ManualInstitutionForm: React.FC<ManualFormProps> = ({ initialName, initialKind = 'university', onAdd, onCancel, submitLabel }) => {
  const { t, tx } = useI18n();
  const [name, setName] = useState(initialName);
  const [kind, setKind] = useState<InstitutionKind>(initialKind);
  const [countryCode, setCountryCode] = useState('KZ');
  const [city, setCity] = useState('');
  const [web, setWeb] = useState('');
  const ready = name.trim().length >= 3;

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600 dark:text-zinc-300 leading-relaxed">{t('pick.manual.hint')}</p>
      <Field label={t('pick.manual.name')}>
        <TextInput value={name} onChange={setName} placeholder={t('pick.manual.namePh')} />
      </Field>
      <Field label={t('pick.manual.type')}>
        <Chips options={KINDS} value={kind} onChange={setKind} label={(k) => t(`pick.manual.kind.${k}`)} />
      </Field>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label={t('pick.manual.country')}>
          <select value={countryCode} onChange={(e) => setCountryCode(e.target.value)} className="ar-input">
            {COUNTRY_OPTIONS.map(([code, country]) => (
              <option key={code} value={code}>
                {tx(country)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('pick.manual.city')} optional>
          <TextInput value={city} onChange={setCity} placeholder={t('pick.manual.cityPh')} />
        </Field>
      </div>
      <Field label={t('pick.manual.site')} optional>
        <TextInput value={web} onChange={setWeb} placeholder="example.edu.kz" />
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={!ready} onClick={() => onAdd(manualInstitution({ name, category: kind, countryCode, city, web }))} className="ar-btn ar-btn-primary">
          <Plus className="w-4 h-4" /> {submitLabel || t('pick.manual.add')}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className="ar-btn ar-btn-quiet">
            {t('common.cancel')}
          </button>
        )}
      </div>
    </div>
  );
};
