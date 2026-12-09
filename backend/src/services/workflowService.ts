import fs from 'fs';
import path from 'path';
import {
  Scheme,
  StudentProfile,
  ConflictPair,
  SchemeMatch,
  EducationLevel,
  CasteCategory,
  Gender,
  quickCheck,
  planBackwards,
  evaluatePreflight,
  pairConflict,
  bestStack,
  trustLevel
} from '@scholarpath/engine';
import { QuickCheckInput } from '../schemas/workflowSchema';
import { NotFoundError, ValidationError } from '../errors/AppError';
import { loadVerifiedSchemes, mapToEngineProfile } from './engineAdapter';
import { getSavedSchemes } from './savedService';
import { getProfileByUserId } from './profileService';
import { getDocumentsByUserId } from './documentService';

function loadConflictsData(): ConflictPair[] {
  const conflictsPath = path.resolve(__dirname, '../../../data/conflicts.json');
  if (!fs.existsSync(conflictsPath)) {
    return [];
  }
  try {
    return JSON.parse(fs.readFileSync(conflictsPath, 'utf-8')) as ConflictPair[];
  } catch {
    return [];
  }
}

function getSchemesBySlugs(slugs: string[]): Scheme[] {
  const allSchemes = loadVerifiedSchemes();
  const byId = new Map(allSchemes.map((s) => [s.id, s]));
  const result: Scheme[] = [];
  for (const slug of slugs) {
    const found = byId.get(slug);
    if (!found) {
      throw new NotFoundError(`Scheme '${slug}' not found`);
    }
    result.push(found);
  }
  return result;
}

function getTodayIso(): string {
  return new Date().toISOString().split('T')[0] ?? '2026-10-05';
}

export function runQuickCheck(input: QuickCheckInput) {
  const today = getTodayIso();
  const schemes = loadVerifiedSchemes();

  const normalizedEdu = input.educationLevel.toUpperCase() as EducationLevel;
  const normalizedCategory = input.category.toUpperCase() as CasteCategory;
  const normalizedGender = input.gender ? (input.gender.toUpperCase() as Gender) : 'OTHER';

  const partialProfile: StudentProfile = {
    id: 'quick-check-temp',
    personal: {
      age: 20,
      gender: normalizedGender,
      casteCategory: normalizedCategory,
      religion: 'HINDU',
      isDisability: false,
      disabilityPercentage: 0,
      maritalStatus: 'SINGLE',
      isSingleGirlChild: false
    },
    demographics: {
      domicileState: input.state,
      areaType: 'URBAN'
    },
    academic: {
      educationLevel: normalizedEdu,
      courseName: input.course,
      currentYear: 1,
      scorePercentage: 75,
      instituteType: 'GOVERNMENT',
      instituteState: input.state,
      isInstituteGovtRegistered: true
    },
    financial: {
      annualHouseholdIncome: input.annualIncome
    },
    certificates: [],
    documentsReadiness: {
      isAadhaarSeededWithBank: 'UNSURE',
      isNameMatchingAadhaar: 'UNSURE',
      isDobMatchingAadhaar: 'UNSURE',
      isIncomeCertificateValidCurrentYear: 'UNSURE'
    }
  };

  const results = schemes.map((scheme) => {
    const qc = quickCheck(partialProfile, scheme, today);
    return {
      scheme,
      ...qc
    };
  });

  const matched = results
    .filter((r) => r.isEligibleOrNearly)
    .sort((a, b) => {
      if (a.state !== b.state) {
        return a.state === 'ELIGIBLE' ? -1 : 1;
      }
      return b.financialBenefit - a.financialBenefit;
    });

  const top3 = matched.slice(0, 3).map((r) => ({
    slug: r.scheme.id,
    title: r.scheme.title,
    state: r.state,
    financialBenefit: r.scheme.benefitDetails.financialAmountPerYear ?? null,
    benefitDescription: r.scheme.benefitDetails.description ?? null,
    offeringAuthority: r.scheme.offeringAuthority,
    deadline: r.scheme.applicationWindow.endDate ?? null,
    isDemo: Boolean(r.scheme.isDemo)
  }));

  const assumptions = [
    'Certificates and document readiness were not provided; schemes requiring specific certificates may appear as Nearly Eligible.',
    'Academic marks were assumed at a baseline 75% for quick estimation; complete the full wizard for exact eligibility.',
    input.gender
      ? `Gender set to ${normalizedGender}.`
      : 'Gender was not specified; gender-specific schemes may not be accurately filtered.'
  ];

  return {
    count: matched.length,
    top3,
    assumptions
  };
}

function computeUrgency(targetDate: string | null, today: string): 'red' | 'amber' | 'green' | 'unknown' {
  if (!targetDate) return 'unknown';
  const targetMs = new Date(targetDate).getTime();
  const todayMs = new Date(today).getTime();
  if (isNaN(targetMs) || isNaN(todayMs)) return 'unknown';
  const days = Math.floor((targetMs - todayMs) / (1000 * 60 * 60 * 24));
  if (days <= 7) return 'red';
  if (days <= 30) return 'amber';
  return 'green';
}

export async function buildUserPlan(userId: string) {
  const today = getTodayIso();
  const saved = await getSavedSchemes(userId);
  const allSchemes = loadVerifiedSchemes();
  const byId = new Map(allSchemes.map((s) => [s.id, s]));

  const taskMap = new Map<
    string,
    {
      taskId: string;
      certificateType: string;
      title: string;
      startBy: string | null;
      deadline: string | null;
      infeasible: boolean;
      urgency: 'red' | 'amber' | 'green' | 'unknown';
      estimatedIssuanceDays: number | null;
      schemes: Array<{ slug: string; title: string }>;
    }
  >();

  const plans = [];

  for (const item of saved) {
    const scheme = byId.get(item.schemeSlug);
    if (!scheme) continue;

    const enginePlan = planBackwards(scheme, today);
    const deadline = scheme.applicationWindow?.endDate ?? null;

    const allCertsSourced = scheme.requiredCertificates.every(
      (cert) => typeof scheme.estimatedIssuanceDays?.[cert] === 'number'
    );

    const schemeStartBy: string | null =
      enginePlan && allCertsSourced ? (enginePlan.latestStartDate ?? null) : null;
    const schemeInfeasible = enginePlan ? !enginePlan.isFeasible : false;
    const schemeUrgency = computeUrgency(schemeStartBy ?? deadline, today);

    plans.push({
      schemeSlug: scheme.id,
      schemeTitle: scheme.title,
      deadline,
      startBy: schemeStartBy,
      infeasible: schemeInfeasible,
      urgency: schemeUrgency,
      steps: enginePlan?.steps ?? []
    });

    for (const cert of scheme.requiredCertificates) {
      const sourcedDays =
        typeof scheme.estimatedIssuanceDays?.[cert] === 'number'
          ? scheme.estimatedIssuanceDays[cert]!
          : null;

      let certStartBy: string | null = null;
      let certInfeasible = false;

      if (deadline && sourcedDays !== null) {
        const deadlineMs = new Date(deadline).getTime();
        const todayMs = new Date(today).getTime();
        const bufferDays = 2;
        const startMs = deadlineMs - (sourcedDays + bufferDays) * 24 * 60 * 60 * 1000;
        if (!isNaN(startMs)) {
          certStartBy = new Date(startMs).toISOString().split('T')[0] ?? null;
          certInfeasible = startMs < todayMs;
        }
      }

      const certUrgency = computeUrgency(certStartBy ?? deadline, today);
      const existing = taskMap.get(cert);

      if (!existing) {
        taskMap.set(cert, {
          taskId: cert.toLowerCase(),
          certificateType: cert,
          title: `Obtain ${cert.replace(/_/g, ' ')}`,
          startBy: certStartBy,
          deadline,
          infeasible: certInfeasible,
          urgency: certUrgency,
          estimatedIssuanceDays: sourcedDays,
          schemes: [{ slug: scheme.id, title: scheme.title }]
        });
      } else {
        existing.schemes.push({ slug: scheme.id, title: scheme.title });
        if (certStartBy && (!existing.startBy || certStartBy < existing.startBy)) {
          existing.startBy = certStartBy;
          existing.urgency = certUrgency;
        }
        if (deadline && (!existing.deadline || deadline < existing.deadline)) {
          existing.deadline = deadline;
        }
        if (certInfeasible) {
          existing.infeasible = true;
        }
      }
    }
  }

  return {
    generatedOn: today,
    plans,
    tasks: Array.from(taskMap.values())
  };
}

export function compareSchemes(slugs: string[]) {
  if (slugs.length < 2 || slugs.length > 3) {
    throw new ValidationError('Provide 2 to 3 scheme slugs to compare');
  }

  const schemes = getSchemesBySlugs(slugs);
  const conflictsGraph = loadConflictsData();
  const today = getTodayIso();

  const alignedSchemes = schemes.map((s) => {
    const trust = trustLevel(s, today);
    return {
      slug: s.id,
      title: s.title,
      offeringAuthority: s.offeringAuthority,
      authorityType: s.authorityType,
      schemeType: s.schemeType,
      benefit: {
        amountPerYear: s.benefitDetails.financialAmountPerYear ?? null,
        description: s.benefitDetails.description ?? null
      },
      keyRules: s.rules.map((r) => ({
        key: r.key,
        label: r.label,
        isRequired: r.isRequired,
        clauseRef: r.clauseRef ?? null
      })),
      requiredDocuments: s.requiredCertificates.map((cert) => ({
        type: cert,
        estimatedIssuanceDays: s.estimatedIssuanceDays?.[cert] ?? null
      })),
      deadline: s.applicationWindow.endDate ?? null,
      trust,
      isDemo: Boolean(s.isDemo)
    };
  });

  const conflicts = [];
  for (let i = 0; i < schemes.length; i++) {
    const schemeA = schemes[i];
    if (!schemeA) continue;
    for (let j = i + 1; j < schemes.length; j++) {
      const schemeB = schemes[j];
      if (!schemeB) continue;
      const check = pairConflict(schemeA, schemeB, conflictsGraph);
      conflicts.push({
        schemeA: schemeA.id,
        schemeB: schemeB.id,
        ...check
      });
    }
  }

  return {
    schemes: alignedSchemes,
    conflicts
  };
}

function mapAnswer(val: 'yes' | 'no' | 'unsure' | undefined): boolean | 'UNSURE' {
  if (val === 'yes') return true;
  if (val === 'no') return false;
  return 'UNSURE';
}

export async function runPreflight(
  userId: string,
  slug: string,
  answers: Record<string, 'yes' | 'no' | 'unsure'>
) {
  const schemes = getSchemesBySlugs([slug]);
  const scheme = schemes[0];
  if (!scheme) {
    throw new NotFoundError(`Scheme '${slug}' not found`);
  }

  const dbProfile = await getProfileByUserId(userId);
  const docs = await getDocumentsByUserId(userId);

  let engineProfile: StudentProfile;
  if (dbProfile) {
    engineProfile = mapToEngineProfile(dbProfile, docs);
  } else {
    engineProfile = {
      id: userId,
      personal: {
        age: 20,
        gender: 'OTHER',
        casteCategory: 'GENERAL',
        religion: 'HINDU',
        isDisability: false,
        disabilityPercentage: 0,
        maritalStatus: 'SINGLE',
        isSingleGirlChild: false
      },
      demographics: {
        domicileState: 'Karnataka',
        areaType: 'URBAN'
      },
      academic: {
        educationLevel: 'UNDERGRADUATE',
        courseName: 'B.E',
        currentYear: 1,
        scorePercentage: 75,
        instituteType: 'GOVERNMENT',
        instituteState: 'Karnataka',
        isInstituteGovtRegistered: true
      },
      financial: {
        annualHouseholdIncome: 200000
      },
      certificates: [],
      documentsReadiness: {
        isAadhaarSeededWithBank: 'UNSURE',
        isNameMatchingAadhaar: 'UNSURE',
        isDobMatchingAadhaar: 'UNSURE',
        isIncomeCertificateValidCurrentYear: 'UNSURE'
      }
    };
  }

  engineProfile.documentsReadiness = {
    isAadhaarSeededWithBank: mapAnswer(answers['isAadhaarSeededWithBank']),
    isNameMatchingAadhaar: mapAnswer(answers['isNameMatchingAadhaar']),
    isDobMatchingAadhaar: mapAnswer(answers['isDobMatchingAadhaar']),
    isIncomeCertificateValidCurrentYear: mapAnswer(answers['isIncomeCertificateValidCurrentYear'])
  };

  for (const certType of scheme.requiredCertificates) {
    const ans = answers[certType];
    if (ans) {
      const existingIdx = engineProfile.certificates.findIndex((c) => c.type === certType);
      const mapped = {
        type: certType,
        isAvailable: ans !== 'no',
        status: (ans === 'yes' ? 'VALID' : ans === 'no' ? 'NOT_ISSUED' : 'UNSURE') as 'VALID' | 'NOT_ISSUED' | 'UNSURE'
      };
      if (existingIdx >= 0) {
        engineProfile.certificates[existingIdx] = mapped;
      } else {
        engineProfile.certificates.push(mapped);
      }
    }
  }

  const result = evaluatePreflight(engineProfile, scheme);

  const hasUnsure = Object.values(answers).some((v) => v === 'unsure');
  const hasNo =
    Object.values(answers).some((v) => v === 'no') ||
    result.issues.some((i) => i.severity === 'CRITICAL');

  let overallStatus: 'READY' | 'FIX_FIRST' | 'VERIFY_FIRST';
  if (hasNo) {
    overallStatus = 'FIX_FIRST';
  } else if (hasUnsure || result.readinessStatus !== 'READY') {
    overallStatus = 'VERIFY_FIRST';
  } else {
    overallStatus = 'READY';
  }

  return {
    schemeSlug: scheme.id,
    overallStatus,
    readinessStatus: result.readinessStatus,
    issues: result.issues,
    disclaimer: 'Preliminary assessment. Final eligibility is determined by the respective authority.'
  };
}

export function analyzeConflicts(slugs: string[]) {
  if (slugs.length < 2) {
    throw new ValidationError('Provide at least 2 scheme slugs to check conflicts');
  }

  const allSchemes = loadVerifiedSchemes();
  const byId = new Map(allSchemes.map((s) => [s.id, s]));
  const schemes: Scheme[] = [];
  const unknownSlugs: string[] = [];

  for (const slug of slugs) {
    const found = byId.get(slug);
    if (found) {
      schemes.push(found);
    } else {
      unknownSlugs.push(slug);
    }
  }

  if (schemes.length < 2) {
    return {
      pairs: [],
      bestStack: {
        selectedSchemeIds: slugs,
        rejectedSchemeIds: [],
        incompatiblePairs: [],
        stackingNotes:
          unknownSlugs.length > 0
            ? ['Client-discovered schemes are treated as conflict-neutral until officially audited.']
            : [],
        stackingBasis: 'count' as const,
        totalFinancialBenefit: null
      }
    };
  }

  const conflictsGraph = loadConflictsData();
  const today = getTodayIso();

  const pairs = [];
  for (let i = 0; i < schemes.length; i++) {
    const schemeA = schemes[i];
    if (!schemeA) continue;
    for (let j = i + 1; j < schemes.length; j++) {
      const schemeB = schemes[j];
      if (!schemeB) continue;
      const check = pairConflict(schemeA, schemeB, conflictsGraph);
      pairs.push({
        schemeA: schemeA.id,
        schemeB: schemeB.id,
        ...check
      });
    }
  }

  const allAmountsSourced = schemes.every(
    (s) =>
      typeof s.benefitDetails.financialAmountPerYear === 'number' &&
      s.benefitDetails.financialAmountPerYear > 0
  );

  const syntheticMatches: SchemeMatch[] = schemes.map((s) => ({
    schemeId: s.id,
    schemeTitle: s.title,
    schemeType: s.schemeType,
    state: 'ELIGIBLE',
    ruleTrace: [],
    failedRules: [],
    unknownRules: [],
    missingActionableRules: [],
    trustScore: trustLevel(s, today),
    financialBenefit: allAmountsSourced ? s.benefitDetails.financialAmountPerYear! : 1,
    deadline: s.applicationWindow.endDate ?? '',
    officialUrl: s.officialUrl
  }));

  const schemeMap = new Map(schemes.map((s) => [s.id, s]));
  const stack = bestStack(syntheticMatches, schemeMap, conflictsGraph);

  return {
    pairs,
    bestStack: {
      selectedSchemeIds: [...stack.selectedSchemeIds, ...unknownSlugs],
      rejectedSchemeIds: stack.rejectedSchemeIds,
      incompatiblePairs: stack.incompatiblePairs,
      stackingNotes:
        unknownSlugs.length > 0
          ? [
              ...stack.stackingNotes,
              'Client-discovered schemes are treated as conflict-neutral until officially audited.'
            ]
          : stack.stackingNotes,
      stackingBasis: allAmountsSourced ? 'amount' : 'count',
      totalFinancialBenefit: allAmountsSourced ? stack.totalFinancialBenefit : null
    }
  };
}
