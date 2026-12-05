import React, { useEffect, useState } from 'react';
import { PageHeader } from '../components/layout/PageHeader';
import { EmptyState } from '../components/common/EmptyState';
import { Card, CardContent, CardHeader, CardTitle } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { ClipboardList, Copy, Check } from 'lucide-react';
import { workflowService, ApplicationItem, ApplicationStage } from '../services/workflowService';

const STAGES: ApplicationStage[] = [
  'Submitted',
  'Institute verification',
  'District/State verification',
  'Sanction',
  'Payment'
];

export const ApplicationsPage: React.FC = () => {
  const [applications, setApplications] = useState<ApplicationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newSlug, setNewSlug] = useState('');
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  const loadApps = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await workflowService.getApplications();
      setApplications(res.applications);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load applications');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadApps();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSlug.trim()) return;
    setError(null);
    try {
      const created = await workflowService.updateApplication(newSlug.trim(), 'Submitted', 'Application logged');
      setApplications((prev) => [created, ...prev.filter((a) => a.schemeSlug !== created.schemeSlug)]);
      setNewSlug('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add application');
    }
  };

  const handleStageChange = async (app: ApplicationItem, nextStage: ApplicationStage) => {
    setError(null);
    const currentIdx = STAGES.indexOf(app.stage);
    const nextIdx = STAGES.indexOf(nextStage);
    let notes: string | undefined;
    if (nextIdx < currentIdx) {
      notes = window.prompt('Moving backward requires a brief note (e.g., returned for correction):') ?? '';
      if (!notes.trim()) return;
    }
    try {
      const updated = await workflowService.updateApplication(app.schemeSlug, nextStage, notes);
      setApplications((prev) => prev.map((a) => (a.schemeSlug === updated.schemeSlug ? updated : a)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update stage');
    }
  };

  const copyStuckMessage = (slug: string, stage: string) => {
    const msg = `Respected Sir/Madam, my scholarship application for ${slug} has been at the "${stage}" stage. Could you kindly share if any additional verification or document is pending from my end? Thank you.`;
    void navigator.clipboard?.writeText(msg);
    setCopiedSlug(slug);
    setTimeout(() => setCopiedSlug(null), 2000);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Application Stage Tracker"
        subtitle="Track applications through Submitted → Institute verification → District/State verification → Sanction → Payment."
      />

      <form onSubmit={(e) => void handleAdd(e)} className="flex flex-wrap gap-2">
        <label htmlFor="new-app-slug" className="sr-only">
          Scheme slug
        </label>
        <input
          id="new-app-slug"
          type="text"
          value={newSlug}
          onChange={(e) => setNewSlug(e.target.value)}
          placeholder="Enter scheme slug (e.g. karnataka-ssp-post-matric)"
          className="flex-1 min-w-[240px] rounded-md border border-line bg-white px-3 py-2 text-sm"
        />
        <Button type="submit" size="md" variant="primary">
          Track Application
        </Button>
      </form>

      {error && (
        <div role="alert" className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-muted">Loading applications...</div>
      ) : applications.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="w-6 h-6" />}
          title="No active tracked applications"
          description="Once you initiate an application on an official portal (NSP, SSP, etc.), log its scheme slug above to track stages."
        />
      ) : (
        <div className="space-y-4">
          {applications.map((app) => (
            <Card key={app.schemeSlug}>
              <CardHeader className="flex flex-row items-center justify-between gap-4">
                <div>
                  <CardTitle className="text-base">{app.schemeSlug}</CardTitle>
                  <p className="text-xs text-muted mt-1">
                    Current stage: <strong>{app.stage}</strong> · {app.daysInStage} day(s) in stage
                    {app.isStuck ? ' · Exceeded expected window' : ''}
                  </p>
                </div>
                <select
                  aria-label={`Stage for ${app.schemeSlug}`}
                  value={app.stage}
                  onChange={(e) => void handleStageChange(app, e.target.value as ApplicationStage)}
                  className="rounded-md border border-line bg-white px-3 py-1.5 text-sm"
                >
                  {STAGES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  {STAGES.map((s, idx) => {
                    const active = STAGES.indexOf(app.stage) >= idx;
                    return (
                      <span
                        key={s}
                        className={`rounded px-2 py-1 text-xs font-medium ${
                          active ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {idx + 1}. {s}
                      </span>
                    );
                  })}
                </div>
                <div className="rounded-md border border-line bg-slate-50 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-ink">What if it is stuck?</span>
                    <button
                      type="button"
                      onClick={() => copyStuckMessage(app.schemeSlug, app.stage)}
                      className="inline-flex items-center gap-1 rounded border border-line bg-white px-2 py-1 text-xs hover:bg-slate-100"
                    >
                      {copiedSlug === app.schemeSlug ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedSlug === app.schemeSlug ? 'Copied' : 'Copy polite follow-up'}
                    </button>
                  </div>
                  <p className="text-muted mt-1">
                    Contact your institute nodal officer or portal helpdesk with your application ID if there is no movement.
                  </p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
