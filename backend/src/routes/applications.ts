import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth } from '../middleware/auth';
import { updateApplicationSchema } from '../schemas/workflowSchema';
import { getApplications, upsertApplication } from '../services/applicationService';
import { AuthenticationError, ValidationError } from '../errors/AppError';

export const applicationsRouter = Router();

applicationsRouter.get('/applications', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user) {
      throw new AuthenticationError('Authentication required to access applications');
    }
    const applications = await getApplications(req.user.uid);
    res.status(200).json({ applications });
  } catch (err) {
    next(err);
  }
});

applicationsRouter.put('/applications/:slug', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user) {
      throw new AuthenticationError('Authentication required to update an application');
    }
    const slug = req.params.slug;
    if (!slug) {
      throw new ValidationError('Scheme slug parameter is required');
    }
    const validated = updateApplicationSchema.parse(req.body ?? {});
    const application = await upsertApplication(req.user.uid, slug, validated);
    res.status(200).json({ application });
  } catch (err) {
    next(err);
  }
});
