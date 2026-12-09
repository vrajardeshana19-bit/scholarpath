import { describe, it, expect, beforeEach } from 'vitest';
import {
  validateScanFile,
  saveScannedAttachment,
  getScannedAttachment,
  removeScannedAttachment,
  MAX_SCAN_FILE_BYTES,
} from './passportAttachmentStorage';
import { schemeService, DiscoveredSchemeCandidate } from './schemeService';

const storage = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => storage.set(k, v),
    removeItem: (k: string) => storage.delete(k),
    clear: () => storage.clear(),
  },
  writable: true,
});

describe('passportAttachmentStorage & discovered scheme catalog', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('validates allowed file types (PDF/JPG/PNG) and rejects files over 2 MB', () => {
    expect(validateScanFile({ type: 'application/pdf', size: 1024, name: 'income.pdf' }).valid).toBe(true);
    expect(validateScanFile({ type: 'image/jpeg', size: 500_000, name: 'caste.jpg' }).valid).toBe(true);
    expect(validateScanFile({ type: 'image/png', size: 500_000, name: 'marks.png' }).valid).toBe(true);

    const tooLarge = validateScanFile({
      type: 'application/pdf',
      size: MAX_SCAN_FILE_BYTES + 1,
      name: 'huge.pdf',
    });
    expect(tooLarge.valid).toBe(false);
    expect(tooLarge.error).toContain('2 MB');

    const badType = validateScanFile({ type: 'text/plain', size: 100, name: 'notes.txt' });
    expect(badType.valid).toBe(false);
  });

  it('saves, reads, and deletes scanned attachments scoped by user ID', () => {
    saveScannedAttachment(
      'doc-inc-1',
      {
        fileName: 'income.png',
        mimeType: 'image/png',
        sizeBytes: 2048,
        uploadedAt: '2026-12-09T00:00:00Z',
        previewDataUrl: 'data:image/png;base64,abc',
      },
      'student_abc'
    );

    const loaded = getScannedAttachment('doc-inc-1', 'student_abc');
    expect(loaded?.fileName).toBe('income.png');
    expect(getScannedAttachment('doc-inc-1', 'other_student')).toBeNull();

    removeScannedAttachment('doc-inc-1', 'student_abc');
    expect(getScannedAttachment('doc-inc-1', 'student_abc')).toBeNull();
  });

  it('adds discovered official scheme candidate into local persisted catalog', () => {
    const candidate: DiscoveredSchemeCandidate = {
      slug: 'aicte-swanath-2026',
      title: 'AICTE Swanath Scholarship Scheme (Degree & Diploma)',
      authority: 'AICTE',
      portalName: 'AICTE Official Portal',
      officialUrl: 'https://www.aicte-india.org/schemes/students-development-schemes',
      scope: 'central',
      state: null,
      type: 'scholarship',
      category: 'GENERAL',
      financialBenefit: 'Rs 50,000/yr',
      maxBenefitAmount: 50000,
      deadline: '2026-11-30',
      eligibilitySummary: 'Orphans and wards of armed forces personnel.',
      requiredDocuments: ['INCOME_CERTIFICATE', 'BONAFIDE_CERTIFICATE'],
      verifiedOfficialPortal: true,
      sourceType: 'curated_official_feed',
    };

    const added = schemeService.addDiscoveredSchemeToCatalog(candidate);
    expect(added.slug).toBe('aicte-swanath-2026');
    expect(schemeService.getSchemeByIdOrSlug('aicte-swanath-2026')?.name).toContain('Swanath');
    expect(schemeService.getPersistedDiscoveredSchemes().some((s) => s.slug === 'aicte-swanath-2026')).toBe(true);
  });
});
