import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  Sparkles,
  CheckCircle2,
  Plus,
  Check,
  ShieldCheck,
  Calendar,
  Clock,
  Sliders,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  RefreshCw,
  ExternalLink
} from 'lucide-react';
import { PageHeader } from '../components/layout/PageHeader';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { EmptyState } from '../components/common/EmptyState';
import { Input } from '../components/common/Input';
import { useProfile } from '../contexts/ProfileContext';
import { schemeService } from '../services/schemeService';
import { workflowService, PlanResponse } from '../services/workflowService';
import { Scheme } from '../types/scheme';
import {
  PLANNER_CERTIFICATES,
  PlannerFilterKey,
  calculateDeadlineTimeline,
  diffDaysIso,
  rollCycleDateIfPast,
  filterPlannerSchemes,
  getOwnedCertKeysFromPassport,
  getPlannerMatchBadge,
  getRecommendationCandidateSlugs,
  getVerifiedPortalBadge,
  PlannerUrgencyStatus
} from '../services/smartPlanner';

const URGENCY_BADGE_STYLES: Record<PlannerUrgencyStatus, string> = {
  'On Track': 'bg-green-surface text-green border-green/30',
  'Start This Week': 'bg-gold-surface text-ink border-gold/40',
  Urgent: 'bg-amber-100 text-amber-900 border-amber-300',
  'Next Cycle Prep': 'bg-paper-muted text-ink border-line',
};

const MATCH_BADGE_STYLES = {
  eligible: 'bg-green-surface text-green border-green/30',
  nearly: 'bg-gold-surface text-ink border-gold/40',
  open: 'bg-paper-muted text-muted border-line',
};

export const PlanPage: React.FC = () => {
  const { profile, matches, isProfileComplete } = useProfile();
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  // Full verified catalog (always initialized with local verified schemes, then hydrated with all 13+ from backend)
  const [catalogSchemes, setCatalogSchemes] = useState<Scheme[]>(() => schemeService.getAllSchemes());
  const [isLoadingCatalog, setIsLoadingCatalog] = useState(true);

  // Search & filter pills
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<PlannerFilterKey>('ALL');

  // Selected schemes in the Action Plan + backend saved status
  const [selectedSlugs, setSelectedSlugs] = useState<Set<string>>(new Set());
  const [savedSlugs, setSavedSlugs] = useState<Set<string>>(new Set());
  const [hasInitializedSelection, setHasInitializedSelection] = useState(false);
  const [togglingSlug, setTogglingSlug] = useState<string | null>(null);
  const [isAutoSelecting, setIsAutoSelecting] = useState(false);

  // Collapsible certificate & buffer drawer
  const [isAdjustOpen, setIsAdjustOpen] = useState(false);
  const [ownedCerts, setOwnedCerts] = useState<Set<string>>(() =>
    getOwnedCertKeysFromPassport(profile.documents)
  );
  const [bufferDays, setBufferDays] = useState<number>(5);

  // Conflict check for currently selected schemes
  const [conflictWarnings, setConflictWarnings] = useState<string[]>([]);

  // Backend procurement plan & completed tasks
  const [backendPlan, setBackendPlan] = useState<PlanResponse | null>(null);
  const [completedTasks, setCompletedTasks] = useState<Record<string, boolean>>({});
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const loadBackendPlanAndSaved = async () => {
    try {
      const [savedRes, planRes] = await Promise.all([
        workflowService.listSaved(),
        workflowService.getPlan(),
      ]);
      const serverSavedSet = new Set(savedRes.saved.map((item) => item.schemeSlug));
      setSavedSlugs(serverSavedSet);
      setBackendPlan(planRes);
      return serverSavedSet;
    } catch {
      return new Set<string>();
    }
  };

  // Load full verified scheme catalog + saved schemes on mount
  useEffect(() => {
    let mounted = true;
    async function init() {
      setIsLoadingCatalog(true);
      try {
        const [schemesRes, serverSavedSet] = await Promise.all([
          schemeService.listSchemes(50).catch(() => null),
          loadBackendPlanAndSaved(),
        ]);
        if (!mounted) return;

        const customDiscovered = schemeService.getPersistedDiscoveredSchemes();
        const loadedSchemes = schemesRes?.schemes?.length
          ? schemesRes.schemes
          : schemeService.getAllSchemes();
        const bySlug = new Map<string, Scheme>();
        for (const s of [...loadedSchemes, ...customDiscovered]) {
          bySlug.set(s.slug, s);
        }
        const mergedCatalog = Array.from(bySlug.values());
        setCatalogSchemes(mergedCatalog);

        if (serverSavedSet.size > 0) {
          setSelectedSlugs(serverSavedSet);
          setHasInitializedSelection(true);
        }
      } finally {
        if (mounted) setIsLoadingCatalog(false);
      }
    }
    void init();
    return () => {
      mounted = false;
    };
  }, []);

  // Auto-preselect top conflict-free matches on first load if user has no saved schemes yet
  useEffect(() => {
    if (hasInitializedSelection || catalogSchemes.length === 0) return;
    if (savedSlugs.size > 0) {
      setSelectedSlugs(savedSlugs);
      setHasInitializedSelection(true);
      return;
    }

    const candidates = getRecommendationCandidateSlugs(catalogSchemes, matches);
    if (candidates.length === 0) return;

    let cancelled = false;
    const preselect = async () => {
      try {
        if (candidates.length >= 2) {
          const res = await workflowService.checkConflicts(candidates);
          const best = res.bestStack?.selectedSchemeIds ?? [];
          if (!cancelled) {
            setSelectedSlugs(new Set(best.length > 0 ? best : candidates.slice(0, 3)));
            setHasInitializedSelection(true);
          }
          return;
        }
      } catch {
        // Fallback if conflicts API is unavailable
      }
      if (!cancelled) {
        setSelectedSlugs(new Set(candidates.slice(0, 3)));
        setHasInitializedSelection(true);
      }
    };
    void preselect();

    return () => {
      cancelled = true;
    };
  }, [catalogSchemes, matches, savedSlugs, hasInitializedSelection]);

  // Keep owned certificates synced with Certificate Passport
  useEffect(() => {
    setOwnedCerts(getOwnedCertKeysFromPassport(profile.documents));
  }, [profile.documents]);

  const selectedSchemes = useMemo(
    () => catalogSchemes.filter((s) => selectedSlugs.has(s.slug)),
    [catalogSchemes, selectedSlugs]
  );

  // Live conflict check whenever 2+ schemes are selected
  useEffect(() => {
    const slugs = Array.from(selectedSlugs);
    if (slugs.length < 2) {
      setConflictWarnings([]);
      return;
    }

    let cancelled = false;
    workflowService
      .checkConflicts(slugs)
      .then((res) => {
        if (cancelled) return;
        const warnings = (res.pairs || [])
          .filter((p) => p.hasConflict)
          .map((p) => `${p.schemeA} vs ${p.schemeB}: ${p.conflictReason || 'Cannot be combined.'}`);
        setConflictWarnings(warnings);
      })
      .catch(() => {
        if (!cancelled) setConflictWarnings([]);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedSlugs]);

  const filteredSchemes = useMemo(
    () => filterPlannerSchemes(catalogSchemes, matches, searchQuery, activeFilter),
    [catalogSchemes, matches, searchQuery, activeFilter]
  );

  const timeline = useMemo(
    () =>
      calculateDeadlineTimeline({
        schemes: selectedSchemes,
        ownedCertificates: ownedCerts,
        bufferDays,
        todayIso,
      }),
    [selectedSchemes, ownedCerts, bufferDays, todayIso]
  );

  const handleToggleScheme = async (slug: string) => {
    setTogglingSlug(slug);
    setStatusNotice(null);
    const isCurrentlySelected = selectedSlugs.has(slug);

    // Optimistic selection update
    setSelectedSlugs((prev) => {
      const next = new Set(prev);
      if (isCurrentlySelected) next.delete(slug);
      else next.add(slug);
      return next;
    });

    try {
      if (isCurrentlySelected) {
        if (savedSlugs.has(slug)) {
          await workflowService.unsaveScheme(slug);
          setSavedSlugs((prev) => {
            const next = new Set(prev);
            next.delete(slug);
            return next;
          });
        }
      } else {
        await workflowService.saveScheme(slug, 'Added to Action Plan', 'Preparing');
        setSavedSlugs((prev) => new Set(prev).add(slug));
      }
      const planRes = await workflowService.getPlan();
      setBackendPlan(planRes);
    } catch {
      // Selection still works locally in timeline even if offline
    } finally {
      setTogglingSlug(null);
    }
  };

  const handleAutoSelectBest = async () => {
    setIsAutoSelecting(true);
    setStatusNotice(null);
    try {
      const candidates = getRecommendationCandidateSlugs(catalogSchemes, matches);
      let bestSlugs = candidates.slice(0, 3);
      if (candidates.length >= 2) {
        const res = await workflowService.checkConflicts(candidates);
        if (res.bestStack?.selectedSchemeIds?.length) {
          bestSlugs = res.bestStack.selectedSchemeIds;
        }
      }

      setSelectedSlugs(new Set(bestSlugs));
      for (const slug of bestSlugs) {
        await workflowService.saveScheme(slug, 'Auto-selected best conflict-free match', 'Preparing');
      }
      await loadBackendPlanAndSaved();
      setStatusNotice(
        `Auto-selected and saved ${bestSlugs.length} conflict-free scholarship${bestSlugs.length === 1 ? '' : 's'} maximizing your legal combined benefit.`
      );
    } finally {
      setIsAutoSelecting(false);
    }
  };

  const toggleCert = (key: string) => {
    setOwnedCerts((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleTask = (taskId: string) => {
    setCompletedTasks((prev) => ({ ...prev, [taskId]: !prev[taskId] }));
  };

  const filterPills: Array<{ key: PlannerFilterKey; label: string }> = [
    { key: 'ALL', label: `All Verified (${catalogSchemes.length})` },
    { key: 'ELIGIBLE_FOR_ME', label: 'Eligible for Me' },
    { key: 'CENTRAL_NSP', label: 'Central / NSP' },
    { key: 'KARNATAKA_SSP', label: 'Karnataka SSP' },
    { key: 'AICTE_TECH', label: 'AICTE / Technical' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Action Plan & Deadline Timeline"
        subtitle={`Explore ${catalogSchemes.length} verified schemes, build your conflict-free portfolio, and follow a reverse certificate timeline.`}
        action={
          <Button
            size="sm"
            variant="gold"
            isLoading={isAutoSelecting}
            onClick={() => void handleAutoSelectBest()}
            leftIcon={<Sparkles className="w-3.5 h-3.5" />}
          >
            Auto-Select Best Conflict-Free Match
          </Button>
        }
      />

      {!isProfileComplete && (
        <Card variant="accent-gold">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-ink">
                Complete your 30-second Student Profile to unlock personalized scholarship matches
              </p>
              <p className="text-[11px] text-muted">
                You can browse all verified schemes below, or complete your profile so matches and document timelines tailor to you.
              </p>
            </div>
            <Link to="/wizard" className="shrink-0">
              <Button size="sm" variant="primary">
                Complete Student Profile
              </Button>
            </Link>
          </div>
        </Card>
      )}

      {statusNotice && (
        <div
          role="status"
          className="p-3 rounded-lg bg-green-surface border border-green/30 text-xs text-green font-semibold flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusNotice}</span>
        </div>
      )}

      {/* 1. Top Search & Filter Bar */}
      <Card padding="sm" className="bg-paper-surface">
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="flex-1">
              <Input
                placeholder="Search verified & registered scholarships by name, ministry, state, or benefit..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                leftIcon={<Search className="w-4 h-4" />}
              />
            </div>
            {searchQuery && (
              <Button
                size="md"
                variant="outline"
                onClick={() => setSearchQuery('')}
              >
                Clear
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {filterPills.map((pill) => {
              const active = activeFilter === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setActiveFilter(pill.key)}
                  aria-pressed={active}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors min-h-[36px] ${
                    active
                      ? 'bg-ink text-paper border-ink'
                      : 'bg-paper text-muted border-line hover:text-ink hover:border-ink/40'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {/* Main Split Workspace: Left = Searchable Catalog, Right = Visual Action Plan & Reverse Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Verified Scholarship Selector */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between text-xs text-muted px-1">
            <span>
              Showing <strong className="text-ink">{filteredSchemes.length}</strong> of{' '}
              <strong className="text-ink">{catalogSchemes.length}</strong> verified portal schemes
            </span>
            {isLoadingCatalog && <span className="animate-pulse">Syncing latest catalog...</span>}
          </div>

          {filteredSchemes.length === 0 ? (
            <Card className="text-center py-8">
              <p className="text-sm font-bold text-ink">No matching schemes found</p>
              <p className="text-xs text-muted mt-1 mb-3">
                Try clearing your search or switching back to All Verified.
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setSearchQuery('');
                  setActiveFilter('ALL');
                }}
              >
                Show All Verified ({catalogSchemes.length})
              </Button>
            </Card>
          ) : (
            <div className="space-y-3">
              {filteredSchemes.map((scheme) => {
                const isSelected = selectedSlugs.has(scheme.slug);
                const portalBadge = getVerifiedPortalBadge(scheme);
                const matchBadge = getPlannerMatchBadge(scheme, matches);
                const rolled = scheme.deadlineDate ? rollCycleDateIfPast(scheme.deadlineDate, todayIso) : null;
                const daysLeft = rolled ? diffDaysIso(rolled.effectiveDate, todayIso) : null;

                return (
                  <Card
                    key={scheme.slug}
                    padding="sm"
                    className={`transition-colors ${
                      isSelected ? 'border-ink bg-paper-surface shadow-subtle' : 'bg-paper-surface'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1.5 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-paper-muted border border-line text-[10px] font-bold text-ink">
                            <ShieldCheck className="w-3 h-3 text-green" />
                            {portalBadge}
                          </span>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                              MATCH_BADGE_STYLES[matchBadge.tone]
                            }`}
                          >
                            {matchBadge.label}
                          </span>
                        </div>

                        <Link
                          to={`/schemes/${scheme.slug}`}
                          className="text-sm font-bold text-ink hover:underline block leading-snug"
                        >
                          {scheme.name}
                        </Link>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                          <span className="font-semibold text-green">
                            ₹{(scheme.maxBenefitAmount || 0).toLocaleString('en-IN')}/yr
                          </span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            <span>
                              {rolled
                                ? rolled.rolledForward
                                  ? `${rolled.effectiveDate} (Next cycle ref)`
                                  : `${rolled.effectiveDate}${daysLeft !== null ? ` (${daysLeft}d left)` : ''}`
                                : 'Check portal'}
                            </span>
                          </span>
                        </div>
                      </div>

                      <div className="shrink-0 flex items-center gap-2">
                        <Button
                          size="sm"
                          variant={isSelected ? 'primary' : 'outline'}
                          disabled={togglingSlug === scheme.slug}
                          onClick={() => void handleToggleScheme(scheme.slug)}
                          aria-pressed={isSelected}
                          leftIcon={
                            isSelected ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : (
                              <Plus className="w-3.5 h-3.5" />
                            )
                          }
                        >
                          {isSelected ? 'In Plan ✓' : '+ Add to Plan'}
                        </Button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Column: Visual Action Plan & Reverse Timeline */}
        <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-20">
          <Card variant="accent-gold">
            <CardHeader>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <CardTitle className="text-base">Action Plan & Deadline Summary</CardTitle>
                  <CardDescription>
                    Reverse-scheduled dates based on your selected scholarships and Passport documents.
                  </CardDescription>
                </div>
                {selectedSchemes.length > 0 && (
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${
                      URGENCY_BADGE_STYLES[timeline.urgencyStatus]
                    }`}
                  >
                    {timeline.urgencyStatus}
                  </span>
                )}
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              {selectedSchemes.length === 0 ? (
                <EmptyState
                  icon={<Calendar className="w-6 h-6" />}
                  title="Select scholarships to build your plan"
                  description="Click '+ Add to Plan' on any verified scholarship or use 'Auto-Select Best Conflict-Free Match'."
                />
              ) : (
                <>
                  {/* Summary Metric Strip */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="p-3 rounded-md bg-paper-surface border border-line">
                      <div className="text-[10px] uppercase font-bold text-muted">Selected Schemes</div>
                      <div className="text-lg font-extrabold text-ink mt-0.5">
                        {selectedSchemes.length}
                      </div>
                    </div>

                    <div className="p-3 rounded-md bg-green-surface border border-green/30">
                      <div className="text-[10px] uppercase font-bold text-green">Total Benefit</div>
                      <div className="text-lg font-extrabold text-green mt-0.5">
                        ₹{timeline.estimatedTotalBenefit.toLocaleString('en-IN')}
                      </div>
                    </div>

                    <div className="p-3 rounded-md bg-paper-surface border border-line">
                      <div className="text-[10px] uppercase font-bold text-muted">
                        {timeline.isNextCycleReference ? 'Next Cycle Reference' : 'Earliest Deadline'}
                      </div>
                      <div className="text-sm font-bold text-ink mt-0.5 font-mono">
                        {timeline.targetDeadline ?? '—'}
                      </div>
                    </div>

                    <div className="p-3 rounded-md bg-paper-surface border border-line">
                      <div className="text-[10px] uppercase font-bold text-muted">Start Preparing By</div>
                      <div className="text-sm font-bold text-green mt-0.5 font-mono">
                        {timeline.recommendedStartDate ?? '—'}
                      </div>
                    </div>
                  </div>

                  {/* Conflict Warning Banner */}
                  {conflictWarnings.length > 0 && (
                    <div
                      role="alert"
                      className="p-3 rounded-md bg-amber-50 border border-amber-300 text-xs text-amber-900 space-y-1"
                    >
                      <div className="flex items-center gap-1.5 font-bold">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>Scheme Stacking Conflict Detected</span>
                      </div>
                      {conflictWarnings.map((msg, idx) => (
                        <p key={idx} className="text-[11px] leading-snug">
                          • {msg}
                        </p>
                      ))}
                    </div>
                  )}

                  {/* Collapsible Adjust Certificates & Buffer Drawer */}
                  <div className="rounded-md border border-line bg-paper-surface overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setIsAdjustOpen((prev) => !prev)}
                      aria-expanded={isAdjustOpen}
                      className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-bold text-ink hover:bg-paper-muted/60 transition-colors"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Sliders className="w-3.5 h-3.5 text-muted" />
                        <span>
                          Adjust My Certificates & Buffer ({timeline.neededCertificates.length} needed · {bufferDays}d buffer)
                        </span>
                      </span>
                      {isAdjustOpen ? (
                        <ChevronUp className="w-4 h-4 text-muted" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-muted" />
                      )}
                    </button>

                    {isAdjustOpen && (
                      <div className="p-3.5 border-t border-line space-y-3 bg-paper">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-ink">Certificates Already Held:</span>
                          <button
                            type="button"
                            onClick={() => setOwnedCerts(getOwnedCertKeysFromPassport(profile.documents))}
                            className="inline-flex items-center gap-1 text-ink font-semibold underline hover:text-gold-hover"
                          >
                            <RefreshCw className="w-3 h-3" />
                            Sync Passport
                          </button>
                        </div>

                        <div className="grid grid-cols-1 gap-1.5">
                          {PLANNER_CERTIFICATES.map((cert) => {
                            const hasCert = ownedCerts.has(cert.key);
                            return (
                              <label
                                key={cert.key}
                                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border border-line bg-paper-surface text-xs cursor-pointer"
                              >
                                <span className="flex items-center gap-2">
                                  <input
                                    type="checkbox"
                                    checked={hasCert}
                                    onChange={() => toggleCert(cert.key)}
                                    className="rounded border-line text-ink"
                                  />
                                  <span className="font-medium text-ink">{cert.label}</span>
                                </span>
                                <span className="text-[10px] text-muted">~{cert.leadDays}d</span>
                              </label>
                            );
                          })}
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-xs font-semibold text-ink mb-1">
                            <label htmlFor="plan-buffer-slider">Safety Buffer Before Deadline</label>
                            <span className="text-green font-bold">{bufferDays} days</span>
                          </div>
                          <input
                            id="plan-buffer-slider"
                            type="range"
                            min={0}
                            max={14}
                            value={bufferDays}
                            onChange={(e) => setBufferDays(Number(e.target.value))}
                            className="w-full accent-ink cursor-pointer"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Step-by-Step Reverse Timeline */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
                      <Clock className="w-3.5 h-3.5" />
                      <span>Step-by-Step Reverse Timeline</span>
                    </div>

                    <div className="space-y-2 border-l-2 border-line pl-3 ml-1.5">
                      {timeline.milestones.map((m, idx) => (
                        <div
                          key={`${m.date}-${idx}`}
                          className="p-2.5 rounded bg-paper-surface border border-line/80 text-xs space-y-0.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-ink">{m.title}</span>
                            <span className="font-mono text-[11px] font-bold text-green shrink-0">
                              {m.date}
                            </span>
                          </div>
                          <p className="text-[11px] text-muted leading-snug">{m.detail}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {/* Saved Backend Procurement Checklist (when saved schemes exist in DB) */}
          {backendPlan && backendPlan.tasks.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Saved Document Checklist ({backendPlan.tasks.length})</CardTitle>
                <CardDescription>
                  Track certificate tasks for your saved schemes.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {backendPlan.tasks.map((task) => {
                  const isDone = Boolean(completedTasks[task.taskId]);
                  return (
                    <div
                      key={task.taskId}
                      className={`p-2.5 rounded border border-line flex items-center justify-between gap-2 text-xs ${
                        isDone ? 'opacity-60 bg-paper-muted/40' : 'bg-paper-surface'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-ink truncate">{task.title}</p>
                        <p className="text-[11px] text-muted">
                          Start by: {task.startBy ?? 'See timeline'} · {task.schemes.length} scheme(s)
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleTask(task.taskId)}
                        aria-pressed={isDone}
                        className="inline-flex items-center gap-1 rounded border border-line px-2.5 py-1 text-[11px] font-semibold hover:bg-paper-muted shrink-0"
                      >
                        <CheckCircle2 className={`w-3.5 h-3.5 ${isDone ? 'text-green' : 'text-muted'}`} />
                        <span>{isDone ? 'Done' : 'Mark'}</span>
                      </button>
                    </div>
                  );
                })}

                <div className="pt-2">
                  <Link
                    to="/saved"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-ink underline hover:text-gold-hover"
                  >
                    <span>Manage Saved Schemes</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};
