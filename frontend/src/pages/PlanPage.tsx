import React, { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '../components/layout/PageHeader';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/common/Card';
import { EmptyState } from '../components/common/EmptyState';
import { Button } from '../components/common/Button';
import { StatusBadge } from '../components/common/StatusBadge';
import {
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Clock,
  Sliders,
  Plus,
  RefreshCw,
  ShieldCheck
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { workflowService, PlanResponse } from '../services/workflowService';
import { schemeService } from '../services/schemeService';
import { useProfile } from '../contexts/ProfileContext';
import { Scheme } from '../types/scheme';
import {
  PLANNER_CERTIFICATES,
  calculateDeadlineTimeline,
  getOwnedCertKeysFromPassport,
  PlannerUrgencyStatus
} from '../services/smartPlanner';

const URGENCY_LABELS: Record<string, { label: string; className: string }> = {
  red: { label: 'URGENT (<= 7 days)', className: 'bg-red-100 text-red-800 border-red-300' },
  amber: { label: 'SOON (<= 30 days)', className: 'bg-amber-100 text-amber-900 border-amber-300' },
  green: { label: 'ON TRACK (> 30 days)', className: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
  unknown: { label: 'ASK ISSUING OFFICE', className: 'bg-slate-100 text-slate-700 border-slate-300' }
};

const SMART_URGENCY_STYLES: Record<PlannerUrgencyStatus, string> = {
  'On Track': 'bg-green-surface text-green border-green/30',
  'Start This Week': 'bg-gold-surface text-ink border-gold/40',
  Urgent: 'bg-amber-100 text-amber-900 border-amber-300',
  'Deadline Passed': 'bg-red-50 text-red border-red-200',
};

export const PlanPage: React.FC = () => {
  const { profile, matches } = useProfile();

  // Saved-plan backend state
  const [plan, setPlan] = useState<PlanResponse | null>(null);
  const [completedTasks, setCompletedTasks] = useState<Record<string, boolean>>({});
  const [loadingPlan, setLoadingPlan] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // AI Smart Plan & Deadline Calculator state
  const [catalogSchemes, setCatalogSchemes] = useState<Scheme[]>(() => schemeService.getAllSchemes());
  const [recommendedSlugs, setRecommendedSlugs] = useState<string[]>([]);
  const [stackingNotes, setStackingNotes] = useState<string[]>([]);
  const [selectedTargetSlug, setSelectedTargetSlug] = useState<string>('ALL_RECOMMENDED');
  const [ownedCerts, setOwnedCerts] = useState<Set<string>>(() =>
    getOwnedCertKeysFromPassport(profile.documents)
  );
  const [bufferDays, setBufferDays] = useState<number>(5);
  const [isAddingAll, setIsAddingAll] = useState(false);
  const [smartSuccessMsg, setSmartSuccessMsg] = useState<string | null>(null);

  const loadSavedPlan = async () => {
    setLoadingPlan(true);
    setError(null);
    try {
      const res = await workflowService.getPlan();
      setPlan(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load plan from backend API.');
    } finally {
      setLoadingPlan(false);
    }
  };

  useEffect(() => {
    void loadSavedPlan();
  }, []);

  // Keep Passport sync fresh when profile documents update
  useEffect(() => {
    setOwnedCerts(getOwnedCertKeysFromPassport(profile.documents));
  }, [profile.documents]);

  // Fetch all active schemes so the AI Smart Planner can scan the full catalog
  useEffect(() => {
    schemeService
      .fetchSchemes({ limit: 50 })
      .then((res) => {
        if (res.schemes.length > 0) {
          setCatalogSchemes(res.schemes);
        }
      })
      .catch(() => {
        // Fallback to cached VERIFIED_SCHEMES
      });
  }, []);

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  // Candidate active scholarships: open deadline + ELIGIBLE or NEARLY_ELIGIBLE (fallback to open catalog if none evaluated)
  const activeOpenSchemes = useMemo(() => {
    return catalogSchemes.filter((s) => !s.deadlineDate || s.deadlineDate.slice(0, 10) >= todayIso);
  }, [catalogSchemes, todayIso]);

  const matchedOpenSchemes = useMemo(() => {
    const matched = activeOpenSchemes.filter((scheme) => {
      const m = matches.find((item) => item.schemeId === scheme.slug || item.schemeId === scheme.id);
      return m?.status === 'ELIGIBLE' || m?.status === 'NEARLY_ELIGIBLE';
    });
    return matched.length > 0 ? matched : activeOpenSchemes;
  }, [activeOpenSchemes, matches]);

  // Ask backend conflict solver for highest-value conflict-free combination
  useEffect(() => {
    const slugs = matchedOpenSchemes.map((s) => s.slug);
    if (slugs.length === 0) {
      setRecommendedSlugs([]);
      setStackingNotes([]);
      return;
    }
    if (slugs.length === 1) {
      setRecommendedSlugs(slugs);
      setStackingNotes([]);
      return;
    }

    let cancelled = false;
    workflowService
      .checkConflicts(slugs)
      .then((res) => {
        if (cancelled) return;
        const selected = res.bestStack?.selectedSchemeIds ?? [];
        setRecommendedSlugs(selected.length > 0 ? selected : slugs);
        setStackingNotes(res.bestStack?.stackingNotes ?? []);
      })
      .catch(() => {
        if (!cancelled) {
          setRecommendedSlugs(slugs);
          setStackingNotes([]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [matchedOpenSchemes]);

  const recommendedSchemes = useMemo(() => {
    const recSet = new Set(recommendedSlugs);
    return matchedOpenSchemes.filter((s) => recSet.has(s.slug));
  }, [matchedOpenSchemes, recommendedSlugs]);

  const calculatorSchemes = useMemo(() => {
    if (selectedTargetSlug === 'ALL_RECOMMENDED') {
      return recommendedSchemes;
    }
    const found = activeOpenSchemes.find((s) => s.slug === selectedTargetSlug);
    return found ? [found] : recommendedSchemes;
  }, [selectedTargetSlug, recommendedSchemes, activeOpenSchemes]);

  const timeline = useMemo(
    () =>
      calculateDeadlineTimeline({
        schemes: calculatorSchemes,
        ownedCertificates: ownedCerts,
        bufferDays,
        todayIso,
      }),
    [calculatorSchemes, ownedCerts, bufferDays, todayIso]
  );

  const toggleCert = (key: string) => {
    setOwnedCerts((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleAddAllRecommended = async () => {
    if (recommendedSchemes.length === 0) return;
    setIsAddingAll(true);
    setSmartSuccessMsg(null);
    setError(null);
    try {
      for (const scheme of recommendedSchemes) {
        await workflowService.saveScheme(scheme.slug, 'Added by AI Smart Planner', 'Preparing');
      }
      await loadSavedPlan();
      setSmartSuccessMsg(
        `Added ${recommendedSchemes.length} recommended conflict-free scheme${recommendedSchemes.length === 1 ? '' : 's'} to your Action Plan!`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add recommended schemes.');
    } finally {
      setIsAddingAll(false);
    }
  };

  const toggleTask = (taskId: string) => {
    setCompletedTasks((prev) => ({ ...prev, [taskId]: !prev[taskId] }));
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Action Plan & Deadline Calculator"
        subtitle="AI Smart Plan recommends your highest-value conflict-free scholarship stack and calculates reverse certificate deadlines."
      />

      {/* Section 1: AI Smart Plan & Interactive Deadline Calculator */}
      <Card variant="accent-gold">
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink">
                <Sparkles className="w-4 h-4 text-gold-hover" />
                <span>AI Smart Plan & Deadline Calculator</span>
              </div>
              <CardTitle className="text-lg">
                Recommended Conflict-Free Scholarship Stack ({recommendedSchemes.length})
              </CardTitle>
              <CardDescription>
                Scanned {activeOpenSchemes.length} active scholarships against your Eligibility DNA to maximize legal combined benefits.
              </CardDescription>
            </div>

            {recommendedSchemes.length > 0 && (
              <Button
                size="sm"
                variant="primary"
                isLoading={isAddingAll}
                onClick={() => void handleAddAllRecommended()}
                leftIcon={<Plus className="w-3.5 h-3.5" />}
              >
                Add All Recommended to My Plan
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          {smartSuccessMsg && (
            <div role="status" className="p-3 rounded-md bg-green-surface border border-green/30 text-xs text-green font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{smartSuccessMsg}</span>
            </div>
          )}

          {/* Recommended Stack Pills */}
          {recommendedSchemes.length > 0 && (
            <div className="space-y-2">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {recommendedSchemes.map((scheme) => {
                  const m = matches.find((item) => item.schemeId === scheme.slug || item.schemeId === scheme.id);
                  return (
                    <div
                      key={scheme.slug}
                      className="p-3 rounded-md bg-paper-surface border border-line flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <StatusBadge status={m?.status ?? 'ELIGIBLE'} size="sm" />
                          <span className="text-[11px] text-muted font-medium">
                            Deadline: {scheme.deadlineDate}
                          </span>
                        </div>
                        <Link to={`/schemes/${scheme.slug}`} className="text-xs font-bold text-ink hover:underline block">
                          {scheme.name}
                        </Link>
                        <p className="text-[11px] text-muted">{scheme.benefitAmountText}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {stackingNotes.length > 0 && (
                <div className="p-2.5 rounded bg-paper-surface/80 border border-line text-[11px] text-muted flex items-start gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-green shrink-0 mt-0.5" />
                  <span>{stackingNotes.join(' ')}</span>
                </div>
              )}
            </div>
          )}

          {/* Interactive Calculator Controls */}
          <div className="p-4 rounded-lg bg-paper-surface border border-line space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-ink">
                <Sliders className="w-3.5 h-3.5" />
                <span>Interactive Deadline & Document Lead-Time Calculator</span>
              </div>
              <button
                type="button"
                onClick={() => setOwnedCerts(getOwnedCertKeysFromPassport(profile.documents))}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-ink underline hover:text-gold-hover self-start sm:self-auto"
              >
                <RefreshCw className="w-3 h-3" />
                Sync Owned Docs from Passport
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="smart-target-scheme" className="block text-xs font-semibold text-ink mb-1">
                  Target Scholarship(s)
                </label>
                <select
                  id="smart-target-scheme"
                  value={selectedTargetSlug}
                  onChange={(e) => setSelectedTargetSlug(e.target.value)}
                  className="w-full rounded-md border border-line bg-white px-3 py-2 text-xs font-medium text-ink"
                >
                  <option value="ALL_RECOMMENDED">
                    All Recommended Conflict-Free Scholarships ({recommendedSchemes.length})
                  </option>
                  {activeOpenSchemes.map((s) => (
                    <option key={s.slug} value={s.slug}>
                      {s.name} (Deadline: {s.deadlineDate})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-ink mb-1">
                  <label htmlFor="buffer-days-slider">Safety Buffer Before Deadline</label>
                  <span className="font-bold text-green">{bufferDays} day{bufferDays === 1 ? '' : 's'}</span>
                </div>
                <input
                  id="buffer-days-slider"
                  type="range"
                  min={0}
                  max={14}
                  value={bufferDays}
                  onChange={(e) => setBufferDays(Number(e.target.value))}
                  className="w-full accent-ink cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-muted mt-0.5">
                  <span>0 days (tight)</span>
                  <span>7 days</span>
                  <span>14 days (extra safe)</span>
                </div>
              </div>
            </div>

            {/* Certificate Ownership Checkboxes */}
            <div>
              <p className="text-xs font-semibold text-ink mb-2">
                Certificates You Already Have (uncheck any you still need to obtain):
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {PLANNER_CERTIFICATES.map((cert) => {
                  const hasCert = ownedCerts.has(cert.key);
                  return (
                    <label
                      key={cert.key}
                      className={`flex items-center justify-between gap-2 p-2.5 rounded border text-xs cursor-pointer transition-colors ${
                        hasCert
                          ? 'bg-green-surface/60 border-green/30 text-ink'
                          : 'bg-paper-muted/60 border-line text-ink'
                      }`}
                    >
                      <span className="flex items-center gap-2 font-medium">
                        <input
                          type="checkbox"
                          checked={hasCert}
                          onChange={() => toggleCert(cert.key)}
                          className="rounded border-line text-ink"
                        />
                        <span>{cert.label}</span>
                      </span>
                      <span className="text-[10px] text-muted shrink-0">~{cert.leadDays}d</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Calculated Output KPIs */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 pt-2">
              <div className="p-3 rounded-md bg-paper-muted/50 border border-line">
                <div className="text-[10px] uppercase font-bold text-muted">Status</div>
                <span
                  className={`mt-1 inline-flex items-center px-2 py-0.5 rounded border text-xs font-bold ${
                    SMART_URGENCY_STYLES[timeline.urgencyStatus]
                  }`}
                >
                  {timeline.urgencyStatus}
                </span>
              </div>

              <div className="p-3 rounded-md bg-paper-muted/50 border border-line">
                <div className="text-[10px] uppercase font-bold text-muted">Days Remaining</div>
                <div className="text-base font-extrabold text-ink mt-0.5">
                  {timeline.daysRemaining !== null
                    ? timeline.daysRemaining >= 0
                      ? `${timeline.daysRemaining} days`
                      : 'Closed'
                    : '—'}
                </div>
              </div>

              <div className="p-3 rounded-md bg-paper-muted/50 border border-line">
                <div className="text-[10px] uppercase font-bold text-muted">Recommended Start</div>
                <div className="text-sm font-bold text-ink mt-0.5">
                  {timeline.recommendedStartDate ?? '—'}
                </div>
              </div>

              <div className="p-3 rounded-md bg-paper-muted/50 border border-line">
                <div className="text-[10px] uppercase font-bold text-muted">Safe Submit By</div>
                <div className="text-sm font-bold text-green mt-0.5">
                  {timeline.safeSubmissionDate ?? '—'}
                </div>
              </div>

              <div className="p-3 rounded-md bg-green-surface border border-green/30 col-span-2 lg:col-span-1">
                <div className="text-[10px] uppercase font-bold text-green">Estimated Benefit</div>
                <div className="text-base font-extrabold text-green mt-0.5">
                  ₹{timeline.estimatedTotalBenefit.toLocaleString('en-IN')}
                </div>
              </div>
            </div>

            {/* Step-by-Step Reverse Timeline */}
            {timeline.milestones.length > 0 && (
              <div className="pt-2 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Step-by-Step Reverse Timeline</span>
                </div>
                <div className="space-y-2 border-l-2 border-line pl-3 ml-1.5">
                  {timeline.milestones.map((m, idx) => (
                    <div key={`${m.date}-${idx}`} className="text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1 bg-paper-muted/40 px-3 py-2 rounded border border-line/60">
                      <div>
                        <span className="font-bold text-ink">{m.title}</span>
                        <p className="text-[11px] text-muted">{m.detail}</p>
                      </div>
                      <span className="font-mono text-[11px] font-bold text-ink shrink-0">
                        {m.date}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Section 2: Saved Schemes Critical-Path Procurement Schedule */}
      <div className="space-y-4">
        <h2 className="text-base font-bold text-ink font-serif">
          My Saved Procurement Schedule
        </h2>

        {error && (
          <div role="alert" className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}

        {loadingPlan ? (
          <div className="py-12 text-center text-sm text-muted">Generating your backwards plan...</div>
        ) : !plan || plan.tasks.length === 0 ? (
          <EmptyState
            icon={<Calendar className="w-6 h-6" />}
            title="No saved schemes in your procurement schedule yet"
            description="Click 'Add All Recommended to My Plan' above or save schemes from the Explore page to generate per-certificate tasks."
            action={
              <Link to="/explore">
                <Button size="md" variant="outline">
                  Explore Schemes
                </Button>
              </Link>
            }
          />
        ) : (
          <div className="space-y-4">
            <p className="text-xs text-muted">Generated on: {plan.generatedOn}</p>
            {plan.tasks.map((task) => {
              const badge = URGENCY_LABELS[task.urgency] ?? URGENCY_LABELS.unknown;
              const isDone = Boolean(completedTasks[task.taskId]);
              return (
                <Card key={task.taskId} className={isDone ? 'opacity-60' : ''}>
                  <CardHeader className="flex flex-row items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold ${badge.className}`}>
                          {badge.label}
                        </span>
                        {task.infeasible && (
                          <span className="inline-flex items-center gap-1 rounded border border-red-300 bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-800">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Window may be tight / infeasible
                          </span>
                        )}
                      </div>
                      <CardTitle className="text-base">{task.title}</CardTitle>
                      <CardDescription>
                        Start by: <strong>{task.startBy ?? 'Ask the issuing office'}</strong>
                        {task.deadline ? ` · Portal deadline: ${task.deadline}` : ''}
                      </CardDescription>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleTask(task.taskId)}
                      aria-pressed={isDone}
                      className="inline-flex items-center gap-1.5 rounded-md border border-line px-3 py-1.5 text-xs font-medium hover:bg-slate-50"
                    >
                      <CheckCircle2 className={`w-4 h-4 ${isDone ? 'text-emerald-600' : 'text-muted'}`} />
                      {isDone ? 'Done' : 'Mark done'}
                    </button>
                  </CardHeader>
                  <CardContent>
                    <p className="text-xs text-muted">
                      Serves {task.schemes.length} scheme(s): {task.schemes.map((s) => s.title).join(', ')}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
