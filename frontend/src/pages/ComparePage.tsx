import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader } from '../components/layout/PageHeader';
import { EmptyState } from '../components/common/EmptyState';
import { Card, CardContent, CardHeader, CardTitle } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Layers, AlertTriangle, Check } from 'lucide-react';
import { workflowService, CompareResponse } from '../services/workflowService';
import { schemeService } from '../services/schemeService';
import { Scheme } from '../types/scheme';

const DEFAULT_COMPARE_SLUGS = [
  'nsp-central-sector-ug',
  'nsp-post-matric-sc',
  'karnataka-ssp-post-matric',
];

export const ComparePage: React.FC = () => {
  const [catalogSchemes, setCatalogSchemes] = useState<Scheme[]>(() =>
    schemeService.getAllSchemes().filter((s) => !schemeService.getPersistedDiscoveredSchemes().some((d) => d.slug === s.slug))
  );
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>(DEFAULT_COMPARE_SLUGS);
  const [data, setData] = useState<CompareResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runCompare = useCallback(async (slugs: string[]) => {
    if (slugs.length < 2 || slugs.length > 3) {
      setError('Select 2 to 3 scholarships below to compare side by side.');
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
  }, []);

  useEffect(() => {
    schemeService
      .listSchemes(50)
      .then((res) => {
        if (res.schemes.length > 0) {
          setCatalogSchemes(res.schemes);
        }
      })
      .catch(() => {
        // fallback to already initialized verified schemes
      });
    void runCompare(DEFAULT_COMPARE_SLUGS);
  }, [runCompare]);

  const toggleScheme = (slug: string) => {
    setError(null);
    setSelectedSlugs((prev) => {
      if (prev.includes(slug)) {
        return prev.filter((item) => item !== slug);
      }
      if (prev.length >= 3) {
        setError('You can compare up to 3 scholarships at a time. Deselect one first.');
        return prev;
      }
      return [...prev, slug];
    });
  };

  const titleForSlug = (slug: string) =>
    catalogSchemes.find((s) => s.slug === slug)?.name || slug;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Side-by-Side Scheme Comparison"
        subtitle="Select 2 to 3 verified scholarships below to compare benefit amounts, key rules, required documents, deadlines, and conflicts."
        action={
          <Button
            type="button"
            size="sm"
            variant="primary"
            disabled={loading || selectedSlugs.length < 2}
            onClick={() => void runCompare(selectedSlugs)}
          >
            {loading ? 'Comparing...' : `Compare Selected (${selectedSlugs.length})`}
          </Button>
        }
      />

      {/* Verified Scholarship Selector (Zero Raw Slugs) */}
      <Card padding="sm" className="bg-paper-surface">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-ink">
              Choose 2–3 Verified Scholarships ({selectedSlugs.length}/3 selected)
            </span>
            <Button
              type="button"
              size="sm"
              variant="gold"
              disabled={loading || selectedSlugs.length < 2}
              onClick={() => void runCompare(selectedSlugs)}
            >
              {loading ? 'Comparing...' : 'Update Comparison'}
            </Button>
          </div>

          <div className="flex flex-wrap gap-2">
            {catalogSchemes.map((scheme) => {
              const isSelected = selectedSlugs.includes(scheme.slug);
              return (
                <button
                  key={scheme.slug}
                  type="button"
                  onClick={() => toggleScheme(scheme.slug)}
                  aria-pressed={isSelected}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors min-h-[36px] text-left ${
                    isSelected
                      ? 'bg-ink text-paper border-ink'
                      : 'bg-paper text-muted border-line hover:text-ink hover:border-ink/40'
                  }`}
                >
                  {isSelected && <Check className="w-3.5 h-3.5 text-gold shrink-0" />}
                  <span className="truncate max-w-[260px]">{scheme.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {error && (
        <div role="alert" className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {!data ? (
        <EmptyState
          icon={<Layers className="w-6 h-6" />}
          title="Select 2 to 3 scholarships to compare"
          description="Pick 2 or 3 scholarships above and click Compare Selected to inspect aligned rules, documents, and stacking conflicts."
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
                    <strong>{titleForSlug(c.schemeA)}</strong> vs <strong>{titleForSlug(c.schemeB)}</strong>: {c.conflictReason}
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
