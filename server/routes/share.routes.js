// /api/share — read-only guest links for parents, teachers (recommenders) and mentors.
//   Owner (auth): GET / · POST / { scope, label?, days? } · DELETE /:id · GET /comments · DELETE /comments/:id
//   Guest (token): GET /view/:token · POST /view/:token/comments { author, text }
import { Router } from 'express';
import { asyncHandler } from '../utils/errors.js';
import { requireAuth } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { listShares, createShare, revokeShare, viewShare, addComment, ownerComments, deleteComment } from '../services/share.service.js';

export const shareRouter = Router();
const guestLimiter = rateLimit('share', 60);
const commentLimiter = rateLimit('share-comment', 10);

shareRouter.get(
  '/view/:token',
  guestLimiter,
  asyncHandler(async (req, res) => res.json(await viewShare(req.params.token))),
);

shareRouter.post(
  '/view/:token/comments',
  commentLimiter,
  asyncHandler(async (req, res) => res.status(201).json(await addComment(req.params.token, { author: req.body?.author, text: req.body?.text }))),
);

shareRouter.use(requireAuth);

shareRouter.get(
  '/',
  asyncHandler(async (req, res) => res.json({ items: await listShares(req.user.id) })),
);

shareRouter.post(
  '/',
  asyncHandler(async (req, res) => res.status(201).json(await createShare(req.user.id, { scope: req.body?.scope, label: req.body?.label, days: req.body?.days }))),
);

shareRouter.get(
  '/comments',
  asyncHandler(async (req, res) => res.json({ items: await ownerComments(req.user.id) })),
);

shareRouter.delete(
  '/comments/:id',
  asyncHandler(async (req, res) => {
    await deleteComment(req.user.id, req.params.id);
    res.json({ success: true });
  }),
);

shareRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    await revokeShare(req.user.id, req.params.id);
    res.json({ success: true });
  }),
);
