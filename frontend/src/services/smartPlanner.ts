import { Scheme } from '../types/scheme';
import { PassportDocument } from '../types/passport';
import { MatchResult } from '../types/eligibility';

export interface PlannerCertificateDef {
  key: string;
  label: string;
  leadDays: number;
}

export const PLANNER_CERTIFICATES: PlannerCertificateDef[] = [
  { key: 'INCOME_CERTIFICATE', label: 'Income Certificate', leadDays: 15 },
  { key: 'CASTE_CERTIFICATE', label: 'Caste Certificate', leadDays: 15 },
  { key: 'DOMICILE_CERTIFICATE', label: 'Domicile Certificate', leadDays: 10 },
  { key: 'MARKS_CARD_12TH', label: 'Marksheet / Academic Records', leadDays: 7 },
  { key: 'BANK_PASSBOOK_SEEDED', label: 'Aadhaar Bank Seeding', leadDays: 5 },
  { key: 'BONAFIDE_CERTIFICATE', label: 'Bonafide Study Certificate', leadDays: 3 },
  { key: 'DISABILITY_CERTIFICATE', label: 'Disability Certificate (UDID)', leadDays: 20 },
];

export const PLANNER_CERT_MAP = new Map<string, PlannerCertificateDef>(
  PLANNER_CERTIFICATES.map((c) => [c.key, c])
);

export type PlannerUrgencyStatus =
  | 'On Track'
  | 'Start This Week'
  | 'Urgent'
  | 'Next Cycle Prep';

export type PlannerFilterKey =
  | 'ALL'
  | 'ELIGIBLE_FOR_ME'
  | 'CENTRAL_NSP'
  | 'KARNATAKA_SSP'
  | 'AICTE_TECH';

export interface TimelineMilestone {
  date: string;
  title: string;
  detail: string;
  type: 'certificate' | 'buffer' | 'submit' | 'deadline';
}

export interface DeadlineCalculationResult {
  targetDeadline: string | null;
  daysRemaining: number | null;
  recommendedStartDate: string | null;
  safeSubmissionDate: string | null;
  estimatedTotalBenefit: number;
  maxLeadDays: number;
  neededCertificates: PlannerCertificateDef[];
  urgencyStatus: PlannerUrgencyStatus;
  isNextCycleReference: boolean;
  milestones: TimelineMilestone[];
}

export function normalizeCertKeyForPlanner(rawType: string): string {
  const upper = rawType.toUpperCase().trim();
  if (upper === 'MARKS_CARD_10TH' || upper === 'MARKS_CARD_PREVIOUS_SEM' || upper === 'MARKSHEET') {
    return 'MARKS_CARD_12TH';
  }
  if (upper === 'AADHAAR_CARD') {
    return 'BANK_PASSBOOK_SEEDED';
  }
  return upper;
}

/**
 * Extracts currently available certificate keys from the student's Certificate Passport.
 */
export function getOwnedCertKeysFromPassport(documents: PassportDocument[] = []): Set<string> {
  const owned = new Set<string>();
  for (const doc of documents) {
    const isAvailable =
      doc.availabilityStatus === 'AVAILABLE' ||
      (!doc.availabilityStatus && doc.verificationStatus === 'VERIFIED');
    if (isAvailable) {
      owned.add(normalizeCertKeyForPlanner(doc.documentType));
    }
  }
  return owned;
}

function addDaysIso(isoDate: string, deltaDays: number): string {
  const ms = Date.parse(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(ms)) return isoDate;
  return new Date(ms + deltaDays * 86_400_000).toISOString().slice(0, 10);
}

export function diffDaysIso(targetIso: string, baseIso: string): number | null {
  const targetMs = Date.parse(`${targetIso}T00:00:00Z`);
  const baseMs = Date.parse(`${baseIso}T00:00:00Z`);
  if (Number.isNaN(targetMs) || Number.isNaN(baseMs)) return null;
  return Math.round((targetMs - baseMs) / 86_400_000);
}

export function rollCycleDateIfPast(
  isoDate: string,
  todayIso: string
): { effectiveDate: string; rolledForward: boolean } {
  const diff = diffDaysIso(isoDate, todayIso);
  if (diff === null || diff >= 0) {
    return { effectiveDate: isoDate, rolledForward: false };
  }
  const [yearStr, month, day] = isoDate.split('-');
  let year = Number(yearStr);
  if (!Number.isFinite(year) || !month || !day) {
    return { effectiveDate: isoDate, rolledForward: false };
  }
  let candidate = `${year + 1}-${month}-${day}`;
  while ((diffDaysIso(candidate, todayIso) ?? 0) < 0 && year < 2035) {
    year += 1;
    candidate = `${year + 1}-${month}-${day}`;
  }
  return { effectiveDate: candidate, rolledForward: true };
}

/**
 * Derives a clean portal label such as "Verified · NSP" or "Verified · Karnataka SSP".
 */
export function getVerifiedPortalBadge(scheme: Scheme): string {
  const combined = `${scheme.officialSource} ${scheme.provider} ${scheme.name} ${scheme.slug}`.toLowerCase();
  if (combined.includes('ssp') || scheme.targetState?.toLowerCase() === 'karnataka' || combined.includes('vidyasiri') || combined.includes('epass') || combined.includes('pratibha')) {
    return 'Verified · Karnataka SSP';
  }
  if (combined.includes('aicte') || combined.includes('pragati') || combined.includes('saksham')) {
    return 'Verified · AICTE';
  }
  if (combined.includes('ugc') || combined.includes('ishan')) {
    return 'Verified · UGC';
  }
  return 'Verified · NSP';
}

/**
 * Derives the display match badge label and tone for a scholarship against user matches.
 */
export function getPlannerMatchBadge(
  scheme: Scheme,
  matches: MatchResult[]
): { label: string; tone: 'eligible' | 'nearly' | 'open' } {
  const match = matches.find((m) => m.schemeId === scheme.slug || m.schemeId === scheme.id);
  if (match?.status === 'ELIGIBLE') {
    return { label: 'Eligible Match', tone: 'eligible' };
  }
  if (match?.status === 'NEARLY_ELIGIBLE') {
    return { label: 'Near Match — Missing Doc', tone: 'nearly' };
  }
  return { label: 'Open Portal Scheme', tone: 'open' };
}

/**
 * Filters verified schemes by search query and category filter pill.
 */
export function filterPlannerSchemes(
  schemes: Scheme[],
  matches: MatchResult[],
  query: string,
  filter: PlannerFilterKey
): Scheme[] {
  const q = query.trim().toLowerCase();

  return schemes.filter((scheme) => {
    if (filter === 'ELIGIBLE_FOR_ME') {
      const m = matches.find((item) => item.schemeId === scheme.slug || item.schemeId === scheme.id);
      if (m?.status !== 'ELIGIBLE' && m?.status !== 'NEARLY_ELIGIBLE') {
        return false;
      }
    } else if (filter === 'CENTRAL_NSP') {
      const text = `${scheme.name} ${scheme.provider} ${scheme.officialSource} ${scheme.slug}`.toLowerCase();
      if (scheme.scope !== 'CENTRAL' && !text.includes('nsp')) {
        return false;
      }
    } else if (filter === 'KARNATAKA_SSP') {
      const text = `${scheme.name} ${scheme.provider} ${scheme.officialSource} ${scheme.targetState ?? ''} ${scheme.slug}`.toLowerCase();
      if (!text.includes('karnataka') && !text.includes('ssp')) {
        return false;
      }
    } else if (filter === 'AICTE_TECH') {
      const text = `${scheme.name} ${scheme.provider} ${scheme.officialSource} ${scheme.slug}`.toLowerCase();
      if (!text.includes('aicte') && !text.includes('technical')) {
        return false;
      }
    }

    if (q) {
      const haystack = [
        scheme.name,
        scheme.provider,
        scheme.authority,
        scheme.targetState,
        scheme.benefitAmountText,
        scheme.officialSource,
        scheme.slug,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) {
        return false;
      }
    }

    return true;
  });
}

/**
 * Picks candidate scheme slugs for conflict-free recommendation across ALL verified schemes
 * (preferring ELIGIBLE / NEARLY_ELIGIBLE matches, falling back to top benefit schemes).
 */
export function getRecommendationCandidateSlugs(schemes: Scheme[], matches: MatchResult[]): string[] {
  const eligible = schemes.filter((s) => {
    const m = matches.find((item) => item.schemeId === s.slug || item.schemeId === s.id);
    return m?.status === 'ELIGIBLE' || m?.status === 'NEARLY_ELIGIBLE';
  });

  const pool = eligible.length > 0 ? eligible : schemes;
  return [...pool]
    .sort((a, b) => (b.maxBenefitAmount || 0) - (a.maxBenefitAmount || 0))
    .map((s) => s.slug);
}

/**
 * Calculates reverse-scheduled start date, safe submission date, urgency,
 * and step-by-step milestones across one or more target scholarships.
 */
export function calculateDeadlineTimeline(params: {
  schemes: Scheme[];
  ownedCertificates: Set<string>;
  bufferDays: number;
  todayIso?: string;
}): DeadlineCalculationResult {
  const todayIso = params.todayIso ?? new Date().toISOString().slice(0, 10);
  const { schemes, ownedCertificates } = params;
  const bufferDays = Math.max(0, Math.round(params.bufferDays));

  if (schemes.length === 0) {
    return {
      targetDeadline: null,
      daysRemaining: null,
      recommendedStartDate: null,
      safeSubmissionDate: null,
      estimatedTotalBenefit: 0,
      maxLeadDays: 0,
      neededCertificates: [],
      urgencyStatus: 'On Track',
      isNextCycleReference: false,
      milestones: [],
    };
  }

  const rawDeadlines = schemes
    .map((s) => s.deadlineDate?.slice(0, 10))
    .filter((d): d is string => Boolean(d && /^\d{4}-\d{2}-\d{2}$/.test(d)));
  const rolledEntries = rawDeadlines.map((d) => rollCycleDateIfPast(d, todayIso));
  rolledEntries.sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));
  const earliestEntry = rolledEntries[0] ?? null;
  const targetDeadline = earliestEntry?.effectiveDate ?? null;
  const isNextCycleReference = rolledEntries.some((entry) => entry.rolledForward);

  const estimatedTotalBenefit = schemes.reduce(
    (sum, s) => sum + (Number.isFinite(s.maxBenefitAmount) ? s.maxBenefitAmount : 0),
    0
  );

  const requiredKeys = new Set<string>();
  for (const scheme of schemes) {
    for (const rawCert of scheme.requiredDocumentTypes || []) {
      const normalized = normalizeCertKeyForPlanner(rawCert);
      if (PLANNER_CERT_MAP.has(normalized)) {
        requiredKeys.add(normalized);
      }
    }
  }
  if (requiredKeys.size === 0) {
    requiredKeys.add('INCOME_CERTIFICATE');
    requiredKeys.add('BONAFIDE_CERTIFICATE');
  }

  const neededCertificates = Array.from(requiredKeys)
    .filter((key) => !ownedCertificates.has(key))
    .map((key) => PLANNER_CERT_MAP.get(key)!)
    .sort((a, b) => b.leadDays - a.leadDays);

  const maxLeadDays = neededCertificates.reduce((max, c) => Math.max(max, c.leadDays), 0);

  if (!targetDeadline) {
    return {
      targetDeadline: null,
      daysRemaining: null,
      recommendedStartDate: null,
      safeSubmissionDate: null,
      estimatedTotalBenefit,
      maxLeadDays,
      neededCertificates,
      urgencyStatus: 'On Track',
      isNextCycleReference: false,
      milestones: [],
    };
  }

  const daysRemaining = diffDaysIso(targetDeadline, todayIso);
  const safeSubmissionDate = addDaysIso(targetDeadline, -bufferDays);
  const recommendedStartDate = addDaysIso(targetDeadline, -(maxLeadDays + bufferDays));
  const daysUntilStart = diffDaysIso(recommendedStartDate, todayIso) ?? 0;

  let urgencyStatus: PlannerUrgencyStatus = 'On Track';
  if (isNextCycleReference) {
    urgencyStatus = 'Next Cycle Prep';
  } else if (daysUntilStart <= 3) {
    urgencyStatus = 'Urgent';
  } else if (daysUntilStart <= 10) {
    urgencyStatus = 'Start This Week';
  }

  const milestones: TimelineMilestone[] = [];
  for (const cert of neededCertificates) {
    const startOn = addDaysIso(targetDeadline, -(cert.leadDays + bufferDays));
    milestones.push({
      date: startOn,
      title: `Apply for ${cert.label}`,
      detail: `Start ~${cert.leadDays} days before submission (${cert.leadDays}d issuance lead time).`,
      type: 'certificate',
    });
  }

  const sortedSchemes = [...schemes]
    .map((s) => {
      const raw = s.deadlineDate?.slice(0, 10);
      const effective = raw ? rollCycleDateIfPast(raw, todayIso).effectiveDate : '';
      return { scheme: s, effective };
    })
    .filter((item) => Boolean(item.effective))
    .sort((a, b) => a.effective.localeCompare(b.effective));

  for (const { scheme, effective } of sortedSchemes) {
    const submitDate = addDaysIso(effective, -bufferDays);
    milestones.push({
      date: submitDate,
      title: `Submit ${scheme.name}`,
      detail: `Safe submission (${bufferDays}-day buffer before ${effective} deadline).`,
      type: 'submit',
    });
  }

  milestones.sort((a, b) => a.date.localeCompare(b.date));

  return {
    targetDeadline,
    daysRemaining,
    recommendedStartDate,
    safeSubmissionDate,
    estimatedTotalBenefit,
    maxLeadDays,
    neededCertificates,
    urgencyStatus,
    isNextCycleReference,
    milestones,
  };
}
