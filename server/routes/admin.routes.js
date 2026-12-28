// /api/admin — the admin panel's API. Every route requires an admin (checked on the server: ADMIN_EMAILS plus a
// verified address), every change is written to the security log with the admin who made it.
import { Router } from 'express';
import { asyncHandler, badRequest } from '../utils/errors.js';
import { requireAdmin } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { addNote, blockUser, deleteNote, errorLogs, listAlerts, listUsers, overview, resolveAlert, securityLogs, setAiLimits, systemHealth, unblockUser, userDetail } from '../services/admin.service.js';

export const adminRouter = Router();

adminRouter.use(requireAdmin, rateLimit('admin', 120));

const PERIODS = { '1': 1, '7': 7, '30': 30, '90': 90 };
const idOf = (req) => {
  const id = String(req.params.id || '');
  if (!/^[a-zA-Z0-9_-]{4,80}$/.test(id)) throw badRequest('Некорректный идентификатор', 'VALIDATION');
  return id;
};

adminRouter.get(
  '/overview',
  asyncHandler(async (req, res) => res.json(await overview({ days: PERIODS[String(req.query.days)] || 7 }))),
);

adminRouter.get(
  '/health',
  asyncHandler(async (_req, res) => res.json(await systemHealth())),
);

adminRouter.get(
  '/users',
  asyncHandler(async (req, res) => res.json(await listUsers({ q: String(req.query.q || '').slice(0, 120), blockedOnly: req.query.blocked === 'true', limit: Math.min(100, Number(req.query.limit) || 30) }))),
);

adminRouter.get(
  '/users/:id',
  asyncHandler(async (req, res) => res.json(await userDetail(idOf(req)))),
);

adminRouter.post(
  '/users/:id/block',
  asyncHandler(async (req, res) => res.json(await blockUser(req.user, idOf(req), { reason: req.body?.reason, publicReason: req.body?.publicReason, minutes: req.body?.minutes ?? null }))),
);

adminRouter.post(
  '/users/:id/unblock',
  asyncHandler(async (req, res) => res.json(await unblockUser(req.user, idOf(req), { reason: req.body?.reason }))),
);

adminRouter.put(
  '/users/:id/ai-limits',
  asyncHandler(async (req, res) => res.json(await setAiLimits(req.user, idOf(req), req.body?.limits ?? null))),
);

adminRouter.post(
  '/users/:id/notes',
  asyncHandler(async (req, res) => res.status(201).json(await addNote(req.user, idOf(req), req.body?.text))),
);

adminRouter.delete(
  '/notes/:id',
  asyncHandler(async (req, res) => {
    await deleteNote(req.user, idOf(req));
    res.json({ success: true });
  }),
);

adminRouter.get(
  '/alerts',
  asyncHandler(async (req, res) => res.json(await listAlerts({ status: String(req.query.status || 'open') }))),
);

adminRouter.post(
  '/alerts/:id/resolve',
  asyncHandler(async (req, res) => res.json(await resolveAlert(req.user, idOf(req), { resolution: req.body?.resolution }))),
);

adminRouter.get(
  '/security-logs',
  asyncHandler(async (req, res) => res.json(await securityLogs({ type: String(req.query.type || ''), severity: String(req.query.severity || ''), userId: String(req.query.userId || ''), limit: Number(req.query.limit) || 100 }))),
);

adminRouter.get(
  '/errors',
  asyncHandler(async (req, res) => res.json(await errorLogs({ source: String(req.query.source || ''), limit: Number(req.query.limit) || 100 }))),
);
