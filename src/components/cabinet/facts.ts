// Human-readable values of profile facts, shared by the cabinet, the tests and the profile editor.
import { nameLanguage, uniShort } from '../../utils/uniName';
import { budgetLabel } from '../../utils/money';
import type { ApplicantProfile, ProfileFact } from '../../types';
import { UNIVERSITY_BY_ID } from '../../data/universities';
import { PROFESSION_BY_ID, SPHERE_BY_ID, pickText, spheresOfMajors } from '../../../shared/data/professions.js';

type T = (key: string, vars?: Record<string, string | number>) => string;

export const GRADE_LABELS: Record<string, string> = {
  grade_7: '7 класс',
  grade_8: '8 класс',
  grade_9: '9 класс',
  grade_10: '10 класс',
  grade_11: '11 класс',
  grade_12: '12 класс',
  college: 'Учусь в колледже',
  gap_year: 'Уже окончил(а) школу',
};

export const SCHOOL_LABELS: Record<ApplicantProfile['schoolType'], string> = {
  standard: 'Обычная школа',
  gymnasium: 'Гимназия или лицей',
  nis: 'НИШ',
  bil: 'БИЛ (бывший КТЛ)',
  rfms: 'РФМШ',
  private: 'Частная школа',
  international: 'Международная школа',
  college: 'Колледж',
  university: 'Вуз',
};

export const EXTRA_CHIPS = [
  { id: 'olympiad', label: 'Олимпиады' },
  { id: 'hackathon', label: 'Хакатоны' },
  { id: 'research', label: 'Исследования' },
  { id: 'volunteer', label: 'Волонтёрство' },
  { id: 'startup', label: 'Стартап / клуб' },
  { id: 'debate', label: 'Дебаты / MUN' },
  { id: 'sport', label: 'Спорт' },
  { id: 'media', label: 'Медиа / дизайн' },
  { id: 'internship', label: 'Стажировка' },
];

export function factValue(fact: ProfileFact, p: ApplicantProfile, t: T): string {
  switch (fact) {
    case 'name':
      return p.name;
    case 'birthDate':
      return p.birthDate ? new Date(p.birthDate).toLocaleDateString('ru-RU') : '';
    case 'age':
      return String(p.age);
    case 'location':
      return [p.city, p.country].filter(Boolean).join(', ');
    case 'grade':
      return t(GRADE_LABELS[p.grade] || p.grade);
    case 'targetTrack':
      return t(`pf.track.${p.targetTrack || 'university'}`);
    case 'schoolType':
      return t(SCHOOL_LABELS[p.schoolType] || p.schoolType);
    case 'schoolName':
      return p.schoolName || '';
    case 'gpa':
      return `${p.gpa.toFixed(2)} / ${p.gpaScale}`;
    case 'profileSubjects':
      return (p.profileSubjects || []).join(', ');
    case 'english': {
      const parts = [p.englishLevel || '', p.hasIelts && p.ieltsScore ? `IELTS ${p.ieltsScore}` : ''].filter(Boolean);
      return parts.length ? parts.join(' · ') : t('fact.value.noIelts');
    }
    case 'exams': {
      const parts = [
        p.hasIelts && p.ieltsScore ? `IELTS ${p.ieltsScore}` : '',
        p.hasSat && p.satScore ? `SAT ${p.satScore}` : '',
        p.hasUnt && p.untScore ? `${t('fact.value.unt')} ${p.untScore}` : '',
      ].filter(Boolean);
      return parts.length ? parts.join(' · ') : t('fact.value.noExams');
    }
    case 'otherExams':
      return (p.otherExams || [])
        .filter((e) => e.name)
        .map((e) => (e.score ? `${e.name} ${e.score}` : e.name))
        .join(', ');
    case 'olympiadLevel':
      return t(`quick.olympiad.${p.olympiadLevel || 'none'}`);
    case 'olympiadDetails':
      return p.olympiadDetails || '';
    case 'leadership':
      return (p.leadershipActivities || []).join('; ');
    case 'extracurriculars':
      return (p.extracurriculars || []).map((id) => t(EXTRA_CHIPS.find((c) => c.id === id)?.label || id)).join(', ');
    case 'interests':
      return (p.interests || []).join(', ');
    case 'skills':
      return (p.skills || []).join(', ');
    case 'majors': {
      // Professions and spheres in the applicant's words; a profile filled before the catalogue — its spheres.
      const professions = (p.targetProfessions || []).filter((id) => PROFESSION_BY_ID.has(id)).map((id) => PROFESSION_BY_ID.get(id)!);
      const spheres = (p.targetSpheres ? p.targetSpheres.filter((id) => SPHERE_BY_ID.has(id)) : spheresOfMajors(p.targetMajors)).filter((id) => !professions.some((x) => x.sphere === id));
      const lang = nameLanguage();
      const names = [...professions.map((x) => pickText(x.name, lang)), ...spheres.map((id) => pickText(SPHERE_BY_ID.get(id)!.name, lang))];
      return names.length ? names.join(', ') : (p.targetMajors || []).map((m) => t(`quick.major.${m}`)).join(', ');
    }
    case 'regions':
      return (p.targetRegions || []).map((r) => t(`region.${r}`)).join(', ');
    case 'targetUniversities':
      return (p.targetUniversityIds || []).map((id) => uniShort(UNIVERSITY_BY_ID.get(id)) || id).join(', ');
    case 'targetYear':
      return p.targetYear;
    case 'careerGoal':
      return p.careerGoal || '';
    case 'careerPlans':
      return p.careerPlans || '';
    case 'budget':
      return budgetLabel(p.budgetTier, t);
    case 'languages':
      return (p.languagesSpoken || []).join(', ');
    case 'preferences': {
      const bits = [
        p.climatePreference && p.climatePreference !== 'any' ? `${t('profile.climate')}: ${t(`profile.climate.${p.climatePreference}`)}` : '',
        p.cityPreference && p.cityPreference !== 'any' ? `${t('profile.city')}: ${t(`profile.city.${p.cityPreference}`)}` : '',
        p.healthNotes || p.allergies || p.dietaryNeeds ? t('fact.value.health') : '',
        p.personalNotes ? t('fact.value.notes') : '',
      ].filter(Boolean);
      return bits.join(' · ');
    }
    default:
      return '';
  }
}