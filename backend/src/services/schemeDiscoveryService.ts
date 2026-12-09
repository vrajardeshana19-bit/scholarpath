import { z } from 'zod';
import { env } from '../config/env';
import { DiscoverSchemesInput } from '../schemas/schemeSchema';

export interface DiscoveredSchemeCandidate {
  slug: string;
  title: string;
  authority: string;
  portalName: string;
  officialUrl: string;
  scope: 'central' | 'state';
  state: string | null;
  type: 'scholarship' | 'fee_waiver' | 'hostel_stipend' | 'fellowship';
  category: string | null;
  financialBenefit: string;
  maxBenefitAmount: number;
  deadline: string;
  eligibilitySummary: string;
  requiredDocuments: string[];
  verifiedOfficialPortal: true;
  sourceType: 'gemini_discovery' | 'curated_official_feed';
}

export interface DiscoverSchemesResult {
  candidates: DiscoveredSchemeCandidate[];
  source: 'gemini_discovery' | 'curated_official_feed';
  scannedAt: string;
}

const OFFICIAL_PORTAL_SUFFIXES = [
  '.gov.in',
  '.nic.in',
  '.aicte-india.org',
  'aicte-india.org',
  '.ugc.ac.in',
  'ugc.ac.in',
  '.ugc.gov.in',
  'ugc.gov.in'
];

/**
 * Verifies that a discovered scheme URL points to an HTTPS official Indian government or statutory portal.
 */
export function isOfficialPortalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return OFFICIAL_PORTAL_SUFFIXES.some((suffix) =>
      suffix.startsWith('.') ? host.endsWith(suffix) : host === suffix
    );
  } catch {
    return false;
  }
}

const CURATED_OFFICIAL_ANNOUNCEMENTS: DiscoveredSchemeCandidate[] = [
  {
    slug: 'aicte-swanath-2026',
    title: 'AICTE Swanath Scholarship Scheme (Degree & Diploma)',
    authority: 'All India Council for Technical Education (AICTE)',
    portalName: 'AICTE & National Scholarship Portal',
    officialUrl: 'https://www.aicte-india.org/schemes/students-development-schemes',
    scope: 'central',
    state: null,
    type: 'scholarship',
    category: 'GENERAL',
    financialBenefit: 'Rs 50,000 per annum for every year of study (up to 4 years)',
    maxBenefitAmount: 50000,
    deadline: '2026-11-30',
    eligibilitySummary:
      'Orphans, students whose parents died due to COVID-19, or wards of Armed Forces/Central Paramilitary personnel martyred in action; family income <= Rs 8,00,000/yr.',
    requiredDocuments: ['INCOME_CERTIFICATE', 'BONAFIDE_CERTIFICATE', 'MARKS_CARD_12TH', 'BANK_PASSBOOK_SEEDED'],
    verifiedOfficialPortal: true,
    sourceType: 'curated_official_feed'
  },
  {
    slug: 'nsp-top-class-sc-2026',
    title: 'Central Sector Scholarship of Top Class Education for SC Students',
    authority: 'Ministry of Social Justice and Empowerment, Govt. of India',
    portalName: 'National Scholarship Portal (NSP)',
    officialUrl: 'https://scholarships.gov.in',
    scope: 'central',
    state: null,
    type: 'scholarship',
    category: 'SC',
    financialBenefit: 'Full tuition fee reimbursement + Rs 86,000/year living & academic allowance',
    maxBenefitAmount: 86000,
    deadline: '2026-11-15',
    eligibilitySummary:
      'Scheduled Caste students admitted to notified premier institutions (IITs, NITs, IIMs, medical/law colleges) with annual family income <= Rs 8,00,000.',
    requiredDocuments: ['CASTE_CERTIFICATE', 'INCOME_CERTIFICATE', 'BONAFIDE_CERTIFICATE', 'BANK_PASSBOOK_SEEDED'],
    verifiedOfficialPortal: true,
    sourceType: 'curated_official_feed'
  },
  {
    slug: 'karnataka-ssp-merit-cum-means-2026',
    title: 'Karnataka SSP Minority Merit-cum-Means Professional Scholarship',
    authority: 'Minorities Welfare Department, Govt. of Karnataka',
    portalName: 'State Scholarship Portal (SSP) Karnataka',
    officialUrl: 'https://ssp.postmatric.karnataka.gov.in',
    scope: 'state',
    state: 'Karnataka',
    type: 'fee_waiver',
    category: 'MINORITY',
    financialBenefit: 'Up to Rs 25,000 per annum towards course fee and maintenance',
    maxBenefitAmount: 25000,
    deadline: '2026-12-15',
    eligibilitySummary:
      'Karnataka domicile students from notified minority communities pursuing technical/professional UG or PG degrees with >= 50% marks and family income <= Rs 2,50,000.',
    requiredDocuments: ['INCOME_CERTIFICATE', 'DOMICILE_CERTIFICATE', 'MARKS_CARD_12TH', 'BONAFIDE_CERTIFICATE'],
    verifiedOfficialPortal: true,
    sourceType: 'curated_official_feed'
  },
  {
    slug: 'ugc-savitribai-single-girl-fellowship-2026',
    title: 'UGC Savitribai Jyotirao Phule Fellowship for Single Girl Child',
    authority: 'University Grants Commission (UGC)',
    portalName: 'UGC Official Scholarship Portal',
    officialUrl: 'https://www.ugc.gov.in',
    scope: 'central',
    state: null,
    type: 'fellowship',
    category: 'FEMALE',
    financialBenefit: 'Rs 37,000 per month (JRF) / Rs 42,000 per month (SRF) + contingency grant',
    maxBenefitAmount: 444000,
    deadline: '2026-11-20',
    eligibilitySummary:
      'Single girl child pursuing full-time Ph.D. in Sciences, Humanities, or Social Sciences at recognized Indian universities.',
    requiredDocuments: ['BONAFIDE_CERTIFICATE', 'MARKS_CARD_PREVIOUS_SEM', 'BANK_PASSBOOK_SEEDED'],
    verifiedOfficialPortal: true,
    sourceType: 'curated_official_feed'
  },
  {
    slug: 'nsp-pmss-defence-2026',
    title: "Prime Minister's Scholarship Scheme (PMSS) for Wards of Ex-Servicemen",
    authority: 'Kendriya Sainik Board, Ministry of Defence',
    portalName: 'National Scholarship Portal (NSP)',
    officialUrl: 'https://scholarships.gov.in',
    scope: 'central',
    state: null,
    type: 'scholarship',
    category: 'GENERAL',
    financialBenefit: 'Rs 36,000/year (Girls) and Rs 30,000/year (Boys) for professional degrees',
    maxBenefitAmount: 36000,
    deadline: '2026-11-30',
    eligibilitySummary:
      'Dependent wards and widows of Ex-Servicemen / Coast Guard personnel pursuing first professional degree with >= 60% in qualifying 10+2/diploma exam.',
    requiredDocuments: ['MARKS_CARD_12TH', 'BONAFIDE_CERTIFICATE', 'BANK_PASSBOOK_SEEDED'],
    verifiedOfficialPortal: true,
    sourceType: 'curated_official_feed'
  }
];

const geminiCandidateSchema = z.object({
  slug: z.string().trim().min(3).max(120),
  title: z.string().trim().min(5).max(200),
  authority: z.string().trim().min(3).max(200),
  portalName: z.string().trim().min(3).max(150),
  officialUrl: z.string().url(),
  scope: z.enum(['central', 'state']),
  state: z.string().trim().nullable().optional(),
  type: z.enum(['scholarship', 'fee_waiver', 'hostel_stipend', 'fellowship']).optional().default('scholarship'),
  category: z.string().trim().nullable().optional(),
  financialBenefit: z.string().trim().min(3).max(250),
  maxBenefitAmount: z.coerce.number().min(0).optional().default(15000),
  deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  eligibilitySummary: z.string().trim().min(10).max(500),
  requiredDocuments: z.array(z.string()).optional().default(['INCOME_CERTIFICATE', 'BONAFIDE_CERTIFICATE'])
});

function filterCandidates(
  candidates: DiscoveredSchemeCandidate[],
  input: DiscoverSchemesInput
): DiscoveredSchemeCandidate[] {
  const q = input.query?.toLowerCase().trim();
  const stateFilter = input.state?.toLowerCase().trim();

  return candidates.filter((item) => {
    if (input.scope !== 'all' && item.scope !== input.scope) {
      return false;
    }
    if (stateFilter && item.state && item.state.toLowerCase() !== stateFilter) {
      return false;
    }
    if (q) {
      const hay = `${item.title} ${item.authority} ${item.eligibilitySummary} ${item.category ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return isOfficialPortalUrl(item.officialUrl);
  });
}

async function queryGeminiForSchemes(
  input: DiscoverSchemesInput,
  apiKey: string,
  model: string
): Promise<DiscoveredSchemeCandidate[]> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const prompt = [
      'Return ONLY a valid JSON array of up to 3 real, official Indian government scholarship announcements for AY 2026-27 from NSP (scholarships.gov.in), Karnataka SSP (ssp.postmatric.karnataka.gov.in), AICTE (aicte-india.org), or UGC (ugc.gov.in).',
      `Filter preferences: scope=${input.scope}, state=${input.state || 'any'}, keyword=${input.query || 'any'}.`,
      'Each JSON object must have: slug (lowercase kebab-case), title, authority, portalName, officialUrl (must be HTTPS on .gov.in/.nic.in/aicte-india.org/ugc.gov.in), scope ("central" or "state"), state (string or null), type ("scholarship"|"fee_waiver"|"hostel_stipend"|"fellowship"), category (string or null), financialBenefit, maxBenefitAmount (number), deadline (YYYY-MM-DD in 2026), eligibilitySummary, requiredDocuments (array).'
    ].join('\n');

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }]
        })
      }
    );

    clearTimeout(timeoutId);
    if (!response.ok) return [];

    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return [];

    const jsonMatch = rawText.match(/\[[\s\S]*\]/);
    if (!jsonMatch) return [];

    const parsed = JSON.parse(jsonMatch[0]) as unknown;
    if (!Array.isArray(parsed)) return [];

    const validated: DiscoveredSchemeCandidate[] = [];
    for (const item of parsed) {
      const check = geminiCandidateSchema.safeParse(item);
      if (check.success && isOfficialPortalUrl(check.data.officialUrl)) {
        validated.push({
          ...check.data,
          state: check.data.state ?? null,
          category: check.data.category ?? null,
          verifiedOfficialPortal: true,
          sourceType: 'gemini_discovery'
        });
      }
    }
    return validated;
  } catch {
    clearTimeout(timeoutId);
    return [];
  }
}

/**
 * Surfaces newly announced official Indian scholarship candidates using Gemini
 * (with official-domain validation) and deterministic curated 2026-27 announcements fallback.
 */
export async function discoverOfficialSchemes(
  input: DiscoverSchemesInput,
  options: { apiKey?: string; model?: string } = {}
): Promise<DiscoverSchemesResult> {
  const apiKey = options.apiKey ?? env.GEMINI_API_KEY;
  const model = (options.model || env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();
  const scannedAt = new Date().toISOString();

  let geminiCandidates: DiscoveredSchemeCandidate[] = [];
  if (apiKey) {
    geminiCandidates = await queryGeminiForSchemes(input, apiKey, model);
  }

  const curated = filterCandidates(CURATED_OFFICIAL_ANNOUNCEMENTS, input);
  const filteredGemini = filterCandidates(geminiCandidates, input);

  const bySlug = new Map<string, DiscoveredSchemeCandidate>();
  for (const item of filteredGemini) {
    bySlug.set(item.slug, item);
  }
  for (const item of curated) {
    if (!bySlug.has(item.slug)) {
      bySlug.set(item.slug, item);
    }
  }

  return {
    candidates: Array.from(bySlug.values()),
    source: filteredGemini.length > 0 ? 'gemini_discovery' : 'curated_official_feed',
    scannedAt
  };
}
