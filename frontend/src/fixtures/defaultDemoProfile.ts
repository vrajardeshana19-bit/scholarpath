import { StudentProfile } from '../types/profile';

/**
 * Clean, empty StudentProfile factory for brand-new visitors and registered students.
 * Never pre-fills college, state, category, income, or documents.
 */
export function createEmptyStudentProfile(
  userId?: string,
  fullName: string = '',
  email: string = ''
): StudentProfile {
  return {
    id: userId ? `profile_${userId}` : `profile_${Date.now()}`,
    userId,
    fullName: fullName.trim(),
    dob: '',
    dateOfBirth: '',
    gender: 'PREFER_NOT_TO_SAY',
    email: email.trim(),
    phoneNumber: '',

    // Domicile & Location
    domicileState: '',
    currentState: '',
    currentDistrict: '',
    urbanRural: 'URBAN',

    // Category & Social Status
    socialCategory: 'NOT_DISCLOSED',
    subCategory: '',
    casteCertificateAvailable: false,
    isMinority: false,
    isPersonWithDisability: false,
    disabilityCertificateAvailable: false,

    // Academic Details
    educationLevel: 'UNDERGRADUATE',
    courseName: '',
    degreeName: '',
    branch: '',
    collegeName: '',
    university: '',
    collegeState: '',
    yearOfStudy: 1,
    academicYear: '2026-27',
    percentageOrCgpa: 0,
    isCgpa: false,
    previousYearPassed: true,
    institutionType: 'AIDED',
    isCustomInstitution: false,
    isCustomCourse: false,

    // Financial Details
    annualFamilyIncome: 0,
    hasIncomeCertificate: false,
    incomeCertificateValidity: '',
    incomeSource: '',
    familySize: 4,

    // Special Conditions
    isSingleParentChild: false,
    isOrphan: false,
    isFirstGenerationLearner: false,
    isDefenceBackground: false,
    isGirlChildOnly: false,
    isHosteller: false,

    // Document Passport Metadata
    documents: [],
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Test-only fixture profile used by deterministic eligibility unit tests.
 */
export const DEFAULT_DEMO_PROFILE: StudentProfile = {
  id: 'student-profile-default',
  userId: undefined,
  fullName: 'Guest Student',
  dob: '2005-06-15',
  dateOfBirth: '2005-06-15',
  gender: 'MALE',
  email: '',
  phoneNumber: '',

  // Domicile & Location
  domicileState: 'Karnataka',
  currentState: 'Karnataka',
  currentDistrict: 'Bengaluru Urban',
  urbanRural: 'URBAN',

  // Category & Social Status
  socialCategory: 'OBC',
  subCategory: 'Category 2A',
  casteCertificateAvailable: true,
  isMinority: false,
  isPersonWithDisability: false,
  disabilityCertificateAvailable: false,

  // Academic Details
  educationLevel: 'UNDERGRADUATE',
  courseName: 'Computer Science & Engineering',
  degreeName: 'B.E.',
  branch: 'Computer Science & Engineering',
  collegeId: 'rvce-bengaluru',
  collegeName: 'RV College of Engineering (RVCE)',
  university: 'Visvesvaraya Technological University (VTU)',
  collegeState: 'Karnataka',
  yearOfStudy: 2,
  admissionYear: 2024,
  academicYear: '2026-27',
  percentageOrCgpa: 88.0, // 88% / 8.8 CGPA
  previousAcademicPercentage: 86.5,
  isCgpa: false,
  previousYearPassed: true,
  institutionType: 'AIDED',

  // Financial Details
  annualFamilyIncome: 200000, // ₹2,00,000
  hasIncomeCertificate: true,
  incomeCertificateValidity: '2026-2031',
  incomeSource: 'Salaried / Private Service',
  familySize: 4,

  // Special Conditions
  isSingleParentChild: false,
  isOrphan: false,
  isFirstGenerationLearner: true,
  isDefenceBackground: false,
  isGirlChildOnly: false,
  isHosteller: false,

  // Document Passport Metadata (Metadata Only)
  documents: [
    {
      id: 'doc-inc-01',
      documentType: 'INCOME_CERTIFICATE',
      documentName: 'Income Certificate (RD Dept)',
      issuer: 'Tahsildar, Revenue Dept, Govt of Karnataka',
      issueDate: '2026-05-10',
      validityYear: '2026-2031',
      referenceNumber: 'RD0038472918',
      availabilityStatus: 'AVAILABLE',
      verificationStatus: 'VERIFIED',
      academicYear: '2026-27',
    },
    {
      id: 'doc-caste-01',
      documentType: 'CASTE_CERTIFICATE',
      documentName: 'Caste Certificate (Cat 2A)',
      issuer: 'Tahsildar, Revenue Dept, Govt of Karnataka',
      issueDate: '2025-04-12',
      validityYear: 'Permanent',
      referenceNumber: 'RD0029183741',
      availabilityStatus: 'AVAILABLE',
      verificationStatus: 'VERIFIED',
      academicYear: '2026-27',
    },
    {
      id: 'doc-marks-12th',
      documentType: 'MARKS_CARD_12TH',
      documentName: 'Class 12 Marks Card (88%)',
      issuer: 'Karnataka Pre-University Board (DPUE)',
      issueDate: '2024-05-20',
      validityYear: 'Permanent',
      referenceNumber: 'PUC20248819',
      availabilityStatus: 'AVAILABLE',
      verificationStatus: 'VERIFIED',
      academicYear: '2026-27',
    },
    {
      id: 'doc-bonafide-01',
      documentType: 'BONAFIDE_CERTIFICATE',
      documentName: 'College Bonafide Study Certificate',
      issuer: 'Principal, RVCE Bengaluru',
      issueDate: '2026-08-01',
      validityYear: '2026-27',
      referenceNumber: 'RVCE/BON/2026/0491',
      availabilityStatus: 'AVAILABLE',
      verificationStatus: 'NEEDS_VERIFICATION',
      academicYear: '2026-27',
    },
  ],
};
