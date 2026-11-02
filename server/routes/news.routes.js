// @ts-check
import { Router } from 'express';
import { EDUCATIONAL_NEWS, getRecommendedNews } from '../../shared/data/news/index.js';
import { getPersonalNews } from '../services/news.service.js';
import { asyncHandler } from '../utils/errors.js';

export const newsRouter = Router();

const listParam = (v) =>
  String(v || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 10);

// GET /api/news — List educational news with filters
newsRouter.get('/', (req, res) => {
  const { category, track, tag, q, limit } = req.query;
  let list = [...EDUCATIONAL_NEWS];

  if (category && category !== 'all') {
    list = list.filter((n) => n.category === category || n.category === 'all');
  }

  if (track && track !== 'all') {
    list = list.filter((n) => n.targetTrack === track || n.category === track || n.category === 'all');
  }

  if (tag) {
    const tLower = String(tag).toLowerCase();
    list = list.filter((n) => n.tags.some((t) => t.toLowerCase().includes(tLower)));
  }

  if (q) {
    const query = String(q).toLowerCase();
    list = list.filter((n) =>
      [n.title, n.summary, n.content, n.institutionName, ...n.tags].some((field) =>
        String(field).toLowerCase().includes(query),
      ),
    );
  }

  // Sort by date descending
  list.sort((a, b) => b.date.localeCompare(a.date));

  if (limit) {
    list = list.slice(0, Math.max(1, Number(limit) || 1));
  }

  res.json({
    news: list,
    total: list.length,
  });
});

// GET /api/news/recommended — Personalized news recommendations based on profile
newsRouter.get('/recommended', (req, res) => {
  const { track, goal, grade, targetIds, category, regions, majors, budget } = req.query;

  const recommended = getRecommendedNews({
    category: category ? String(category) : undefined,
    track: track ? String(track) : undefined,
    goal: goal ? String(goal) : undefined,
    grade: grade ? String(grade) : undefined,
    targetIds: listParam(targetIds),
    regions: listParam(regions),
    majors: listParam(majors),
    budget: budget ? String(budget) : undefined,
  });

  res.json({
    news: recommended,
    total: recommended.length,
    matchedTrack: track || 'all',
  });
});

// GET /api/news/live?goal=&regions=&targets=&lang= — fresh headlines for the applicant (Google News RSS, cached)
newsRouter.get(
  '/live',
  asyncHandler(async (req, res) => {
    const lang = ['ru', 'kk', 'en'].includes(String(req.query.lang)) ? String(req.query.lang) : 'ru';
    const payload = await getPersonalNews({
      goal: req.query.goal ? String(req.query.goal) : 'bachelor',
      regions: listParam(req.query.regions),
      targets: listParam(req.query.targets),
      lang,
    });
    res.json(payload);
  }),
);

// GET /api/news/:id — Retrieve single news item
newsRouter.get('/:id', (req, res) => {
  const item = EDUCATIONAL_NEWS.find((n) => n.id === req.params.id);
  if (!item) {
    return res.status(404).json({ error: 'Новость не найдена', code: 'NEWS_NOT_FOUND' });
  }
  res.json({ news: item });
});
