// Guest access for the people around the applicant: a parent follows the progress and the budget, a teacher
// gets a brag sheet and instructions for the recommendation, a mentor reads the essay and leaves comments.
// A share is a read-only capability link: a random 192-bit token of which only the SHA-256 hash is stored,
// with an expiry and a revoke. The snapshot contains only what the scope needs — never health notes,
// personal notes, contacts or uploaded files.
import crypto from 'node:crypto';
import { getStore, nowIso } from '../db/store.js';
import { badRequest, notFound } from '../utils/errors.js';
import { UNIVERSITY_BY_ID } from '../../shared/data/universities/index.js';
import { parseRuDeadlineIso, daysLeft } from '../../shared/logic/dates.js';
import { listItems } from './portfolio.service.js';
import { listTasks, computeStats } from './task.service.js';
import { buildChecklist, checklistProgress } from './document.service.js';

export const SHARE_SCOPES = ['parent', 'recommender', 'mentor'];
const MAX_SHARES = 20;
const hash = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

const toPublicShare = (s) => ({ id: s.id, scope: s.scope, label: s.label || '', createdAt: s.createdAt, expiresAt: s.expiresAt, views: s.views || 0, lastViewedAt: s.lastViewedAt || null });

export async function listShares(userId) {
  const store = await getStore();
  const rows = await store.find('shares', { where: [['userId', '==', userId]], orderBy: [['createdAt', 'desc']] });
  return rows.map(toPublicShare);
}

export async function createShare(userId, { scope, label, days }) {
  if (!SHARE_SCOPES.includes(scope)) throw badRequest('Неизвестный тип доступа', 'VALIDATION');
  const store = await getStore();
  const existing = await store.find('shares', { where: [['userId', '==', userId]] });
  if (existing.length >= MAX_SHARES) throw badRequest('Слишком много ссылок — удалите старые', 'TOO_MANY_SHARES');
  const token = crypto.randomBytes(24).toString('base64url');
  const id = `sh_${crypto.randomUUID()}`;
  const ttlDays = Math.min(180, Math.max(1, Number(days) || 30));
  const share = await store.set('shares', id, {
    userId,
    scope,
    label: String(label || '').trim().slice(0, 80),
    tokenHash: hash(token),
    createdAt: nowIso(),
    expiresAt: new Date(Date.now() + ttlDays * 86_400_000).toISOString(),
    views: 0,
  });
  return { share: toPublicShare(share), token };
}

export async function revokeShare(userId, id) {
  const store = await getStore();
  const share = await store.get('shares', id);
  if (!share || share.userId !== userId) throw notFound('Ссылка не найдена', 'SHARE_NOT_FOUND');
  await store.remove('shares', id);
  await store.removeWhere('share_comments', { where: [['shareId', '==', id]] });
}

async function resolveShare(token) {
  if (!token || String(token).length < 20) throw notFound('Ссылка недействительна', 'SHARE_NOT_FOUND');
  const store = await getStore();
  const [share] = await store.find('shares', { where: [['tokenHash', '==', hash(token)]], limit: 1 });
  if (!share) throw notFound('Ссылка недействительна или удалена', 'SHARE_NOT_FOUND');
  if (Date.parse(share.expiresAt) < Date.now()) throw notFound('Срок действия ссылки истёк', 'SHARE_EXPIRED');
  return share;
}

/** What the guest sees, built from the owner's server-side data. */
export async function viewShare(token) {
  const share = await resolveShare(token);
  const store = await getStore();
  const [user, profileRow, plannerRow, tasks] = await Promise.all([
    store.get('users', share.userId),
    store.get('profiles', share.userId),
    store.get('planners', share.userId),
    listTasks(share.userId),
  ]);
  await store.update('shares', share.id, { views: (share.views || 0) + 1, lastViewedAt: nowIso() });

  const p = profileRow?.profile || {};
  const planner = plannerRow?.planner || {};
  const universities = (p.targetUniversityIds || [])
    .map((id) => UNIVERSITY_BY_ID.get(id))
    .filter(Boolean)
    .map((u) => {
      const iso = parseRuDeadlineIso(u.regularDeadline);
      return {
        id: u.id,
        name: u.name,
        shortName: u.shortName,
        country: u.country,
        flag: u.flag,
        deadline: iso,
        deadlineText: u.regularDeadline,
        daysLeft: daysLeft(iso),
        tuition: u.tuitionUSDPerYear,
        living: u.livingCostUSDPerYear,
        grant: u.hasFullGrantOrScholarship ? u.scholarshipName : null,
        safety: u.campus?.neighborhoodSafety ?? null,
        safetyNote: u.campus?.neighborhoodNotes || null,
        url: u.officialPortalUrl,
      };
    });
  const checklist = await buildChecklist(share.userId, p.targetRegions || [], p.studyGoal || 'bachelor');
  const stats = computeStats(tasks);
  const base = {
    scope: share.scope,
    label: share.label || '',
    expiresAt: share.expiresAt,
    student: {
      firstName: p.firstName || user?.firstName || (p.name || '').split(' ')[0] || '',
      grade: p.grade || null,
      goal: p.studyGoal || null,
      targetYear: p.targetYear || null,
      majors: p.targetMajors || [],
      regions: p.targetRegions || [],
      budgetTier: p.budgetTier || null,
    },
    universities,
    documents: {
      progress: checklistProgress(checklist),
      items: checklist.map((c) => ({ kind: c.kind, title: c.title, required: c.required, uploaded: Boolean(c.uploaded) })),
    },
    tasks: { total: stats.total, done: stats.done, overdue: stats.overdue, upcoming: tasks.filter((t) => t.status !== 'done' && t.dueDate).sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1)).slice(0, 5).map((t) => ({ title: t.title, dueDate: t.dueDate })) },
  };

  if (share.scope === 'recommender' || share.scope === 'mentor') {
    const portfolio = (await listItems(share.userId)).filter((it) => !it.excluded);
    base.achievements = portfolio.slice(0, 20).map((it) => ({ title: it.title, type: it.type, level: it.level, result: it.result, role: it.role, organization: it.organization, startDate: it.startDate, endDate: it.endDate }));
    base.student.school = p.schoolName || null;
    base.student.olympiadDetails = p.olympiadDetails || null;
    base.student.careerGoal = p.careerGoal || null;
    base.bragSheet = planner.drafts?.brag_sheet || null;
  }
  if (share.scope === 'mentor') {
    base.texts = {
      sop: planner.drafts?.sop || null,
      researchProposal: planner.drafts?.research_proposal || null,
      essay: planner.essay ? essayText(planner.essay) : null,
    };
  }
  if (share.scope !== 'parent') base.comments = await listComments(share.userId, share.id);
  return base;
}

function essayText(e) {
  const parts = [e.hook, ...(e.projects || []).map((pr) => [pr.title, pr.problem, pr.role, pr.methods, pr.result].filter(Boolean).join('. ')), e.university?.whyUniversity, e.university?.whyProgram, e.future?.academic, e.future?.professional];
  return parts.filter((x) => typeof x === 'string' && x.trim()).join('\n\n') || null;
}

async function listComments(userId, shareId) {
  const store = await getStore();
  const where = [['userId', '==', userId]];
  if (shareId) where.push(['shareId', '==', shareId]);
  const rows = await store.find('share_comments', { where, orderBy: [['createdAt', 'desc']], limit: 50 });
  return rows.map((c) => ({ id: c.id, shareId: c.shareId, scope: c.scope, author: c.author, text: c.text, createdAt: c.createdAt }));
}

export async function addComment(token, { author, text }) {
  const share = await resolveShare(token);
  if (share.scope === 'parent') throw badRequest('Для этой ссылки комментарии недоступны', 'VALIDATION');
  const body = String(text || '').trim();
  if (body.length < 2) throw badRequest('Комментарий пустой', 'VALIDATION');
  const store = await getStore();
  const count = (await store.find('share_comments', { where: [['shareId', '==', share.id]] })).length;
  if (count >= 200) throw badRequest('Достигнут лимит комментариев для этой ссылки', 'TOO_MANY_COMMENTS');
  const id = `shc_${crypto.randomUUID()}`;
  await store.set('share_comments', id, {
    userId: share.userId,
    shareId: share.id,
    scope: share.scope,
    author: String(author || '').trim().slice(0, 80) || 'Гость',
    text: body.slice(0, 3000),
    createdAt: nowIso(),
  });
  return { id };
}

export async function ownerComments(userId) {
  return listComments(userId, null);
}

export async function deleteComment(userId, id) {
  const store = await getStore();
  const c = await store.get('share_comments', id);
  if (!c || c.userId !== userId) throw notFound('Комментарий не найден', 'NOT_FOUND');
  await store.remove('share_comments', id);
}
