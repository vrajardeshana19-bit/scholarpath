import { describe, it, expect } from 'vitest';
import {
  calculateDeadlineTimeline,
  getOwnedCertKeysFromPassport,
  filterPlannerSchemes,
  getRecommendationCandidateSlugs,
  getVerifiedPortalBadge,
  getPlannerMatchBadge
} from './smartPlanner';
import { VERIFIED_SCHEMES } from '../fixtures/verifiedSchemes';
import { PassportDocument } from '../types/passport';
import { MatchResult } from '../types/eligibility';

describe('smartPlanner', () => {
  it('computes On Track deadline timeline and total benefit from missing certificates and buffer days', () => {
    const scheme = VERIFIED_SCHEMES[0]; // maxBenefitAmount 12000, deadlineDate 2026-10-31
    const result = calculateDeadlineTimeline({
      schemes: [scheme],
      ownedCertificates: new Set<string>(),
      bufferDays: 5,
      todayIso: '2026-10-01',
    });

    expect(result.targetDeadline).toBe('2026-10-31');
    expect(result.daysRemaining).toBe(30);
    expect(result.safeSubmissionDate).toBe('2026-10-26');
    expect(result.maxLeadDays).toBe(15); // INCOME_CERTIFICATE ~15d
    expect(result.recommendedStartDate).toBe('2026-10-11');
    expect(result.estimatedTotalBenefit).toBe(12000);
    expect(result.urgencyStatus).toBe('Start This Week'); // 10 days until 2026-10-11
    expect(result.milestones.length).toBeGreaterThanOrEqual(3);
  });

  it('reduces lead time when owned certificates from Passport are checked', () => {
    const scheme = VERIFIED_SCHEMES[0];
    const result = calculateDeadlineTimeline({
      schemes: [scheme],
      ownedCertificates: new Set(['INCOME_CERTIFICATE', 'MARKS_CARD_12TH', 'BANK_PASSBOOK_SEEDED']),
      bufferDays: 5,
      todayIso: '2026-09-01',
    });

    // Only BONAFIDE_CERTIFICATE (~3d) remains
    expect(result.maxLeadDays).toBe(3);
    expect(result.recommendedStartDate).toBe('2026-10-23');
    expect(result.urgencyStatus).toBe('On Track');
  });

  it('marks Urgent when recommended start date is within 3 days or past, and rolls past-cycle dates to Next Cycle Prep', () => {
    const scheme = VERIFIED_SCHEMES[0];
    const urgentResult = calculateDeadlineTimeline({
      schemes: [scheme],
      ownedCertificates: new Set<string>(),
      bufferDays: 5,
      todayIso: '2026-10-15',
    });
    expect(urgentResult.urgencyStatus).toBe('Urgent');
    expect(urgentResult.isNextCycleReference).toBe(false);

    const nextCycleResult = calculateDeadlineTimeline({
      schemes: [scheme],
      ownedCertificates: new Set<string>(),
      bufferDays: 5,
      todayIso: '2026-11-05',
    });
    expect(nextCycleResult.urgencyStatus).toBe('Next Cycle Prep');
    expect(nextCycleResult.isNextCycleReference).toBe(true);
    expect(nextCycleResult.targetDeadline).toBe('2027-10-31');
  });

  it('extracts owned certificate keys from PassportDocument records', () => {
    const docs: PassportDocument[] = [
      {
        id: 'd1',
        documentType: 'INCOME_CERTIFICATE',
        documentName: 'Income',
        issuer: 'RD',
        issueDate: '2026-05-01',
        validityYear: '2026-27',
        referenceNumber: 'RD123',
        availabilityStatus: 'AVAILABLE',
        verificationStatus: 'VERIFIED',
        academicYear: '2026-27',
      },
      {
        id: 'd2',
        documentType: 'CASTE_CERTIFICATE',
        documentName: 'Caste',
        issuer: 'RD',
        issueDate: '2026-05-01',
        validityYear: '2026-27',
        referenceNumber: 'RD456',
        availabilityStatus: 'MISSING',
        verificationStatus: 'MISSING',
        academicYear: '2026-27',
      },
    ];

    const owned = getOwnedCertKeysFromPassport(docs);
    expect(owned.has('INCOME_CERTIFICATE')).toBe(true);
    expect(owned.has('CASTE_CERTIFICATE')).toBe(false);
  });

  it('filters verified schemes by search query and category pill without dropping past-cycle schemes', () => {
    const matches: MatchResult[] = [
      {
        schemeId: 'nsp-central-sector-ug',
        status: 'ELIGIBLE',
        ruleTrace: { schemeId: 'nsp-central-sector-ug', schemeName: 'NSP', clauses: [], overallReason: '', evaluatedAt: '' },
        preflightChecks: [],
      },
      {
        schemeId: 'karnataka-ssp-post-matric',
        status: 'NEARLY_ELIGIBLE',
        ruleTrace: { schemeId: 'karnataka-ssp-post-matric', schemeName: 'SSP', clauses: [], overallReason: '', evaluatedAt: '' },
        preflightChecks: [],
      },
    ];

    expect(filterPlannerSchemes(VERIFIED_SCHEMES, matches, '', 'ALL').length).toBe(VERIFIED_SCHEMES.length);
    expect(filterPlannerSchemes(VERIFIED_SCHEMES, matches, '', 'ELIGIBLE_FOR_ME').length).toBe(2);
    expect(filterPlannerSchemes(VERIFIED_SCHEMES, matches, 'Pragati', 'AICTE_TECH').length).toBe(1);
    expect(filterPlannerSchemes(VERIFIED_SCHEMES, matches, '', 'KARNATAKA_SSP').length).toBeGreaterThanOrEqual(2);

    expect(getVerifiedPortalBadge(VERIFIED_SCHEMES[1])).toBe('Verified · Karnataka SSP');
    expect(getPlannerMatchBadge(VERIFIED_SCHEMES[0], matches).label).toBe('Eligible Match');
    expect(getPlannerMatchBadge(VERIFIED_SCHEMES[1], matches).label).toBe('Near Match — Missing Doc');
    expect(getRecommendationCandidateSlugs(VERIFIED_SCHEMES, matches)).toEqual([
      'karnataka-ssp-post-matric',
      'nsp-central-sector-ug',
    ]);
  });
});
