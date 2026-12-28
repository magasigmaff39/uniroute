// /api/tests — «Тест по предметам»: start a test on the chosen subjects, submit the answers, see past attempts.
// Signed-in students only: every attempt is saved to build the next test and the recommendations.
import { Router } from 'express';
import { asyncHandler, badRequest } from '../utils/errors.js';
import { requireAuth } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { getResult, listResults, startTest, submitTest } from '../services/test.service.js';
import { pickLang } from './universities.routes.js';

export const testsRouter = Router();

testsRouter.use(requireAuth);

const testsLimiter = rateLimit('tests', 30);
const idOf = (value, prefix) => {
  const id = String(value || '');
  if (!new RegExp(`^${prefix}_[0-9a-f-]{36}$`).test(id)) throw badRequest('Некорректный идентификатор', 'VALIDATION');
  return id;
};

/** Body: { subjects: string[] } — 1–3 subject ids of shared/data/subjectCatalog.js. */
testsRouter.post(
  '/start',
  testsLimiter,
  asyncHandler(async (req, res) => res.status(201).json(await startTest(req.user.id, { subjects: req.body?.subjects, lang: pickLang(req) }))),
);

/** Body: { answers: { [questionId]: shownOptionIndex }, durationSec } */
testsRouter.post(
  '/:sessionId/submit',
  testsLimiter,
  asyncHandler(async (req, res) => res.json(await submitTest(req.user.id, idOf(req.params.sessionId, 'ts'), { answers: req.body?.answers, durationSec: req.body?.durationSec }))),
);

testsRouter.get(
  '/results',
  asyncHandler(async (req, res) => res.json(await listResults(req.user.id, Number(req.query.limit) || 20))),
);

testsRouter.get(
  '/results/:id',
  asyncHandler(async (req, res) => res.json(await getResult(req.user.id, idOf(req.params.id, 'tr'), pickLang(req)))),
);
