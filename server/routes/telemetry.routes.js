// /api/telemetry — errors that happen in browsers (window.onerror, unhandled promise rejections), so the admin
// panel shows frontend failures next to backend ones. Small payloads, a tight rate limit, no personal data beyond
// the user id of a signed-in person.
import { Router } from 'express';
import { asyncHandler, badRequest } from '../utils/errors.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { recordError } from '../services/metrics.service.js';

export const telemetryRouter = Router();

const telemetryLimiter = rateLimit('telemetry', 20);

telemetryRouter.post(
  '/error',
  telemetryLimiter,
  asyncHandler(async (req, res) => {
    const b = req.body || {};
    const message = typeof b.message === 'string' ? b.message.trim() : '';
    if (!message) throw badRequest('Ожидается message', 'VALIDATION');
    await recordError({
      source: 'frontend',
      message,
      stack: typeof b.stack === 'string' ? b.stack : null,
      url: typeof b.url === 'string' ? b.url.replace(/[?#].*$/, '') : null,
      route: typeof b.section === 'string' ? b.section : null,
      userId: req.user?.id || null,
      userAgent: req.headers['user-agent'],
    });
    res.status(204).end();
  }),
);
