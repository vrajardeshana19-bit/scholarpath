import { query, checkDatabaseHealth } from '../db';
import { SaveSchemeInput, SAVED_STATUSES } from '../schemas/workflowSchema';
import { NotFoundError } from '../errors/AppError';
import { loadVerifiedSchemes } from './engineAdapter';
import { upsertUser } from './userService';

export type SavedStatus = (typeof SAVED_STATUSES)[number];

export interface SavedSchemeRecord {
  id: string;
  userId: string;
  schemeSlug: string;
  note: string | null;
  status: SavedStatus;
  createdAt: string;
  updatedAt: string;
}

const inMemorySaved = new Map<string, SavedSchemeRecord>();

function makeKey(userId: string, slug: string): string {
  return `${userId}::${slug}`;
}

function assertSchemeExists(slug: string): void {
  const schemes = loadVerifiedSchemes();
  if (!schemes.some((s) => s.id === slug)) {
    throw new NotFoundError(`Scheme '${slug}' not found`);
  }
}

export async function getSavedSchemes(userId: string): Promise<SavedSchemeRecord[]> {
  const isDbHealthy = await checkDatabaseHealth();

  if (!isDbHealthy) {
    return Array.from(inMemorySaved.values())
      .filter((item) => item.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  const sql = `
    SELECT
      id,
      user_id AS "userId",
      scheme_slug AS "schemeSlug",
      note,
      status,
      created_at AS "createdAt",
      updated_at AS "updatedAt"
    FROM saved_schemes
    WHERE user_id = $1
    ORDER BY created_at DESC
  `;
  const res = await query<SavedSchemeRecord>(sql, [userId]);
  return res.rows;
}

export async function saveScheme(userId: string, input: SaveSchemeInput): Promise<SavedSchemeRecord> {
  assertSchemeExists(input.slug);
  const isDbHealthy = await checkDatabaseHealth();
  const status: SavedStatus = input.status ?? 'Interested';

  if (!isDbHealthy) {
    const key = makeKey(userId, input.slug);
    const existing = inMemorySaved.get(key);
    const now = new Date().toISOString();
    const record: SavedSchemeRecord = {
      id: existing?.id ?? `saved-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      userId,
      schemeSlug: input.slug,
      note: input.note !== undefined ? input.note : (existing?.note ?? null),
      status,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now
    };
    inMemorySaved.set(key, record);
    return record;
  }

  await upsertUser(userId);

  const sql = `
    INSERT INTO saved_schemes (user_id, scheme_slug, note, status)
    VALUES ($1, $2, $3, $4)
    ON CONFLICT (user_id, scheme_slug) DO UPDATE SET
      note = COALESCE(EXCLUDED.note, saved_schemes.note),
      status = EXCLUDED.status,
      updated_at = NOW()
    RETURNING
      id,
      user_id AS "userId",
      scheme_slug AS "schemeSlug",
      note,
      status,
      created_at AS "createdAt",
      updated_at AS "updatedAt"
  `;
  const res = await query<SavedSchemeRecord>(sql, [userId, input.slug, input.note ?? null, status]);
  if (!res.rows[0]) {
    throw new Error('Failed to save scheme');
  }
  return res.rows[0];
}

export async function removeSavedScheme(userId: string, slug: string): Promise<void> {
  const isDbHealthy = await checkDatabaseHealth();

  if (!isDbHealthy) {
    const key = makeKey(userId, slug);
    if (!inMemorySaved.has(key)) {
      throw new NotFoundError(`Saved scheme '${slug}' not found`);
    }
    inMemorySaved.delete(key);
    return;
  }

  const sql = `
    DELETE FROM saved_schemes
    WHERE user_id = $1 AND scheme_slug = $2
    RETURNING id
  `;
  const res = await query<{ id: string }>(sql, [userId, slug]);
  if (res.rows.length === 0) {
    throw new NotFoundError(`Saved scheme '${slug}' not found`);
  }
}

export function clearInMemorySaved(): void {
  inMemorySaved.clear();
}
