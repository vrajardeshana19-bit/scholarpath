import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth } from '../middleware/auth';
import { saveSchemeSchema } from '../schemas/workflowSchema';
import { getSavedSchemes, saveScheme, removeSavedScheme } from '../services/savedService';
import { AuthenticationError, ValidationError } from '../errors/AppError';

export const savedRouter = Router();

savedRouter.get('/saved', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user) {
      throw new AuthenticationError('Authentication required to access saved schemes');
    }
    const saved = await getSavedSchemes(req.user.uid);
    res.status(200).json({ saved });
  } catch (err) {
    next(err);
  }
});

savedRouter.post('/saved', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user) {
      throw new AuthenticationError('Authentication required to save a scheme');
    }
    const validated = saveSchemeSchema.parse(req.body ?? {});
    const saved = await saveScheme(req.user.uid, validated);
    res.status(201).json({ saved });
  } catch (err) {
    next(err);
  }
});

savedRouter.delete('/saved/:slug', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user) {
      throw new AuthenticationError('Authentication required to remove a saved scheme');
    }
    const slug = req.params.slug;
    if (!slug) {
      throw new ValidationError('Scheme slug parameter is required');
    }
    await removeSavedScheme(req.user.uid, slug);
    res.status(200).json({ success: true, message: 'Saved scheme removed' });
  } catch (err) {
    next(err);
  }
});
