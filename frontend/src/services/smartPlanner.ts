import { Scheme } from '../types/scheme';
import { PassportDocument } from '../types/passport';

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
  | 'Deadline Passed';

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

function diffDaysIso(targetIso: string, baseIso: string): number | null {
  const targetMs = Date.parse(`${targetIso}T00:00:00Z`);
  const baseMs = Date.parse(`${baseIso}T00:00:00Z`);
  if (Number.isNaN(targetMs) || Number.isNaN(baseMs)) return null;
  return Math.round((targetMs - baseMs) / 86_400_000);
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
      milestones: [],
    };
  }

  // Pick the earliest valid deadline among selected schemes
  const validDeadlines = schemes
    .map((s) => s.deadlineDate?.slice(0, 10))
    .filter((d): d is string => Boolean(d && /^\d{4}-\d{2}-\d{2}$/.test(d)))
    .sort();
  const targetDeadline = validDeadlines[0] ?? null;

  const estimatedTotalBenefit = schemes.reduce(
    (sum, s) => sum + (Number.isFinite(s.maxBenefitAmount) ? s.maxBenefitAmount : 0),
    0
  );

  // Collect unique required certificates not yet owned
  const requiredKeys = new Set<string>();
  for (const scheme of schemes) {
    for (const rawCert of scheme.requiredDocumentTypes || []) {
      const normalized = normalizeCertKeyForPlanner(rawCert);
      if (PLANNER_CERT_MAP.has(normalized)) {
        requiredKeys.add(normalized);
      }
    }
  }
  // Ensure core welfare documents are included if scheme had none specified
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
      milestones: [],
    };
  }

  const daysRemaining = diffDaysIso(targetDeadline, todayIso);
  const safeSubmissionDate = addDaysIso(targetDeadline, -bufferDays);
  const recommendedStartDate = addDaysIso(targetDeadline, -(maxLeadDays + bufferDays));
  const daysUntilStart = diffDaysIso(recommendedStartDate, todayIso) ?? 0;

  let urgencyStatus: PlannerUrgencyStatus = 'On Track';
  if (daysRemaining !== null && daysRemaining < 0) {
    urgencyStatus = 'Deadline Passed';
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
      detail: `Estimated issuance lead time: ~${cert.leadDays} days`,
      type: 'certificate',
    });
  }

  milestones.push({
    date: safeSubmissionDate,
    title: 'Target Safe Portal Submission',
    detail: `Includes a ${bufferDays}-day buffer before closing for portal OTP/upload retries.`,
    type: 'submit',
  });

  milestones.push({
    date: targetDeadline,
    title: 'Official Scholarship Deadline',
    detail: `Final closing date across ${schemes.length} selected scheme${schemes.length === 1 ? '' : 's'}.`,
    type: 'deadline',
  });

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
    milestones,
  };
}
