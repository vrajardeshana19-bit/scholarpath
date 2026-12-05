import { query, checkDatabaseHealth } from '../db';
import { SchemeQueryInput } from '../schemas/schemeSchema';
import { NotFoundError } from '../errors/AppError';
import fs from 'fs';
import path from 'path';
import { Scheme, validateScheme } from '@scholarpath/engine';

export interface SchemeRecord {
  id: string;
  slug: string;
  title: string;
  shortDescription?: string | null;
  fullDescription?: string | null;
  type: string;
  scope: 'state' | 'central';
  state?: string | null;
  authority: string;
  category?: string | null;
  financialBenefit?: string | null;
  deadline?: string | null;
  isActive: boolean;
  officialUrl?: string | null;
  applicationUrl?: string | null;
  details?: Record<string, unknown>;
  rules?: unknown[];
  requiredDocuments?: unknown[];
  sources?: unknown[];
  trustData?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedSchemes {
  data: SchemeRecord[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

// The canonical catalog is also used as the offline/test fallback so it cannot
// drift from the records that the seeder writes to PostgreSQL.
function loadCanonicalSchemes(): SchemeRecord[] {
  const schemesDir = path.resolve(__dirname, '../../../data/schemes');
  if (!fs.existsSync(schemesDir)) return [];

  return fs.readdirSync(schemesDir)
    .filter((file) => file.endsWith('.json'))
    .sort((a, b) => a.localeCompare(b))
    .flatMap((file) => {
      const parsed: unknown = JSON.parse(fs.readFileSync(path.join(schemesDir, file), 'utf-8'));
      const validation = validateScheme(parsed);
      if (!validation.success || !validation.data) {
        throw new Error(`Invalid canonical scheme dataset ${file}: ${validation.errors?.join('; ')}`);
      }
      const scheme: Scheme = validation.data;
      const isState = Boolean(scheme.state) || scheme.authorityType === 'STATE_GOVT';
      const rawScheme = scheme as Scheme & { applicationUrl?: string };
      const casteRule = scheme.rules.find((rule) => rule.key.endsWith('casteCategory'));
      const category = typeof casteRule?.expectedValue === 'string'
        ? casteRule.expectedValue
        : scheme.rules.some((rule) => rule.key.endsWith('isSingleGirlChild'))
          ? 'SINGLE_GIRL_CHILD'
          : scheme.rules.some((rule) => rule.key.endsWith('gender') && rule.expectedValue === 'FEMALE')
            ? 'FEMALE'
            : scheme.id.includes('central-sector') ? 'MERIT_CUM_MEANS' : null;
      const financialBenefit = scheme.benefitDetails.description || (scheme.benefitDetails.financialAmountPerYear
        ? `₹${scheme.benefitDetails.financialAmountPerYear.toLocaleString('en-IN')}` : null);
      const now = new Date(0).toISOString();

      return [{
        id: scheme.id,
        slug: scheme.id,
        title: scheme.title,
        shortDescription: scheme.shortDescription,
        fullDescription: scheme.shortDescription,
        type: scheme.schemeType.toLowerCase(),
        scope: isState ? 'state' : 'central',
        state: scheme.state ?? null,
        authority: scheme.offeringAuthority,
        category,
        financialBenefit,
        deadline: scheme.applicationWindow.endDate,
        isActive: true,
        officialUrl: scheme.officialUrl,
        applicationUrl: rawScheme.applicationUrl ?? scheme.officialUrl,
        details: {
          authorityType: scheme.authorityType,
          benefitDetails: scheme.benefitDetails,
          applicationWindow: scheme.applicationWindow,
          requiredCertificates: scheme.requiredCertificates,
          estimatedIssuanceDays: scheme.estimatedIssuanceDays ?? {},
          isDemo: scheme.isDemo,
          version: scheme.version
        },
        rules: scheme.rules,
        requiredDocuments: scheme.requiredCertificates.map((type) => ({ type: type.toLowerCase(), name: type.replace(/_/g, ' ') })),
        sources: scheme.sourceCitation ? [scheme.sourceCitation] : [],
        trustData: {
          tier: scheme.sourceCitation.tier,
          portalName: scheme.sourceCitation.portalName,
          url: scheme.sourceCitation.url,
          clauseRef: scheme.sourceCitation.clauseRef,
          verifiedDate: scheme.sourceCitation.verifiedDate,
          lastVerified: scheme.sourceCitation.verifiedDate
        },
        createdAt: now,
        updatedAt: now
      }];
    });
}

const seedSchemes = loadCanonicalSchemes();

export async function getSchemes(input: SchemeQueryInput): Promise<PaginatedSchemes> {
  const isDbHealthy = await checkDatabaseHealth();

  if (!isDbHealthy) {
    // Perform in-memory filtering & pagination
    let filtered = [...seedSchemes];

    const searchTerm = (input.q || input.search)?.toLowerCase();
    if (searchTerm) {
      filtered = filtered.filter(
        (s) =>
          s.title.toLowerCase().includes(searchTerm) ||
          s.shortDescription?.toLowerCase().includes(searchTerm) ||
          s.authority.toLowerCase().includes(searchTerm) ||
          s.category?.toLowerCase().includes(searchTerm)
      );
    }

    if (input.type) {
      filtered = filtered.filter((s) => s.type.toLowerCase() === input.type?.toLowerCase());
    }

    if (input.scope) {
      filtered = filtered.filter((s) => s.scope === input.scope);
    }

    if (input.state) {
      filtered = filtered.filter((s) => s.state?.toLowerCase() === input.state?.toLowerCase());
    }

    if (input.authority) {
      filtered = filtered.filter((s) => s.authority.toLowerCase().includes(input.authority!.toLowerCase()));
    }

    if (input.category) {
      filtered = filtered.filter((s) => s.category?.toLowerCase() === input.category?.toLowerCase());
    }

    if (input.deadline === 'active_only') {
      const today = new Date().toISOString().slice(0, 10);
      filtered = filtered.filter((scheme) => !scheme.deadline || scheme.deadline >= today);
    }

    const sortBy = input.sortBy === 'deadline' ? 'deadline' : 'title';
    const direction = input.sortOrder === 'desc' ? -1 : 1;
    filtered.sort((left, right) => {
      const leftValue = sortBy === 'deadline' ? left.deadline : left.title;
      const rightValue = sortBy === 'deadline' ? right.deadline : right.title;
      if (!leftValue) return rightValue ? 1 : 0;
      if (!rightValue) return -1;
      return leftValue.localeCompare(rightValue) * direction;
    });

    const total = filtered.length;
    const page = input.page;
    const limit = input.limit;
    const totalPages = Math.ceil(total / limit) || 1;
    const startIndex = (page - 1) * limit;
    const paginatedData = filtered.slice(startIndex, startIndex + limit);

    return {
      data: paginatedData,
      pagination: {
        page,
        limit,
        total,
        totalPages
      }
    };
  }

  // Database Query Execution
  const conditions: string[] = ['is_active = true'];
  const params: unknown[] = [];
  let paramIndex = 1;

  const searchTerm = input.q || input.search;
  if (searchTerm && searchTerm.trim().length > 0) {
    conditions.push(`(
      tsv @@ websearch_to_tsquery('english', $${paramIndex})
      OR LOWER(title) LIKE LOWER($${paramIndex + 1})
      OR LOWER(authority) LIKE LOWER($${paramIndex + 1})
    )`);
    params.push(searchTerm.trim(), `%${searchTerm.trim()}%`);
    paramIndex += 2;
  }

  if (input.type) {
    conditions.push(`type = $${paramIndex}`);
    params.push(input.type);
    paramIndex++;
  }

  if (input.scope) {
    conditions.push(`scope = $${paramIndex}`);
    params.push(input.scope);
    paramIndex++;
  }

  if (input.state) {
    conditions.push(`LOWER(state) = LOWER($${paramIndex})`);
    params.push(input.state);
    paramIndex++;
  }

  if (input.authority) {
    conditions.push(`LOWER(authority) LIKE LOWER($${paramIndex})`);
    params.push(`%${input.authority}%`);
    paramIndex++;
  }

  if (input.category) {
    conditions.push(`LOWER(category) = LOWER($${paramIndex})`);
    params.push(input.category);
    paramIndex++;
  }

  if (input.deadline === 'active_only') {
    conditions.push(`(deadline IS NULL OR deadline >= CURRENT_DATE)`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  // Count query
  const countSql = `SELECT COUNT(*)::int AS total FROM schemes ${whereClause}`;
  const countRes = await query<{ total: number }>(countSql, params);
  const total = countRes.rows[0]?.total ?? 0;

  // Sorting
  const sortColumn =
    input.sortBy === 'deadline' ? 'deadline' : input.sortBy === 'created_at' ? 'created_at' : 'title';
  const sortOrder = input.sortOrder === 'desc' ? 'DESC' : 'ASC';

  // Pagination params
  const offset = (input.page - 1) * input.limit;
  const dataSql = `
    SELECT
      id,
      slug,
      title,
      short_description AS "shortDescription",
      full_description AS "fullDescription",
      type,
      scope,
      state,
      authority,
      category,
      financial_benefit AS "financialBenefit",
      deadline::text AS "deadline",
      is_active AS "isActive",
      official_url AS "officialUrl",
      application_url AS "applicationUrl",
      details,
      rules,
      required_documents AS "requiredDocuments",
      sources,
      trust_data AS "trustData",
      created_at AS "createdAt",
      updated_at AS "updatedAt"
    FROM schemes
    ${whereClause}
    ORDER BY ${sortColumn} ${sortOrder} NULLS LAST
    LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
  `;

  params.push(input.limit, offset);
  const dataRes = await query<SchemeRecord>(dataSql, params);

  const totalPages = Math.ceil(total / input.limit) || 1;

  return {
    data: dataRes.rows,
    pagination: {
      page: input.page,
      limit: input.limit,
      total,
      totalPages
    }
  };
}

export async function getSchemeBySlug(slug: string): Promise<SchemeRecord> {
  const isDbHealthy = await checkDatabaseHealth();

  if (!isDbHealthy) {
    const found = seedSchemes.find((s) => s.slug === slug && s.isActive);
    if (!found) {
      throw new NotFoundError(`Scheme with slug '${slug}' not found`);
    }
    return found;
  }

  const sql = `
    SELECT
      id,
      slug,
      title,
      short_description AS "shortDescription",
      full_description AS "fullDescription",
      type,
      scope,
      state,
      authority,
      category,
      financial_benefit AS "financialBenefit",
      deadline::text AS "deadline",
      is_active AS "isActive",
      official_url AS "officialUrl",
      application_url AS "applicationUrl",
      details,
      rules,
      required_documents AS "requiredDocuments",
      sources,
      trust_data AS "trustData",
      created_at AS "createdAt",
      updated_at AS "updatedAt"
    FROM schemes
    WHERE slug = $1 AND is_active = true
  `;

  const res = await query<SchemeRecord>(sql, [slug]);

  if (!res.rows[0] || res.rows.length === 0) {
    throw new NotFoundError(`Scheme with slug '${slug}' not found`);
  }

  return res.rows[0];
}
