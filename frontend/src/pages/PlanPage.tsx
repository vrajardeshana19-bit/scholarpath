import React, { useEffect, useState } from 'react';
import { PageHeader } from '../components/layout/PageHeader';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/common/Card';
import { EmptyState } from '../components/common/EmptyState';
import { Button } from '../components/common/Button';
import { Calendar, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { workflowService, PlanResponse } from '../services/workflowService';

const URGENCY_LABELS: Record<string, { label: string; className: string }> = {
  red: { label: 'URGENT (<= 7 days)', className: 'bg-red-100 text-red-800 border-red-300' },
  amber: { label: 'SOON (<= 30 days)', className: 'bg-amber-100 text-amber-900 border-amber-300' },
  green: { label: 'ON TRACK (> 30 days)', className: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
  unknown: { label: 'ASK ISSUING OFFICE', className: 'bg-slate-100 text-slate-700 border-slate-300' }
};

export const PlanPage: React.FC = () => {
  const [plan, setPlan] = useState<PlanResponse | null>(null);
  const [completedTasks, setCompletedTasks] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadPlan = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await workflowService.getPlan();
        setPlan(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load plan from backend API.');
      } finally {
        setLoading(false);
      }
    };
    void loadPlan();
  }, []);

  const toggleTask = (taskId: string) => {
    setCompletedTasks((prev) => ({ ...prev, [taskId]: !prev[taskId] }));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Critical-Path Deadline Planner"
        subtitle="Reverse-scheduled timelines computed from your saved schemes and sourced certificate issuance times."
      />

      {error && (
        <div role="alert" className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-muted">Generating your backwards plan...</div>
      ) : !plan || plan.tasks.length === 0 ? (
        <EmptyState
          icon={<Calendar className="w-6 h-6" />}
          title="No saved schemes in your planner"
          description="Save one or more schemes to generate a backwards document procurement schedule."
          action={
            <Link to="/explore">
              <Button size="md" variant="primary">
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
  );
};
