import { z } from 'zod';

export const quickCheckSchema = z.object({
  state: z.string().trim().min(1, 'State is required').max(100),
  educationLevel: z.string().trim().min(1, 'Education level is required').max(50),
  course: z.string().trim().min(1, 'Course is required').max(255),
  category: z.string().trim().min(1, 'Category is required').max(50),
  annualIncome: z.coerce.number().min(0, 'Annual income cannot be negative'),
  gender: z.string().trim().max(50).optional()
});

export type QuickCheckInput = z.infer<typeof quickCheckSchema>;

export const SAVED_STATUSES = [
  'Interested',
  'Preparing',
  'Applied',
  'Submitted',
  'Awaiting result',
  'Completed'
] as const;

export const saveSchemeSchema = z.object({
  slug: z.string().trim().min(1, 'Scheme slug is required').max(255),
  note: z.string().max(2000).nullable().optional(),
  status: z.enum(SAVED_STATUSES).optional().default('Interested')
});

export type SaveSchemeInput = z.infer<typeof saveSchemeSchema>;

export const APPLICATION_STAGES = [
  'Submitted',
  'Institute verification',
  'District/State verification',
  'Sanction',
  'Payment'
] as const;

export const updateApplicationSchema = z.object({
  stage: z.enum(APPLICATION_STAGES),
  notes: z.string().max(2000).nullable().optional()
});

export type UpdateApplicationInput = z.infer<typeof updateApplicationSchema>;

export const preflightAnswerSchema = z.enum(['yes', 'no', 'unsure']);

export const preflightBodySchema = z.object({
  answers: z.record(z.string(), preflightAnswerSchema)
});

export type PreflightBodyInput = z.infer<typeof preflightBodySchema>;
