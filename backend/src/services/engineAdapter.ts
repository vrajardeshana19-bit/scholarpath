import fs from 'fs';
import path from 'path';
import {
  StudentProfile,
  Scheme,
  SchemeMatch,
  EducationLevel,
  Gender,
  CasteCategory,
  CertificateType,
  CertificateStatus,
  StudentCertificate,
  matchScheme,
  analyzeAll,
  quickCheck
} from '@scholarpath/engine';
import { ProfileRecord } from './profileService';
import { DocumentRecord } from './documentService';
import { NotFoundError } from '../errors/AppError';

/** Returns today's date as a UTC calendar date for stable eligibility boundaries. */
export function getCurrentDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export const VALID_CERTIFICATE_TYPES = new Set<string>([
  'INCOME_CERTIFICATE',
  'CASTE_CERTIFICATE',
  'DOMICILE_CERTIFICATE',
  'DISABILITY_CERTIFICATE',
  'MARKSHEET',
  'BONAFIDE_CERTIFICATE',
  'AADHAAR_CARD',
  'RATION_CARD'
]);

const EDUCATION_LEVEL_MAP: Record<string, EducationLevel> = {
  SCHOOL_CLASS_1_8: 'SCHOOL_CLASS_1_8',
  SCHOOL_CLASS_9_10: 'SCHOOL_CLASS_9_10',
  CLASS_10: 'SCHOOL_CLASS_9_10',
  CLASS_10_SSLC: 'SCHOOL_CLASS_9_10',
  SCHOOL_CLASS_11_12: 'SCHOOL_CLASS_11_12',
  CLASS_12: 'SCHOOL_CLASS_11_12',
  CLASS_12_PUC: 'SCHOOL_CLASS_11_12',
  DIPLOMA: 'DIPLOMA',
  UNDERGRADUATE: 'UNDERGRADUATE',
  POSTGRADUATE: 'POSTGRADUATE',
  DOCTORAL: 'DOCTORAL',
  PHD: 'DOCTORAL',
  PHD_RESEARCH: 'DOCTORAL',
  POST_DOCTORAL: 'POST_DOCTORAL'
};

/**
 * Normalizes backend/frontend document type strings into canonical engine CertificateType values.
 */
export function normalizeCertificateType(rawType?: string | null): CertificateType | null {
  const norm = (rawType || '').toUpperCase().trim();
  if (!norm) return null;
  if (VALID_CERTIFICATE_TYPES.has(norm)) {
    return norm as CertificateType;
  }
  if (norm.startsWith('MARKS_CARD_') || norm === 'MARKSHEET') {
    return 'MARKSHEET';
  }
  return null;
}

/**
 * Calculates a student's age given their date of birth string and a reference date.
 */
export function calculateAge(dateOfBirth?: string | null, referenceDate: string = getCurrentDate()): number {
  if (!dateOfBirth) return 0;
  const birth = new Date(dateOfBirth);
  const ref = new Date(referenceDate);
  if (isNaN(birth.getTime()) || isNaN(ref.getTime())) return 0;
  let age = ref.getFullYear() - birth.getFullYear();
  const m = ref.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && ref.getDate() < birth.getDate())) {
    age--;
  }
  return Math.max(0, age);
}

/**
 * Maps backend DocumentRecord items into engine StudentCertificate objects.
 * Accurately reflects availability and validity without fabricating missing certificates.
 */
export function mapDocumentsToCertificates(
  documents: DocumentRecord[],
  referenceDate: string = getCurrentDate()
): StudentCertificate[] {
  const certificates: StudentCertificate[] = [];
  const refDate = referenceDate.slice(0, 10);

  for (const doc of documents) {
    const certType = normalizeCertificateType(doc.type);
    if (!certType) {
      continue;
    }

    let status: CertificateStatus = 'VALID';

    if (doc.validUntil) {
      const validUntilStr = doc.validUntil.slice(0, 10);
      if (validUntilStr < refDate) {
        status = 'EXPIRED';
      }
    }

    certificates.push({
      type: certType,
      isAvailable: true,
      validUntil: doc.validUntil ? doc.validUntil.slice(0, 10) : undefined,
      issuedDate: doc.issuedOn ? doc.issuedOn.slice(0, 10) : undefined,
      issuingAuthority: doc.issuer || undefined,
      certificateNumber: doc.id,
      status
    });
  }

  return certificates;
}

interface ExtraDocumentEntry {
  id?: string;
  documentType?: string;
  type?: string;
  issuer?: string;
  issueDate?: string;
  issuedOn?: string;
  validUntil?: string | null;
  expiryDate?: string | null;
  referenceNumber?: string;
  availabilityStatus?: string;
  verificationStatus?: string;
}

/**
 * Maps document metadata stored inside `profile.extraAttributes.documents` into
 * engine StudentCertificate objects, skipping documents explicitly marked MISSING.
 */
export function mapExtraDocumentsToCertificates(
  rawDocs: unknown,
  referenceDate: string = getCurrentDate()
): StudentCertificate[] {
  if (!Array.isArray(rawDocs)) {
    return [];
  }

  const refDate = referenceDate.slice(0, 10);
  const certificates: StudentCertificate[] = [];

  for (const entry of rawDocs) {
    if (!entry || typeof entry !== 'object') continue;
    const doc = entry as ExtraDocumentEntry;
    const certType = normalizeCertificateType(doc.documentType ?? doc.type);
    if (!certType) continue;

    const availability = doc.availabilityStatus?.toUpperCase().trim();
    const verification = doc.verificationStatus?.toUpperCase().trim();
    if (availability === 'MISSING' || verification === 'MISSING') {
      continue;
    }

    const expiryRaw = doc.validUntil ?? doc.expiryDate ?? undefined;
    const validUntil = typeof expiryRaw === 'string' && expiryRaw.length >= 10 ? expiryRaw.slice(0, 10) : undefined;
    const issuedRaw = doc.issuedOn ?? doc.issueDate ?? undefined;
    const issuedDate = typeof issuedRaw === 'string' && issuedRaw.length >= 10 ? issuedRaw.slice(0, 10) : undefined;

    let status: CertificateStatus = 'VALID';
    if (availability === 'EXPIRED' || verification === 'EXPIRED' || (validUntil && validUntil < refDate)) {
      status = 'EXPIRED';
    }

    certificates.push({
      type: certType,
      isAvailable: true,
      validUntil,
      issuedDate,
      issuingAuthority: typeof doc.issuer === 'string' ? doc.issuer : undefined,
      certificateNumber: doc.referenceNumber || doc.id || undefined,
      status
    });
  }

  return certificates;
}

/**
 * Merges SQL document records and extraAttributes document metadata, deduplicated by certificate type.
 * Authoritative SQL `documents` table records take precedence on type collisions.
 */
export function mergeCertificates(
  sqlCerts: StudentCertificate[],
  extraCerts: StudentCertificate[]
): StudentCertificate[] {
  const byType = new Map<CertificateType, StudentCertificate>();
  for (const cert of sqlCerts) {
    if (!byType.has(cert.type)) {
      byType.set(cert.type, cert);
    }
  }
  for (const cert of extraCerts) {
    if (!byType.has(cert.type)) {
      byType.set(cert.type, cert);
    }
  }
  return Array.from(byType.values());
}

/**
 * Validated mapper converting backend ProfileRecord and DocumentRecord items
 * into the engine's canonical StudentProfile domain representation.
 */
export function mapToEngineProfile(
  profile: ProfileRecord,
  documents: DocumentRecord[],
  referenceDate: string = getCurrentDate()
): StudentProfile {
  const extra = (profile.extraAttributes ?? {}) as Record<string, unknown>;

  // Academic level normalization (supports both snake_case DB enums and engine enums)
  let educationLevel: EducationLevel = 'UNDERGRADUATE';
  if (profile.educationLevel) {
    const normalizedLevel = profile.educationLevel.toUpperCase().trim();
    if (EDUCATION_LEVEL_MAP[normalizedLevel]) {
      educationLevel = EDUCATION_LEVEL_MAP[normalizedLevel];
    }
  }

  // Gender normalization
  let gender: Gender = 'ANY';
  if (profile.gender) {
    const g = profile.gender.toUpperCase().trim();
    if (['MALE', 'FEMALE', 'TRANSGENDER', 'OTHER', 'ANY'].includes(g)) {
      gender = g as Gender;
    }
  }

  // Caste category normalization
  let casteCategory: CasteCategory = 'ANY';
  if (profile.category) {
    const c = profile.category.toUpperCase().trim();
    if (['GENERAL', 'OBC', 'SC', 'ST', 'EWS', 'MINORITIES', 'ANY'].includes(c)) {
      casteCategory = c as CasteCategory;
    }
  }

  // Age calculation
  const calculatedAge = calculateAge(profile.dateOfBirth, referenceDate);
  const age = typeof extra.age === 'number' && extra.age > 0 ? extra.age : calculatedAge;

  // Institute Type normalization
  let instituteType: 'GOVERNMENT' | 'AIDED' | 'PRIVATE' | 'DEEMED' = 'GOVERNMENT';
  if (typeof extra.instituteType === 'string') {
    const it = extra.instituteType.toUpperCase().trim();
    if (it === 'GOVERNMENT' || it === 'AIDED' || it === 'PRIVATE' || it === 'DEEMED') {
      instituteType = it;
    }
  }

  // Certificates mapping merged from SQL documents table and profile extraAttributes.documents
  const sqlCertificates = mapDocumentsToCertificates(documents, referenceDate);
  const extraCertificates = mapExtraDocumentsToCertificates(extra.documents, referenceDate);
  const certificates = mergeCertificates(sqlCertificates, extraCertificates);

  // Documents readiness evaluation
  const readiness = (extra.documentsReadiness ?? {}) as Record<string, unknown>;
  const hasIncomeCert = certificates.some(
    (c) => c.type === 'INCOME_CERTIFICATE' && c.status === 'VALID'
  );

  return {
    id: profile.userId,
    academic: {
      educationLevel,
      courseName: profile.currentCourse || '',
      currentYear: profile.courseYear ?? 1,
      scorePercentage:
        profile.academicPercentage !== null && profile.academicPercentage !== undefined
          ? Number(profile.academicPercentage)
          : 0,
      cgpa: typeof extra.cgpa === 'number' ? extra.cgpa : undefined,
      gradingScale: typeof extra.gradingScale === 'number' ? extra.gradingScale : undefined,
      boardOrUniversity: typeof extra.boardOrUniversity === 'string' ? extra.boardOrUniversity : undefined,
      instituteType,
      institutePincode: typeof extra.institutePincode === 'string' ? extra.institutePincode : undefined,
      instituteState: (profile.instituteState || profile.domicileState || '').toUpperCase(),
      isInstituteGovtRegistered:
        extra.isInstituteGovtRegistered !== undefined ? Boolean(extra.isInstituteGovtRegistered) : true
    },
    personal: {
      age,
      gender,
      casteCategory,
      religion: profile.religion || undefined,
      isDisability: Boolean(profile.isDifferentlyAbled),
      disabilityPercentage:
        profile.disabilityPercentage !== null && profile.disabilityPercentage !== undefined
          ? Number(profile.disabilityPercentage)
          : undefined,
      maritalStatus:
        extra.maritalStatus === 'MARRIED' || extra.maritalStatus === 'SINGLE'
          ? (extra.maritalStatus as 'SINGLE' | 'MARRIED')
          : undefined,
      isSingleGirlChild: Boolean(profile.isSingleGirlChild),
      isOrphan: typeof extra.isOrphan === 'boolean' ? extra.isOrphan : undefined
    },
    demographics: {
      domicileState: (profile.domicileState || '').toUpperCase(),
      district:
        typeof extra.district === 'string'
          ? extra.district
          : typeof extra.currentDistrict === 'string'
            ? extra.currentDistrict
            : undefined,
      areaType: (() => {
        const rawArea = typeof extra.areaType === 'string' ? extra.areaType : extra.urbanRural;
        if (typeof rawArea !== 'string') return undefined;
        const normArea = rawArea.toUpperCase().trim();
        return normArea === 'RURAL' || normArea === 'URBAN' ? (normArea as 'RURAL' | 'URBAN') : undefined;
      })()
    },
    financial: {
      annualHouseholdIncome:
        profile.annualFamilyIncome !== null && profile.annualFamilyIncome !== undefined
          ? Number(profile.annualFamilyIncome)
          : 0,
      isParentGovernmentEmployee:
        typeof extra.isParentGovernmentEmployee === 'boolean' ? extra.isParentGovernmentEmployee : undefined
    },
    certificates,
    documentsReadiness: {
      isAadhaarSeededWithBank:
        typeof readiness.isAadhaarSeededWithBank === 'boolean' ? readiness.isAadhaarSeededWithBank : 'UNSURE',
      isNameMatchingAadhaar:
        typeof readiness.isNameMatchingAadhaar === 'boolean' ? readiness.isNameMatchingAadhaar : 'UNSURE',
      isDobMatchingAadhaar:
        typeof readiness.isDobMatchingAadhaar === 'boolean' ? readiness.isDobMatchingAadhaar : 'UNSURE',
      isIncomeCertificateValidCurrentYear:
        typeof readiness.isIncomeCertificateValidCurrentYear === 'boolean'
          ? readiness.isIncomeCertificateValidCurrentYear
          : hasIncomeCert
            ? true
            : 'UNSURE'
    }
  };
}

let cachedSchemes: Scheme[] | null = null;

/**
 * Loads verified government scholarship schemes from the data/schemes directory.
 */
export function loadVerifiedSchemes(): Scheme[] {
  if (cachedSchemes && cachedSchemes.length > 0) {
    return cachedSchemes;
  }

  const schemesDir = path.resolve(__dirname, '../../../data/schemes');
  if (!fs.existsSync(schemesDir)) {
    return [];
  }

  const files = fs.readdirSync(schemesDir).filter((file) => file.endsWith('.json'));
  const schemes: Scheme[] = [];

  for (const file of files) {
    try {
      const content = fs.readFileSync(path.join(schemesDir, file), 'utf-8');
      const json = JSON.parse(content);
      schemes.push(json as Scheme);
    } catch (err) {
      console.error(`[EngineAdapter] Failed loading scheme from ${file}:`, err);
    }
  }

  cachedSchemes = schemes;
  return schemes;
}

/**
 * Resets the in-memory cached schemes (useful for tests).
 */
export function clearSchemeCache(): void {
  cachedSchemes = null;
}

/**
 * Finds a single scheme by its slug or ID.
 */
export function loadVerifiedScheme(slugOrId: string): Scheme | undefined {
  const schemes = loadVerifiedSchemes();
  return schemes.find((s) => s.id === slugOrId || (s as { slug?: string }).slug === slugOrId);
}

export interface EvaluateOptions {
  profile: ProfileRecord;
  documents: DocumentRecord[];
  schemeSlug?: string;
  today?: string;
}

export interface EvaluateResult {
  studentId: string;
  evaluatedAt: string;
  today: string;
  summary: {
    eligibleCount: number;
    nearlyEligibleCount: number;
    needsVerificationCount: number;
    notMatchedCount: number;
    totalFinancialOpportunity: number;
  };
  matches: SchemeMatch[];
}

export interface EngineAdapter {
  evaluate(options: EvaluateOptions): Promise<EvaluateResult>;
  quickCheck(profile: ProfileRecord, documents: DocumentRecord[], schemeSlug: string, today?: string): Promise<{
    state: string;
    isEligibleOrNearly: boolean;
    financialBenefit: number;
  }>;
}

export class LiveEngineAdapter implements EngineAdapter {
  async evaluate(options: EvaluateOptions): Promise<EvaluateResult> {
    const today = options.today ?? getCurrentDate();
    const studentProfile = mapToEngineProfile(options.profile, options.documents, today);

    if (options.schemeSlug) {
      const scheme = loadVerifiedScheme(options.schemeSlug);
      if (!scheme) {
        throw new NotFoundError(`Scheme with slug '${options.schemeSlug}' not found`);
      }

      const match = matchScheme(studentProfile, scheme, today);
      const isEligibleOrNearly = match.state === 'ELIGIBLE' || match.state === 'NEARLY_ELIGIBLE';

      return {
        studentId: studentProfile.id,
        evaluatedAt: new Date().toISOString(),
        today,
        summary: {
          eligibleCount: match.state === 'ELIGIBLE' ? 1 : 0,
          nearlyEligibleCount: match.state === 'NEARLY_ELIGIBLE' ? 1 : 0,
          needsVerificationCount: match.state === 'NEEDS_VERIFICATION' ? 1 : 0,
          notMatchedCount: match.state === 'NOT_MATCHED' ? 1 : 0,
          totalFinancialOpportunity: isEligibleOrNearly ? match.financialBenefit : 0
        },
        matches: [match]
      };
    }

    const schemes = loadVerifiedSchemes();
    const result = analyzeAll(studentProfile, schemes, { today });

    return {
      studentId: result.studentId,
      evaluatedAt: result.timestamp,
      today: result.today,
      summary: result.summary,
      matches: result.matches
    };
  }

  async quickCheck(
    profile: ProfileRecord,
    documents: DocumentRecord[],
    schemeSlug: string,
    today: string = getCurrentDate()
  ) {
    const scheme = loadVerifiedScheme(schemeSlug);
    if (!scheme) {
      throw new NotFoundError(`Scheme with slug '${schemeSlug}' not found`);
    }

    const studentProfile = mapToEngineProfile(profile, documents, today);
    return quickCheck(studentProfile, scheme, today);
  }
}

export const engineAdapter: EngineAdapter = new LiveEngineAdapter();
