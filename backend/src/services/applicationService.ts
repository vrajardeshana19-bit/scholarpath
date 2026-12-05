import { query, checkDatabaseHealth } from '../db';
import { APPLICATION_STAGES, UpdateApplicationInput } from '../schemas/workflowSchema';
import { NotFoundError, ValidationError } from '../errors/AppError';
import { loadVerifiedSchemes } from './engineAdapter';
import { upsertUser } from './userService';

export type ApplicationStage = (typeof APPLICATION_STAGES)[number];

export interface StageHistoryEntry {
  stage: ApplicationStage;
  notes: string | null;
  changedAt: string;
}

export interface ApplicationRecord {
  id: string;
  userId: string;
  schemeSlug: string;
  stage: ApplicationStage;
  notes: string | null;
  stageHistory: StageHistoryEntry[];
  stageEnteredAt: string;
  daysInStage: number;
  isStuck: boolean | null;
  createdAt: string;
  updatedAt: string;
}

interface RawApplicationRow {
  id: string;
  userId: string;
  schemeSlug: string;
  stage: ApplicationStage;
  notes: string | null;
  stageHistory: StageHistoryEntry[];
  stageEnteredAt: string;
  createdAt: string;
  updatedAt: string;
}

const inMemoryApplications = new Map<string, RawApplicationRow>();

function makeKey(userId: string, slug: string): string {
  return `${userId}::${slug}`;
}

function getSchemeOrThrow(slug: string) {
  const scheme = loadVerifiedSchemes().find((s) => s.id === slug);
  if (!scheme) {
    throw new NotFoundError(`Scheme '${slug}' not found`);
  }
  return scheme;
}

function enrichApplication(row: RawApplicationRow): ApplicationRecord {
  const enteredMs = new Date(row.stageEnteredAt).getTime();
  const nowMs = Date.now();
  const daysInStage = isNaN(enteredMs) ? 0 : Math.max(0, Math.floor((nowMs - enteredMs) / (1000 * 60 * 60 * 24)));

  // Check if scheme file publishes a stage window; otherwise null
  const scheme = loadVerifiedSchemes().find((s) => s.id === row.schemeSlug) as unknown as Record<string, unknown> | undefined;
  const stageWindowDays = scheme?.['stageWindowDays'] as Record<string, number> | number | undefined;

  let windowDays: number | null = null;
  if (typeof stageWindowDays === 'number') {
    windowDays = stageWindowDays;
  } else if (stageWindowDays && typeof stageWindowDays === 'object') {
    const candidate = stageWindowDays[row.stage];
    if (typeof candidate === 'number') {
      windowDays = candidate;
    }
  }

  const isStuck = windowDays !== null ? daysInStage > windowDays : null;

  return {
    ...row,
    daysInStage,
    isStuck
  };
}

export async function getApplications(userId: string): Promise<ApplicationRecord[]> {
  const isDbHealthy = await checkDatabaseHealth();

  if (!isDbHealthy) {
    return Array.from(inMemoryApplications.values())
      .filter((item) => item.userId === userId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map(enrichApplication);
  }

  const sql = `
    SELECT
      id,
      user_id AS "userId",
      scheme_slug AS "schemeSlug",
      stage,
      notes,
      stage_history AS "stageHistory",
      stage_entered_at::text AS "stageEnteredAt",
      created_at AS "createdAt",
      updated_at AS "updatedAt"
    FROM applications
    WHERE user_id = $1
    ORDER BY updated_at DESC
  `;
  const res = await query<RawApplicationRow>(sql, [userId]);
  return res.rows.map(enrichApplication);
}

export async function upsertApplication(
  userId: string,
  slug: string,
  input: UpdateApplicationInput
): Promise<ApplicationRecord> {
  getSchemeOrThrow(slug);
  const isDbHealthy = await checkDatabaseHealth();
  const now = new Date().toISOString();

  if (!isDbHealthy) {
    const key = makeKey(userId, slug);
    const existing = inMemoryApplications.get(key);

    if (existing) {
      const currentIdx = APPLICATION_STAGES.indexOf(existing.stage);
      const nextIdx = APPLICATION_STAGES.indexOf(input.stage);
      if (nextIdx < currentIdx && (!input.notes || input.notes.trim().length === 0)) {
        throw new ValidationError('A note is required when moving an application backward to an earlier stage');
      }
    }

    const history: StageHistoryEntry[] = [
      ...(existing?.stageHistory ?? []),
      {
        stage: input.stage,
        notes: input.notes ?? null,
        changedAt: now
      }
    ];

    const stageChanged = !existing || existing.stage !== input.stage;

    const record: RawApplicationRow = {
      id: existing?.id ?? `app-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      userId,
      schemeSlug: slug,
      stage: input.stage,
      notes: input.notes ?? existing?.notes ?? null,
      stageHistory: history,
      stageEnteredAt: stageChanged ? now : existing.stageEnteredAt,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now
    };
    inMemoryApplications.set(key, record);
    return enrichApplication(record);
  }

  await upsertUser(userId);

  const existingRes = await query<RawApplicationRow>(
    `SELECT id, user_id AS "userId", scheme_slug AS "schemeSlug", stage, notes, stage_history AS "stageHistory", stage_entered_at::text AS "stageEnteredAt", created_at AS "createdAt", updated_at AS "updatedAt"
     FROM applications WHERE user_id = $1 AND scheme_slug = $2`,
    [userId, slug]
  );

  const existing = existingRes.rows[0];
  if (existing) {
    const currentIdx = APPLICATION_STAGES.indexOf(existing.stage);
    const nextIdx = APPLICATION_STAGES.indexOf(input.stage);
    if (nextIdx < currentIdx && (!input.notes || input.notes.trim().length === 0)) {
      throw new ValidationError('A note is required when moving an application backward to an earlier stage');
    }
  }

  const newEntry: StageHistoryEntry = {
    stage: input.stage,
    notes: input.notes ?? null,
    changedAt: now
  };

  if (!existing) {
    const insertSql = `
      INSERT INTO applications (user_id, scheme_slug, stage, notes, stage_history, stage_entered_at)
      VALUES ($1, $2, $3, $4, $5::jsonb, $6)
      RETURNING
        id,
        user_id AS "userId",
        scheme_slug AS "schemeSlug",
        stage,
        notes,
        stage_history AS "stageHistory",
        stage_entered_at::text AS "stageEnteredAt",
        created_at AS "createdAt",
        updated_at AS "updatedAt"
    `;
    const res = await query<RawApplicationRow>(insertSql, [
      userId,
      slug,
      input.stage,
      input.notes ?? null,
      JSON.stringify([newEntry]),
      now
    ]);
    if (!res.rows[0]) {
      throw new Error('Failed to create application record');
    }
    return enrichApplication(res.rows[0]);
  }

  const stageChanged = existing.stage !== input.stage;
  const updatedHistory = [...(existing.stageHistory ?? []), newEntry];
  const updateSql = `
    UPDATE applications
    SET
      stage = $3,
      notes = COALESCE($4, notes),
      stage_history = $5::jsonb,
      stage_entered_at = CASE WHEN $6::boolean THEN $7::timestamptz ELSE stage_entered_at END,
      updated_at = NOW()
    WHERE user_id = $1 AND scheme_slug = $2
    RETURNING
      id,
      user_id AS "userId",
      scheme_slug AS "schemeSlug",
      stage,
      notes,
      stage_history AS "stageHistory",
      stage_entered_at::text AS "stageEnteredAt",
      created_at AS "createdAt",
      updated_at AS "updatedAt"
  `;
  const res = await query<RawApplicationRow>(updateSql, [
    userId,
    slug,
    input.stage,
    input.notes ?? null,
    JSON.stringify(updatedHistory),
    stageChanged,
    now
  ]);
  if (!res.rows[0]) {
    throw new Error('Failed to update application record');
  }
  return enrichApplication(res.rows[0]);
}

export function clearInMemoryApplications(): void {
  inMemoryApplications.clear();
}
