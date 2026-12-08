import { apiClient } from './apiClient';

export type SavedStatus =
  | 'Interested'
  | 'Preparing'
  | 'Applied'
  | 'Submitted'
  | 'Awaiting result'
  | 'Completed';

export interface SavedSchemeItem {
  id: string;
  schemeSlug: string;
  note: string | null;
  status: SavedStatus;
  createdAt: string;
  updatedAt: string;
}

export type ApplicationStage =
  | 'Submitted'
  | 'Institute verification'
  | 'District/State verification'
  | 'Sanction'
  | 'Payment';

export interface ApplicationItem {
  id: string;
  schemeSlug: string;
  stage: ApplicationStage;
  notes: string | null;
  stageHistory: Array<{ stage: ApplicationStage; notes: string | null; changedAt: string }>;
  stageEnteredAt: string;
  daysInStage: number;
  isStuck: boolean | null;
  updatedAt: string;
}

export interface PlanTask {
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

export interface PlanResponse {
  generatedOn: string;
  plans: Array<{
    schemeSlug: string;
    schemeTitle: string;
    deadline: string | null;
    startBy: string | null;
    infeasible: boolean;
    urgency: 'red' | 'amber' | 'green' | 'unknown';
  }>;
  tasks: PlanTask[];
}

export interface CompareResponse {
  schemes: Array<{
    slug: string;
    title: string;
    offeringAuthority: string;
    authorityType: string;
    schemeType: string;
    benefit: { amountPerYear: number | null; description: string | null };
    keyRules: Array<{ key: string; label: string; isRequired: boolean; clauseRef: string | null }>;
    requiredDocuments: Array<{ type: string; estimatedIssuanceDays: number | null }>;
    deadline: string | null;
    trust: { trustLevel: string; freshnessDays: number; bannerMessage: string };
    isDemo: boolean;
  }>;
  conflicts: Array<{
    schemeA: string;
    schemeB: string;
    hasConflict: boolean;
    status: string;
    conflictReason?: string;
  }>;
}

export interface QuickCheckPayload {
  state: string;
  educationLevel: string;
  course: string;
  category: string;
  annualIncome: number;
  gender?: string;
}

export interface QuickCheckResponse {
  count: number;
  top3: Array<{
    slug: string;
    title: string;
    state: string;
    financialBenefit: number | null;
    benefitDescription: string | null;
    offeringAuthority: string;
    deadline: string | null;
    isDemo: boolean;
  }>;
  assumptions: string[];
}

export interface PreflightResponse {
  schemeSlug: string;
  overallStatus: 'READY' | 'FIX_FIRST' | 'VERIFY_FIRST';
  issues: Array<{ field: string; severity: string; issue: string; remedy: string }>;
  disclaimer: string;
}

export interface ConflictsResponse {
  pairs: Array<{
    schemeA: string;
    schemeB: string;
    hasConflict: boolean;
    status: string;
    conflictReason?: string;
  }>;
  bestStack: {
    selectedSchemeIds: string[];
    rejectedSchemeIds: string[];
    stackingNotes: string[];
    stackingBasis: 'amount' | 'count';
    totalFinancialBenefit: number | null;
  };
}

const SAVED_STORAGE_KEY = 'scholarpath_saved_schemes_v1';
const APPS_STORAGE_KEY = 'scholarpath_applications_v1';

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export const workflowService = {
  async quickCheck(payload: QuickCheckPayload): Promise<QuickCheckResponse> {
    return apiClient.post<QuickCheckResponse>('/quick-check', payload);
  },

  async getSaved(): Promise<{ saved: SavedSchemeItem[]; isDemoFallback: boolean }> {
    try {
      const res = await apiClient.get<{ saved: SavedSchemeItem[] }>('/saved');
      writeLocal(SAVED_STORAGE_KEY, res.saved);
      return { saved: res.saved, isDemoFallback: false };
    } catch {
      return { saved: readLocal<SavedSchemeItem[]>(SAVED_STORAGE_KEY, []), isDemoFallback: true };
    }
  },

  async listSaved(): Promise<{ saved: SavedSchemeItem[]; isDemoFallback: boolean }> {
    return this.getSaved();
  },

  async saveScheme(slug: string, note?: string | null, status: SavedStatus = 'Interested'): Promise<SavedSchemeItem> {
    try {
      const res = await apiClient.post<{ saved: SavedSchemeItem }>('/saved', { slug, note, status });
      return res.saved;
    } catch {
      const list = readLocal<SavedSchemeItem[]>(SAVED_STORAGE_KEY, []);
      const now = new Date().toISOString();
      const idx = list.findIndex((i) => i.schemeSlug === slug);
      const item: SavedSchemeItem = {
        id: idx >= 0 ? list[idx].id : `local-${Date.now()}`,
        schemeSlug: slug,
        note: note ?? (idx >= 0 ? list[idx].note : null),
        status,
        createdAt: idx >= 0 ? list[idx].createdAt : now,
        updatedAt: now
      };
      if (idx >= 0) list[idx] = item;
      else list.unshift(item);
      writeLocal(SAVED_STORAGE_KEY, list);
      return item;
    }
  },

  async removeSaved(slug: string): Promise<void> {
    try {
      await apiClient.delete(`/saved/${encodeURIComponent(slug)}`);
    } catch {
      const list = readLocal<SavedSchemeItem[]>(SAVED_STORAGE_KEY, []).filter((i) => i.schemeSlug !== slug);
      writeLocal(SAVED_STORAGE_KEY, list);
    }
  },

  async unsaveScheme(slug: string): Promise<void> {
    return this.removeSaved(slug);
  },

  async getApplications(): Promise<{ applications: ApplicationItem[]; isDemoFallback: boolean }> {
    try {
      const res = await apiClient.get<{ applications: ApplicationItem[] }>('/applications');
      writeLocal(APPS_STORAGE_KEY, res.applications);
      return { applications: res.applications, isDemoFallback: false };
    } catch {
      return { applications: readLocal<ApplicationItem[]>(APPS_STORAGE_KEY, []), isDemoFallback: true };
    }
  },

  async updateApplication(slug: string, stage: ApplicationStage, notes?: string): Promise<ApplicationItem> {
    try {
      const res = await apiClient.put<{ application: ApplicationItem }>(`/applications/${encodeURIComponent(slug)}`, {
        stage,
        notes
      });
      return res.application;
    } catch {
      const list = readLocal<ApplicationItem[]>(APPS_STORAGE_KEY, []);
      const now = new Date().toISOString();
      const idx = list.findIndex((a) => a.schemeSlug === slug);
      const existing = idx >= 0 ? list[idx] : null;
      const item: ApplicationItem = {
        id: existing?.id ?? `local-app-${Date.now()}`,
        schemeSlug: slug,
        stage,
        notes: notes ?? existing?.notes ?? null,
        stageHistory: [...(existing?.stageHistory ?? []), { stage, notes: notes ?? null, changedAt: now }],
        stageEnteredAt: !existing || existing.stage !== stage ? now : existing.stageEnteredAt,
        daysInStage: 0,
        isStuck: null,
        updatedAt: now
      };
      if (idx >= 0) list[idx] = item;
      else list.unshift(item);
      writeLocal(APPS_STORAGE_KEY, list);
      return item;
    }
  },

  async getPlan(): Promise<PlanResponse> {
    return apiClient.get<PlanResponse>('/plan');
  },

  async compareSchemes(slugs: string[]): Promise<CompareResponse> {
    return apiClient.get<CompareResponse>('/compare', { slugs: slugs.join(',') });
  },

  async runPreflight(slug: string, answers: Record<string, 'yes' | 'no' | 'unsure'>): Promise<PreflightResponse> {
    return apiClient.post<PreflightResponse>(`/preflight/${encodeURIComponent(slug)}`, { answers });
  },

  async checkConflicts(slugs: string[]): Promise<ConflictsResponse> {
    return apiClient.get<ConflictsResponse>('/conflicts', { slugs: slugs.join(',') });
  }
};
