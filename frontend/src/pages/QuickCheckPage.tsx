import React, { useState } from 'react';
import { PageHeader } from '../components/layout/PageHeader';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Input } from '../components/common/Input';
import { Select } from '../components/common/Select';
import { ArrowRight, CheckCircle2, AlertCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { INDIAN_STATES } from '../fixtures/verifiedColleges';
import { workflowService, QuickCheckResponse } from '../services/workflowService';

export const QuickCheckPage: React.FC = () => {
  const [state, setState] = useState('Karnataka');
  const [educationLevel, setEducationLevel] = useState('UNDERGRADUATE');
  const [course, setCourse] = useState('B.E. / B.Tech');
  const [category, setCategory] = useState('GENERAL');
  const [annualIncome, setAnnualIncome] = useState('200000');
  const [gender, setGender] = useState('FEMALE');

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<QuickCheckResponse | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedIncome = Number(annualIncome);
    if (!Number.isFinite(parsedIncome) || parsedIncome < 0) {
      setError('Please enter a valid non-negative annual family income.');
      return;
    }

    setIsLoading(true);
    try {
      const response = await workflowService.quickCheck({
        state,
        educationLevel,
        course: course.trim() || 'General',
        category,
        annualIncome: parsedIncome,
        gender,
      });
      setResult(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to evaluate quick eligibility check right now.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <PageHeader
        title="Quick Check"
        subtitle="Check eligibility across top central and state schemes in under 60 seconds with core profile inputs."
        backHref="/"
        backLabel="Home"
      />

      <Card>
        <CardHeader>
          <CardTitle>Rapid Triage</CardTitle>
          <CardDescription>
            These criteria establish the baseline for state domicile, income thresholds, and academic levels.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={(e) => void handleSubmit(e)}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                label="Domicile State"
                options={INDIAN_STATES.map((s) => ({ value: s, label: s }))}
                value={state}
                onChange={(e) => setState(e.target.value)}
                whyWeAsk="State scholarship portals require domicile in the issuing state."
              />

              <Select
                label="Education Level"
                options={[
                  { value: 'UNDERGRADUATE', label: 'Undergraduate (BE/BTech, BSc, BCom, BA)' },
                  { value: 'POSTGRADUATE', label: 'Postgraduate (ME/MTech, MSc, MBA)' },
                  { value: 'DIPLOMA', label: 'Polytechnic / Diploma' },
                  { value: 'SCHOOL_CLASS_11_12', label: 'Class 11–12 (PUC / Higher Secondary)' },
                ]}
                value={educationLevel}
                onChange={(e) => setEducationLevel(e.target.value)}
                whyWeAsk="Schemes are categorized strictly by level of study."
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Course / Stream"
                type="text"
                placeholder="e.g. B.E. Computer Science"
                value={course}
                onChange={(e) => setCourse(e.target.value)}
                required
              />

              <Input
                label="Annual Family Income (₹)"
                type="number"
                min={0}
                placeholder="e.g. 200000"
                value={annualIncome}
                onChange={(e) => setAnnualIncome(e.target.value)}
                required
                whyWeAsk="Most government scholarships enforce hard family income limits (e.g. ₹2.5L or ₹8L)."
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                label="Social Category"
                options={[
                  { value: 'GENERAL', label: 'General / Unreserved' },
                  { value: 'OBC', label: 'OBC (Other Backward Classes)' },
                  { value: 'SC', label: 'SC (Scheduled Caste)' },
                  { value: 'ST', label: 'ST (Scheduled Tribe)' },
                  { value: 'EWS', label: 'EWS (Economically Weaker Section)' },
                ]}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                whyWeAsk="Specific welfare departments administer separate targeted schemes."
              />

              <Select
                label="Gender"
                options={[
                  { value: 'FEMALE', label: 'Female' },
                  { value: 'MALE', label: 'Male' },
                  { value: 'OTHER', label: 'Other' },
                ]}
                value={gender}
                onChange={(e) => setGender(e.target.value)}
              />
            </div>

            {error && (
              <div role="alert" className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="pt-2">
              <Button
                type="submit"
                fullWidth
                size="lg"
                variant="primary"
                isLoading={isLoading}
                rightIcon={<ArrowRight className="w-4 h-4" />}
              >
                Evaluate Instant Matches
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {result && (
        <Card variant="accent-gold">
          <CardHeader>
            <div className="flex items-center gap-2 text-green text-xs font-bold uppercase tracking-wider">
              <CheckCircle2 className="w-4 h-4" />
              <span>Instant Triage Results</span>
            </div>
            <CardTitle className="text-lg">
              {result.count} Matching Scheme{result.count === 1 ? '' : 's'} Found
            </CardTitle>
            <CardDescription>
              Preliminary estimate based on your quick-check inputs. Complete your full Eligibility DNA for clause-by-clause proof.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {result.top3.length === 0 ? (
              <p className="text-xs text-muted">
                No direct instant matches found for these thresholds. Try browsing all schemes or completing your full profile.
              </p>
            ) : (
              <div className="space-y-3">
                {result.top3.map((item) => (
                  <div
                    key={item.slug}
                    className="p-3.5 rounded-md bg-paper-surface border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <h3 className="text-sm font-bold text-ink">{item.title}</h3>
                      <p className="text-xs text-muted">
                        {item.offeringAuthority}
                        {item.benefitDescription ? ` · ${item.benefitDescription}` : ''}
                      </p>
                      {item.deadline && (
                        <p className="text-[11px] text-muted">Deadline: {item.deadline}</p>
                      )}
                    </div>
                    <Link to={`/schemes/${item.slug}`} className="shrink-0">
                      <Button size="sm" variant="outline" rightIcon={<ArrowRight className="w-3.5 h-3.5" />}>
                        View Scheme
                      </Button>
                    </Link>
                  </div>
                ))}
              </div>
            )}

            {result.assumptions.length > 0 && (
              <div className="text-[11px] text-muted space-y-1 pt-2 border-t border-line">
                <p className="font-semibold text-ink">Assumptions Applied:</p>
                <ul className="list-disc list-inside space-y-0.5">
                  {result.assumptions.map((a, idx) => (
                    <li key={idx}>{a}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-2">
              <Link to="/home">
                <Button size="sm" variant="primary">
                  View Full Eligibility on Dashboard
                </Button>
              </Link>
              <Link to="/explore">
                <Button size="sm" variant="outline">
                  Browse All Schemes
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};
