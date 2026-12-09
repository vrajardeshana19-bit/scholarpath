import React, { useEffect, useState } from 'react';
import { PageHeader } from '../components/layout/PageHeader';
import { EmptyState } from '../components/common/EmptyState';
import { Card, CardContent, CardHeader, CardTitle } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { ClipboardList, Copy, Check } from 'lucide-react';
import { workflowService, ApplicationItem, ApplicationStage } from '../services/workflowService';
import { schemeService } from '../services/schemeService';
import { Scheme } from '../types/scheme';

const STAGES: ApplicationStage[] = [
  'Submitted',
  'Institute verification',
  'District/State verification',
  'Sanction',
  'Payment',
];

export const ApplicationsPage: React.FC = () => {
  const [applications, setApplications] = useState<ApplicationItem[]>([]);
  const [catalogSchemes, setCatalogSchemes] = useState<Scheme[]>(() => schemeService.getAllSchemes());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedSlug, setSelectedSlug] = useState('');
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  const loadApps = async () => {
    setLoading(true);
    setError(null);
    try {
      const [appsRes, schemesRes] = await Promise.all([
        workflowService.getApplications(),
        schemeService.listSchemes(50).catch(() => null),
      ]);
      setApplications(appsRes.applications);
      const schemes = schemesRes?.schemes?.length ? schemesRes.schemes : schemeService.getAllSchemes();
      setCatalogSchemes(schemes);
      if (schemes.length > 0) {
        setSelectedSlug((prev) => prev || schemes[0].slug);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load applications');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadApps();
  }, []);

  const titleForSlug = (slug: string) =>
    catalogSchemes.find((s) => s.slug === slug)?.name || slug;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlug.trim()) return;
    setError(null);
    try {
      const created = await workflowService.updateApplication(selectedSlug.trim(), 'Submitted', 'Application logged');
      setApplications((prev) => [created, ...prev.filter((a) => a.schemeSlug !== created.schemeSlug)]);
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
    const schemeTitle = titleForSlug(slug);
    const msg = `Respected Sir/Madam, my scholarship application for ${schemeTitle} has been at the "${stage}" stage. Could you kindly share if any additional verification or document is pending from my end? Thank you.`;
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
        <label htmlFor="new-app-scheme" className="sr-only">
          Select scholarship to track
        </label>
        <select
          id="new-app-scheme"
          value={selectedSlug}
          onChange={(e) => setSelectedSlug(e.target.value)}
          className="flex-1 min-w-[240px] rounded-md border border-line bg-white px-3 py-2 text-sm min-h-[44px]"
        >
          {catalogSchemes.map((scheme) => (
            <option key={scheme.slug} value={scheme.slug}>
              {scheme.name} ({scheme.officialSource})
            </option>
          ))}
        </select>
        <Button type="submit" size="md" variant="primary" disabled={!selectedSlug}>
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
          description="Once you initiate an application on an official portal (NSP, SSP, etc.), select the scholarship above to track its progress."
        />
      ) : (
        <div className="space-y-4">
          {applications.map((app) => (
            <Card key={app.schemeSlug}>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <CardTitle className="text-base">{titleForSlug(app.schemeSlug)}</CardTitle>
                  <p className="text-xs text-muted mt-1">
                    Current stage: <strong>{app.stage}</strong> · {app.daysInStage} day(s) in stage
                    {app.isStuck ? ' · Exceeded expected window' : ''}
                  </p>
                </div>
                <select
                  aria-label={`Stage for ${titleForSlug(app.schemeSlug)}`}
                  value={app.stage}
                  onChange={(e) => void handleStageChange(app, e.target.value as ApplicationStage)}
                  className="rounded-md border border-line bg-white px-3 py-1.5 text-sm min-h-[40px]"
                >
                  {STAGES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                {app.notes && (
                  <p className="text-muted">
                    <strong className="text-ink">Latest note:</strong> {app.notes}
                  </p>
                )}

                {app.stage !== 'Payment' && (
                  <button
                    type="button"
                    onClick={() => copyStuckMessage(app.schemeSlug, app.stage)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-line px-3 py-1.5 text-xs font-medium hover:bg-paper-muted min-h-[36px]"
                  >
                    {copiedSlug === app.schemeSlug ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-green" />
                        Copied Follow-Up Message
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy Institute Follow-Up Template
                      </>
                    )}
                  </button>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
