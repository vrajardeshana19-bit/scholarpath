import React, { useState } from 'react';
import { PageHeader } from '../components/layout/PageHeader';
import { EmptyState } from '../components/common/EmptyState';
import { Card, CardContent, CardHeader, CardTitle } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Layers, AlertTriangle } from 'lucide-react';
import { workflowService, CompareResponse } from '../services/workflowService';

const DEFAULT_COMPARE_SLUGS = 'nsp-central-sector-ug,nsp-post-matric-sc,karnataka-ssp-post-matric';

export const ComparePage: React.FC = () => {
  const [slugsInput, setSlugsInput] = useState(DEFAULT_COMPARE_SLUGS);
  const [data, setData] = useState<CompareResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCompare = async (e: React.FormEvent) => {
    e.preventDefault();
    const slugs = slugsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (slugs.length < 2 || slugs.length > 3) {
      setError('Please enter 2 to 3 comma-separated scheme slugs.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await workflowService.compareSchemes(slugs);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to compare schemes');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Side-by-Side Scheme Comparison"
        subtitle="Compare benefit amounts, key rules, required documents, deadlines, and conflicts across 2 to 3 schemes."
      />

      <form onSubmit={(e) => void handleCompare(e)} className="flex flex-wrap gap-2">
        <label htmlFor="compare-slugs" className="sr-only">
          Scheme slugs to compare
        </label>
        <input
          id="compare-slugs"
          type="text"
          value={slugsInput}
          onChange={(e) => setSlugsInput(e.target.value)}
          placeholder="slug-1, slug-2, slug-3"
          className="flex-1 min-w-[260px] rounded-md border border-line bg-white px-3 py-2 text-sm"
        />
        <Button type="submit" size="md" variant="primary" disabled={loading}>
          {loading ? 'Comparing...' : 'Compare'}
        </Button>
      </form>

      {error && (
        <div role="alert" className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {!data ? (
        <EmptyState
          icon={<Layers className="w-6 h-6" />}
          title="Select 2 to 3 schemes to compare"
          description="Enter 2 or 3 scheme slugs above and click Compare to view aligned rules, documents, and conflicts."
        />
      ) : (
        <div className="space-y-6">
          {data.conflicts.some((c) => c.hasConflict) && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
                <AlertTriangle className="w-4 h-4" />
                Conflict Warnings
              </div>
              {data.conflicts
                .filter((c) => c.hasConflict)
                .map((c) => (
                  <p key={`${c.schemeA}-${c.schemeB}`} className="text-xs text-amber-900">
                    <strong>{c.schemeA}</strong> vs <strong>{c.schemeB}</strong>: {c.conflictReason}
                  </p>
                ))}
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-3">
            {data.schemes.map((scheme) => (
              <Card key={scheme.slug}>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2 text-xs text-muted">
                    <span>{scheme.trust.trustLevel} TRUST</span>
                    {scheme.isDemo && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-900">AY 2026–27</span>}
                  </div>
                  <CardTitle className="text-base">{scheme.title}</CardTitle>
                  <p className="text-xs text-muted">{scheme.offeringAuthority}</p>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div>
                    <span className="font-semibold text-ink">Benefit:</span>{' '}
                    {scheme.benefit.description ?? 'See official guidelines'}
                  </div>
                  <div>
                    <span className="font-semibold text-ink">Deadline:</span> {scheme.deadline ?? 'Check official portal'}
                  </div>
                  <div>
                    <span className="font-semibold text-ink">Key Rules ({scheme.keyRules.length}):</span>
                    <ul className="mt-1 list-disc pl-4 space-y-1 text-muted">
                      {scheme.keyRules.slice(0, 4).map((r) => (
                        <li key={r.key}>{r.label}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <span className="font-semibold text-ink">Required Documents:</span>
                    <p className="text-muted mt-0.5">
                      {scheme.requiredDocuments.map((d) => d.type.replace(/_/g, ' ')).join(', ') || 'None listed'}
                    </p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <p className="text-xs text-muted">
            Preliminary assessment. Final eligibility is determined by the respective authority.
          </p>
        </div>
      )}
    </div>
  );
};
