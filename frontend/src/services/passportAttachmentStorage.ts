import { ScannedAttachment } from '../types/passport';

export const MAX_SCAN_FILE_BYTES = 2 * 1024 * 1024; // 2 MB
export const ALLOWED_SCAN_MIME_TYPES = new Set<string>([
  'application/pdf',
  'image/jpeg',
  'image/png',
]);

function getAttachmentStorageKey(userId?: string): string {
  return `scholarpath_passport_scans_${userId || 'guest'}`;
}

/**
 * Validates file type (PDF, JPG, PNG) and maximum size (2 MB) before local preview storage.
 */
export function validateScanFile(file: { type: string; size: number; name?: string }): {
  valid: boolean;
  error?: string;
} {
  const mime = (file.type || '').toLowerCase().trim();
  const ext = (file.name || '').toLowerCase();
  const allowedByExt = ext.endsWith('.pdf') || ext.endsWith('.jpg') || ext.endsWith('.jpeg') || ext.endsWith('.png');

  if (!ALLOWED_SCAN_MIME_TYPES.has(mime) && !allowedByExt) {
    return {
      valid: false,
      error: 'Unsupported file format. Please upload a PDF, JPG, or PNG file.',
    };
  }

  if (file.size > MAX_SCAN_FILE_BYTES) {
    return {
      valid: false,
      error: 'File exceeds the 2 MB limit. Please upload a compressed scan under 2 MB.',
    };
  }

  return { valid: true };
}

/**
 * Loads all locally stored scanned document attachments for a user.
 * Stored strictly in localStorage so PUT /api/v1/profile stays lightweight.
 */
export function getAllScannedAttachments(userId?: string): Record<string, ScannedAttachment> {
  try {
    const raw = localStorage.getItem(getAttachmentStorageKey(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, ScannedAttachment>;
    }
    return {};
  } catch {
    return {};
  }
}

export function getScannedAttachment(docId: string, userId?: string): ScannedAttachment | null {
  const all = getAllScannedAttachments(userId);
  return all[docId] ?? null;
}

export function saveScannedAttachment(
  docId: string,
  attachment: ScannedAttachment,
  userId?: string
): Record<string, ScannedAttachment> {
  const all = getAllScannedAttachments(userId);
  const updated: Record<string, ScannedAttachment> = {
    ...all,
    [docId]: attachment,
  };
  try {
    localStorage.setItem(getAttachmentStorageKey(userId), JSON.stringify(updated));
  } catch {
    // Fallback without data URL if localStorage quota is tight
    const metadataOnly: ScannedAttachment = {
      fileName: attachment.fileName,
      mimeType: attachment.mimeType,
      sizeBytes: attachment.sizeBytes,
      uploadedAt: attachment.uploadedAt,
    };
    updated[docId] = metadataOnly;
    try {
      localStorage.setItem(getAttachmentStorageKey(userId), JSON.stringify(updated));
    } catch {
      // ignore quota failure
    }
  }
  return updated;
}

export function removeScannedAttachment(
  docId: string,
  userId?: string
): Record<string, ScannedAttachment> {
  const all = getAllScannedAttachments(userId);
  const updated = { ...all };
  delete updated[docId];
  try {
    localStorage.setItem(getAttachmentStorageKey(userId), JSON.stringify(updated));
  } catch {
    // ignore storage errors
  }
  return updated;
}
