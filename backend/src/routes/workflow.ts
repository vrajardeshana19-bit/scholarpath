import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth } from '../middleware/auth';
import { quickCheckSchema, preflightBodySchema } from '../schemas/workflowSchema';
import {
  runQuickCheck,
  buildUserPlan,
  compareSchemes,
  runPreflight,
  analyzeConflicts
} from '../services/workflowService';
import { AuthenticationError, ValidationError } from '../errors/AppError';

export const workflowRouter = Router();

function parseSlugsQuery(raw: unknown): string[] {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    throw new ValidationError('Query parameter "slugs" is required as a comma-separated list');
  }
  const slugs = raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  return Array.from(new Set(slugs));
}

workflowRouter.post('/quick-check', (req: Request, res: Response, next: NextFunction) => {
  try {
    const validated = quickCheckSchema.parse(req.body ?? {});
    const result = runQuickCheck(validated);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

workflowRouter.get('/plan', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user) {
      throw new AuthenticationError('Authentication required to access your plan');
    }
    const plan = await buildUserPlan(req.user.uid);
    res.status(200).json(plan);
  } catch (err) {
    next(err);
  }
});

workflowRouter.get('/compare', (req: Request, res: Response, next: NextFunction) => {
  try {
    const slugs = parseSlugsQuery(req.query.slugs);
    const result = compareSchemes(slugs);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

workflowRouter.post('/preflight/:slug', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user) {
      throw new AuthenticationError('Authentication required to run pre-flight check');
    }
    const slug = req.params.slug;
    if (!slug) {
      throw new ValidationError('Scheme slug parameter is required');
    }
    const validated = preflightBodySchema.parse(req.body ?? {});
    const result = await runPreflight(req.user.uid, slug, validated.answers);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

workflowRouter.get('/conflicts', (req: Request, res: Response, next: NextFunction) => {
  try {
    const slugs = parseSlugsQuery(req.query.slugs);
    const result = analyzeConflicts(slugs);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});
