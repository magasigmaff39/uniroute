// Guard of every AI endpoint: the per-minute rate limit, then the misuse check (services/abuse.service.js).
// Content signals look at the chat message only; essays and other texts are judged by frequency alone.
import { aiLimiter } from './rateLimit.js';
import { inspectAiRequest } from '../services/abuse.service.js';

function inspect(req, _res, next) {
  const message = typeof req.body?.message === 'string' ? req.body.message : undefined;
  inspectAiRequest({ message }).then((risk) => {
    req.aiRisk = risk;
    next();
  }, next);
}

export const aiGuard = [aiLimiter, inspect];
