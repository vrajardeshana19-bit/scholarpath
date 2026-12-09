import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useProfile } from '../contexts/ProfileContext';
import { schemeService } from '../services/schemeService';
import { workflowService } from '../services/workflowService';
import { eligibilityService, BackendSchemeExplanation } from '../services/eligibilityService';
import { Scheme } from '../types/scheme';
import { MANDATORY_ELIGIBILITY_DISCLAIMER } from '../types/eligibility';
import { PageHeader } from '../components/layout/PageHeader';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/common/Card';
import { StatusBadge } from '../components/common/StatusBadge';
import { TrustBadge } from '../components/common/TrustBadge';
import { Button } from '../components/common/Button';
import { Select } from '../components/common/Select';
import {
  ExternalLink,
  ArrowLeft,
  ShieldCheck,
  Calendar,
  AlertCircle,
  Sparkles,
  Loader2,
  Bookmark,
  CheckCircle2,
  XCircle
} from 'lucide-react';

function stripMarkdown(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*#{1,6}\s+/gm, '')
    .replace(/\*\*/g, '')
    .trim();
}

interface ParsedExplanation {
  verdict: string;
  criteriaLines: string[];
  nextStepLines: string[];
}

function parseExplanationSections(explanation: BackendSchemeExplanation): ParsedExplanation {
  const cleaned = stripMarkdown(explanation.explanation || '');
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let verdict = '';
  const criteriaLines: string[] = [];
  const nextStepLines: string[] = [];
  let section: 'verdict' | 'criteria' | 'next' = 'verdict';

  for (const line of lines) {
    const upper = line.toUpperCase();
    if (upper.startsWith('VERDICT:')) {
      section = 'verdict';
      const body = line.slice('VERDICT:'.length).trim();
      if (body) verdict = body;
      continue;
    }
    if (upper.startsWith('CRITERIA SUMMARY:')) {
      section = 'criteria';
      const body = line.slice('CRITERIA SUMMARY:'.length).trim();
      if (body) criteriaLines.push(body);
      continue;
    }
    if (upper.startsWith('NEXT STEPS:')) {
      section = 'next';
      const body = line.slice('NEXT STEPS:'.length).trim();
      if (body) nextStepLines.push(body);
      continue;
    }

    const strippedBullet = line.replace(/^[-•*]\s+/, '').replace(/^\d+\.\s+/, '').trim();
    if (section === 'criteria') {
      criteriaLines.push(strippedBullet);
    } else if (section === 'next') {
      nextStepLines.push(strippedBullet);
    } else if (!verdict) {
      verdict = strippedBullet;
    } else {
      criteriaLines.push(strippedBullet);
    }
  }

  if (!verdict) {
    verdict = cleaned || 'Eligibility assessment summary generated from published scheme guidelines.';
  }

  const fallbackSteps =
    nextStepLines.length > 0
      ? nextStepLines
      : (explanation.details.nextSteps || []).map((s) => stripMarkdown(s));

  return {
    verdict,
    criteriaLines,
    nextStepLines: fallbackSteps,
  };
}

const SECTION_LABELS: Record<
  'en' | 'hi' | 'kn',
  { verdict: string; criteria: string; passed: string; missing: string; nextSteps: string }
> = {
  en: {
    verdict: 'Verdict',
    criteria: 'Key Criteria Summary',
    passed: 'Passed',
    missing: 'Missing / Attention Needed',
    nextSteps: 'What You Should Do Next',
  },
  hi: {
    verdict: 'पात्रता सारांश',
    criteria: 'मुख्य मानदंड सारांश',
    passed: 'पूरे मानदंड',
    missing: 'अधूरे / असंगत मानदंड',
    nextSteps: 'अगले कदम',
  },
  kn: {
    verdict: 'ಅರ್ಹತೆ ತೀರ್ಪು',
    criteria: 'ಪ್ರಮುಖ ಮಾನದಂಡಗಳು',
    passed: 'ಪೂರೈಸಿದ ಮಾನದಂಡಗಳು',
    missing: 'ಬಾಕಿ / ಹೊಂದಿಕೆಯಾಗದ ಮಾನದಂಡಗಳು',
    nextSteps: 'ಮುಂದಿನ ಕ್ರಮಗಳು',
  },
};

function buildLocalDiscoveredExplanation(
  scheme: Scheme,
  localMatch: ReturnType<typeof eligibilityService.evaluate>,
  lang: 'en' | 'hi' | 'kn'
): BackendSchemeExplanation {
  const verdict =
    lang === 'hi'
      ? localMatch.status === 'ELIGIBLE'
        ? `आप ${scheme.name} की प्रारंभिक पात्रता शर्तों को पूरा करते हैं (अंतिम तिथि: ${scheme.deadlineDate})।`
        : `आपकी प्रोफ़ाइल और दस्तावेज़ों के आधार पर ${scheme.name} के लिए कुछ शर्तें या दस्तावेज़ पूरे करने आवश्यक हैं।`
      : lang === 'kn'
        ? localMatch.status === 'ELIGIBLE'
          ? `ನೀವು ${scheme.name} ಯೋಜನೆಯ ಪ್ರಾಥಮಿಕ ಅರ್ಹತಾ ಶರತ್ತುಗಳನ್ನು ಪೂರೈಸುತ್ತೀರಿ (ಕೊನೆಯ ದಿನಾಂಕ: ${scheme.deadlineDate}).`
          : `ನಿಮ್ಮ ಪ್ರೊಫೈಲ್ ಆಧಾರದ ಮೇಲೆ ${scheme.name} ಯೋಜನೆಗೆ ಕೆಲವು ಮಾನದಂಡಗಳು ಅಥವಾ ದಾಖಲೆಗಳು ಬಾಕಿ ಇವೆ.`
        : localMatch.ruleTrace.overallReason;

  const passedCount = localMatch.ruleTrace.clauses.filter((c) => c.result === 'PASS').length;
  const issueCount = localMatch.ruleTrace.clauses.filter((c) => c.result !== 'PASS').length;
  const criteriaSummary =
    lang === 'hi'
      ? [
          `पूरे मानदंड: ${passedCount} प्रकाशित शर्तें आपकी प्रोफ़ाइल से मेल खाती हैं।`,
          `अधूरे मानदंड: ${issueCount > 0 ? `${issueCount} शर्तों या दस्तावेज़ों पर ध्यान आवश्यक है।` : 'कोई नहीं।'}`,
        ]
      : lang === 'kn'
        ? [
            `ಪೂರೈಸಿದ ಮಾನದಂಡಗಳು: ${passedCount} ಪ್ರಕಟಿತ ನಿಯಮಗಳು ನಿಮ್ಮ ಪ್ರೊಫೈಲ್‌ಗೆ ಹೊಂದಿಕೆಯಾಗುತ್ತವೆ.`,
            `ಬಾಕಿ ಮಾನದಂಡಗಳು: ${issueCount > 0 ? `${issueCount} ನಿಯಮಗಳು ಅಥವಾ ದಾಖಲೆಗಳಿಗೆ ಗಮನ ಅಗತ್ಯವಿದೆ.` : 'ಯಾವುದೂ ಇಲ್ಲ.'}`,
          ]
        : [];

  const nextSteps =
    lang === 'hi'
      ? [
          `आधिकारिक पोर्टल (${scheme.officialUrl}) पर अंतिम दिशानिर्देश और दस्तावेज़ सूची जाँचें।`,
          `${scheme.deadlineDate} से पहले अपने सर्टिफिकेट तैयार रखें और ऑनलाइन आवेदन करें।`,
        ]
      : lang === 'kn'
        ? [
            `ಅಧಿಕೃತ ಪೋರ್ಟಲ್ (${scheme.officialUrl}) ನಲ್ಲಿ ಅಂತಿಮ ಮಾರ್ಗಸೂಚಿಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.`,
            `${scheme.deadlineDate} ರೊಳಗೆ ಅಗತ್ಯ ಪ್ರಮಾಣಪತ್ರಗಳೊಂದಿಗೆ ಆನ್‌ಲೈನ್ ಅರ್ಜಿ ಸಲ್ಲಿಸಿ.`,
          ]
        : [
            `Review complete eligibility notifications at ${scheme.officialUrl}.`,
            `Prepare your supporting certificates and submit before ${scheme.deadlineDate}.`,
          ];

  const mappedSatisfied = localMatch.ruleTrace.clauses
    .filter((c) => c.result === 'PASS')
    .map((c, idx) => ({ ruleKey: `local-pass-${idx}`, label: c.clauseName }));
  const mappedFailed = localMatch.ruleTrace.clauses
    .filter((c) => c.result === 'FAIL')
    .map((c, idx) => ({ ruleKey: `local-fail-${idx}`, label: c.clauseName }));
  const mappedUnknown = localMatch.ruleTrace.clauses
    .filter((c) => c.result === 'NEEDS_VERIFICATION')
    .map((c, idx) => ({ ruleKey: `local-unk-${idx}`, label: c.clauseName }));

  return {
    schemeId: scheme.slug,
    schemeTitle: scheme.name,
    state: localMatch.status,
    isEligible: localMatch.status === 'ELIGIBLE',
    explanation: [
      `VERDICT: ${verdict}`,
      ...(criteriaSummary.length > 0 ? ['CRITERIA SUMMARY:', ...criteriaSummary.map((l) => `- ${l}`)] : []),
      'NEXT STEPS:',
      ...nextSteps.map((s) => `- ${s}`),
    ].join('\n'),
    isFallback: true,
    language: lang,
    financialBenefit: scheme.maxBenefitAmount || 0,
    deadline: scheme.deadlineDate,
    officialUrl: scheme.officialUrl,
    details: {
      satisfiedRequirements: mappedSatisfied,
      failedRequirements: mappedFailed,
      unknownRequirements: mappedUnknown,
      missingActionableDocuments: [],
      nextSteps,
    },
  };
}

export const SchemeDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const { matches, profile, isLoading: isLoadingProfile } = useProfile();

  const [scheme, setScheme] = useState<Scheme | null>(null);
  const [explanation, setExplanation] = useState<BackendSchemeExplanation | null>(null);
  const [selectedLanguage, setSelectedLanguage] = useState<'en' | 'kn' | 'hi'>('en');
  const [isLoadingScheme, setIsLoadingScheme] = useState<boolean>(true);
  const [isLoadingExplanation, setIsLoadingExplanation] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isSaved, setIsSaved] = useState<boolean>(false);
  const [isTogglingSave, setIsTogglingSave] = useState<boolean>(false);

  // 1. Load Scheme Metadata
  const loadScheme = useCallback(async () => {
    if (!slug) return;
    setIsLoadingScheme(true);
    setError(null);

    try {
      const data = await schemeService.fetchSchemeBySlug(slug);
      setScheme(data);
    } catch {
      // Try local fallback
      const local = schemeService.getSchemeByIdOrSlug(slug);
      if (local) {
        setScheme(local);
      } else {
        setError(`Scholarship scheme '${slug}' could not be found.`);
      }
    } finally {
      setIsLoadingScheme(false);
    }
  }, [slug]);

  // 2. Load AI Plain-Language Explanation (wait for ProfileContext hydration so backend profile exists)
  const loadExplanation = useCallback(async (lang: 'en' | 'kn' | 'hi', targetScheme: Scheme) => {
    if (!slug) return;

    const isClientDiscovered = schemeService
      .getPersistedDiscoveredSchemes()
      .some((item) => item.slug === slug);

    if (isClientDiscovered) {
      const localMatch = eligibilityService.evaluate(profile, targetScheme);
      setExplanation(buildLocalDiscoveredExplanation(targetScheme, localMatch, lang));
      return;
    }

    setIsLoadingExplanation(true);
    try {
      const result = await eligibilityService.explainWithBackend({
        schemeSlug: slug,
        language: lang,
      });

      if ('explanation' in result) {
        setExplanation(result as BackendSchemeExplanation);
      }
    } catch {
      // Explanation API unavailable: synthesize clean local deterministic explanation
      const localMatch = eligibilityService.evaluate(profile, targetScheme);
      setExplanation(buildLocalDiscoveredExplanation(targetScheme, localMatch, lang));
    } finally {
      setIsLoadingExplanation(false);
    }
  }, [slug, profile]);

  useEffect(() => {
    loadScheme();
  }, [loadScheme]);

  useEffect(() => {
    if (!slug) return;
    workflowService.listSaved()
      .then((res) => setIsSaved(res.saved.some((item) => item.schemeSlug === slug)))
      .catch(() => {
        // Non-fatal
      });
  }, [slug]);

  const handleToggleSave = async () => {
    if (!slug) return;
    setIsTogglingSave(true);
    try {
      if (isSaved) {
        await workflowService.unsaveScheme(slug);
        setIsSaved(false);
      } else {
        await workflowService.saveScheme(slug);
        setIsSaved(true);
      }
    } finally {
      setIsTogglingSave(false);
    }
  };

  useEffect(() => {
    if (scheme && !isLoadingProfile) {
      void loadExplanation(selectedLanguage, scheme);
    }
  }, [scheme, isLoadingProfile, selectedLanguage, loadExplanation]);

  if (isLoadingScheme) {
    return (
      <div className="flex flex-col items-center justify-center p-16 space-y-3">
        <Loader2 className="w-8 h-8 animate-spin text-ink" />
        <p className="text-sm text-muted font-medium">Retrieving verified scheme rules and criteria...</p>
      </div>
    );
  }

  if (error || !scheme) {
    return (
      <div className="space-y-6 max-w-xl mx-auto py-12 text-center">
        <AlertCircle className="w-8 h-8 text-red mx-auto" />
        <h2 className="text-xl font-bold text-ink">Scheme Not Found</h2>
        <p className="text-xs text-muted">
          {error || `The requested scheme '${slug}' could not be located in the AY 2026–27 verified catalogue.`}
        </p>
        <Link to="/explore">
          <Button variant="outline" leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}>
            Back to Scheme Directory
          </Button>
        </Link>
      </div>
    );
  }

  const contextMatch = matches.find((m) => m.schemeId === scheme.id || m.schemeId === slug);
  const match = contextMatch ?? eligibilityService.evaluate(profile, scheme);
  const status = match?.status || 'NEEDS_VERIFICATION';
  const clauses = match?.ruleTrace.clauses || [];
  const preflights = match?.preflightChecks || [];

  return (
    <div className="space-y-8">
      <PageHeader
        title={scheme.name}
        subtitle={`${scheme.provider} · ${scheme.authority}`}
        backHref="/explore"
        backLabel="Scheme Directory"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant={isSaved ? 'gold' : 'outline'}
              disabled={isTogglingSave}
              onClick={() => void handleToggleSave()}
              aria-pressed={isSaved}
              leftIcon={<Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />}
            >
              {isSaved ? 'Saved' : 'Save'}
            </Button>
            <Link to="/compare">
              <Button size="sm" variant="outline">
                Compare
              </Button>
            </Link>
            <a
              href={scheme.officialUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Button size="sm" variant="primary" rightIcon={<ExternalLink className="w-3.5 h-3.5" />}>
                Apply on Official Portal
              </Button>
            </a>
          </div>
        }
      />

      {/* Regulatory Notice Banner */}
      <div className="p-3 bg-paper-surface border border-line rounded-lg text-xs text-muted flex items-center gap-2 shadow-subtle">
        <ShieldCheck className="w-4 h-4 text-green shrink-0" aria-hidden="true" />
        <span>{MANDATORY_ELIGIBILITY_DISCLAIMER}</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main 2 Cols: AI Plain Language Explanation & Eligibility Receipt */}
        <div className="lg:col-span-2 space-y-6">
          {/* AI Plain-Language Explanation Card */}
          <Card variant="accent-gold">
            <CardHeader>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-ink" />
                  <CardTitle className="text-base">Authoritative AI Explanation</CardTitle>
                </div>
                <div className="w-36">
                  <Select
                    options={[
                      { value: 'en', label: 'English' },
                      { value: 'kn', label: 'ಕನ್ನಡ (Kannada)' },
                      { value: 'hi', label: 'हिंदी (Hindi)' },
                    ]}
                    value={selectedLanguage}
                    onChange={(e) => setSelectedLanguage(e.target.value as 'en' | 'kn' | 'hi')}
                  />
                </div>
              </div>
              <CardDescription>
                Authoritative plain-language breakdown grounded strictly in rule engine evaluation.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {isLoadingExplanation ? (
                <div className="flex items-center gap-2 text-xs text-muted py-3">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Synthesizing plain-language explanation in {selectedLanguage.toUpperCase()}...</span>
                </div>
              ) : explanation ? (
                (() => {
                  const parsed = parseExplanationSections(explanation);
                  const labels = SECTION_LABELS[selectedLanguage];
                  const passedReqs = explanation.details.satisfiedRequirements || [];
                  const missingReqs = [
                    ...(explanation.details.failedRequirements || []),
                    ...(explanation.details.missingActionableDocuments || []),
                    ...(explanation.details.unknownRequirements || []),
                  ];
                  const useNativeCriteriaLines =
                    selectedLanguage !== 'en' && parsed.criteriaLines.length > 0;
                  const verdictTone =
                    explanation.state === 'ELIGIBLE'
                      ? 'bg-green-surface border-green/30 text-ink'
                      : explanation.state === 'NEARLY_ELIGIBLE'
                        ? 'bg-gold-surface border-gold/40 text-ink'
                        : 'bg-paper-surface border-line text-ink';

                  return (
                    <div className="space-y-4">
                      {/* 1. Plain Verdict Callout */}
                      <div className={`p-3.5 rounded-md border ${verdictTone}`}>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-muted mb-1">
                          {labels.verdict}
                        </div>
                        <p className="text-xs sm:text-sm font-semibold leading-relaxed">
                          {parsed.verdict}
                        </p>
                      </div>

                      {/* 2. Key Criteria Summary */}
                      <div className="space-y-2">
                        <span className="text-xs font-bold text-ink block">{labels.criteria}</span>
                        {!useNativeCriteriaLines && (passedReqs.length > 0 || missingReqs.length > 0) ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div className="p-3 rounded-md bg-paper-surface border border-line space-y-1.5">
                              <div className="flex items-center gap-1.5 text-[11px] font-bold text-green">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                <span>{labels.passed} ({passedReqs.length})</span>
                              </div>
                              {passedReqs.length > 0 ? (
                                <ul className="space-y-1 text-xs text-muted">
                                  {passedReqs.map((req) => (
                                    <li key={req.ruleKey} className="leading-snug">
                                      • {stripMarkdown(req.label)}
                                    </li>
                                  ))}
                                </ul>
                              ) : (
                                <p className="text-xs text-muted">No satisfied criteria yet.</p>
                              )}
                            </div>

                            <div className="p-3 rounded-md bg-paper-surface border border-line space-y-1.5">
                              <div className="flex items-center gap-1.5 text-[11px] font-bold text-ink">
                                <XCircle className="w-3.5 h-3.5 text-gold-hover shrink-0" />
                                <span>{labels.missing} ({missingReqs.length})</span>
                              </div>
                              {missingReqs.length > 0 ? (
                                <ul className="space-y-1 text-xs text-muted">
                                  {missingReqs.map((req) => (
                                    <li key={req.ruleKey} className="leading-snug">
                                      • {stripMarkdown(req.label)}
                                    </li>
                                  ))}
                                </ul>
                              ) : (
                                <p className="text-xs text-green font-medium">All published criteria satisfied.</p>
                              )}
                            </div>
                          </div>
                        ) : parsed.criteriaLines.length > 0 ? (
                          <ul className="space-y-1 text-xs text-muted bg-paper-surface p-3 rounded-md border border-line">
                            {parsed.criteriaLines.map((line, idx) => (
                              <li key={idx} className="leading-relaxed">• {line}</li>
                            ))}
                          </ul>
                        ) : null}
                      </div>

                      {/* 3. What You Should Do Next */}
                      {parsed.nextStepLines.length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          <span className="text-xs font-bold text-ink">{labels.nextSteps}</span>
                          <ol className="space-y-1.5 text-xs text-ink/90 bg-paper-surface/70 p-3 rounded-md border border-line">
                            {parsed.nextStepLines.map((step, idx) => (
                              <li key={idx} className="flex items-start gap-2 leading-relaxed">
                                <span className="w-4 h-4 rounded-full bg-ink text-paper text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                                  {idx + 1}
                                </span>
                                <span>{step}</span>
                              </li>
                            ))}
                          </ol>
                        </div>
                      )}

                      <div className="flex items-center gap-2 text-[10px] text-muted pt-1">
                        <ShieldCheck className="w-3.5 h-3.5 text-green shrink-0" />
                        <span>
                          {explanation.isFallback
                            ? 'Grounded deterministic explanation (zero LLM hallucinations)'
                            : 'Gemini AI explanation verified for consistency against pure rule engine'}
                        </span>
                      </div>
                    </div>
                  );
                })()
              ) : (
                <p className="text-xs text-muted">
                  Connect your student profile to view tailored plain-language explanations in English, Kannada, or Hindi.
                </p>
              )}
            </CardContent>
          </Card>

          {/* Deterministic Eligibility Receipt Card */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <StatusBadge status={status} />
                <TrustBadge tier={scheme.sourceTier} sourceName={scheme.officialSource} />
              </div>
              <CardTitle className="mt-3">Eligibility Receipt</CardTitle>
              <CardDescription>
                Deterministic rule trace. Each published clause is evaluated against your criteria without probabilistic AI decision-making.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {match?.distanceGap && (
                <div className="mb-4 p-3 bg-gold-surface border border-gold/40 rounded text-xs text-ink flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-gold-hover shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">Distance Gap: </span>
                    {match.distanceGap}
                    {match.suggestedAction && <p className="text-muted mt-0.5">{match.suggestedAction}</p>}
                  </div>
                </div>
              )}

              <div className="border border-line rounded-md overflow-hidden text-xs">
                <div className="grid grid-cols-12 bg-paper-muted p-2.5 font-bold text-ink border-b border-line">
                  <span className="col-span-4">Rule Clause</span>
                  <span className="col-span-3">Your Profile</span>
                  <span className="col-span-3">Published Rule</span>
                  <span className="col-span-2 text-right">Result</span>
                </div>
                <div className="divide-y divide-line">
                  {clauses.length > 0 ? (
                    clauses.map((clause, idx) => (
                      <div key={idx} className="grid grid-cols-12 p-2.5 items-center">
                        <div className="col-span-4 pr-1">
                          <span className="font-semibold text-ink block">{clause.clauseName}</span>
                          <span className="text-[10px] text-muted block truncate">{clause.citationSource}</span>
                        </div>
                        <span className="col-span-3 text-muted pr-1 truncate">{clause.studentValue}</span>
                        <span className="col-span-3 text-muted pr-1 truncate">{clause.expectedValue}</span>
                        <div className="col-span-2 flex justify-end">
                          <StatusBadge
                            status={clause.result === 'PASS' ? 'READY' : clause.result === 'NEEDS_VERIFICATION' ? 'VERIFY' : 'MISSING'}
                            size="sm"
                            customLabel={clause.result === 'PASS' ? 'Pass' : clause.result === 'NEEDS_VERIFICATION' ? 'Audit' : 'Fail'}
                          />
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="p-4 text-center text-muted">
                      No evaluation record found. Update your profile to generate an eligibility receipt.
                    </div>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Sidebar: Pre-flight & Deadlines */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Pre-Flight Rejection Check</CardTitle>
              <CardDescription>Verified against documented rejection causes</CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2.5 text-xs">
                {preflights.map((pf) => (
                  <li key={pf.id} className="flex items-start gap-2">
                    <StatusBadge status={pf.status === 'READY' ? 'READY' : 'VERIFY'} size="sm" />
                    <div>
                      <span className="text-ink font-semibold block">{pf.checkName}</span>
                      <span className="text-muted text-[11px] leading-tight block">{pf.rationale}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card variant="muted">
            <CardHeader>
              <div className="flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-ink" />
                <CardTitle className="text-base">Application Critical Path</CardTitle>
              </div>
              <CardDescription>Academic Year {scheme.academicYear} Cycle</CardDescription>
            </CardHeader>
            <CardContent className="text-xs space-y-3">
              <div className="flex justify-between items-center pb-2 border-b border-line">
                <span className="text-muted">Financial Benefit:</span>
                <span className="font-bold text-ink">{scheme.benefitAmountText}</span>
              </div>
              <div className="flex justify-between items-center pb-2 border-b border-line">
                <span className="text-muted">Application Deadline:</span>
                <span className="font-bold text-ink">{scheme.deadlineDate}</span>
              </div>
              <div className="flex justify-between items-center pb-2 border-b border-line">
                <span className="text-muted">Start Documents By:</span>
                <span className="font-bold text-green">{scheme.startDocumentsByDate}</span>
              </div>
              <div className="pt-2">
                <a
                  href={scheme.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full block"
                >
                  <Button size="sm" variant="primary" className="w-full" rightIcon={<ExternalLink className="w-3.5 h-3.5" />}>
                    Official Application Link
                  </Button>
                </a>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};
