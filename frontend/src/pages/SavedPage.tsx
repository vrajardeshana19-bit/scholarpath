import React, { useEffect, useState } from 'react';
import { PageHeader } from '../components/layout/PageHeader';
import { EmptyState } from '../components/common/EmptyState';
import { Card, CardContent, CardHeader, CardTitle } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Bookmark, Trash2, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { workflowService, SavedSchemeItem, SavedStatus } from '../services/workflowService';

const STATUS_OPTIONS: SavedStatus[] = [
  'Interested',
  'Preparing',
  'Applied',
  'Submitted',
  'Awaiting result',
  'Completed'
];

export const SavedPage: React.FC = () => {
  const [items, setItems] = useState<SavedSchemeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isDemoFallback, setIsDemoFallback] = useState(false);

  const loadSaved = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await workflowService.getSaved();
      setItems(res.saved);
      setIsDemoFallback(res.isDemoFallback);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load saved schemes');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSaved();
  }, []);

  const handleStatusChange = async (slug: string, status: SavedStatus, note: string | null) => {
    try {
      const updated = await workflowService.saveScheme(slug, note, status);
      setItems((prev) => prev.map((i) => (i.schemeSlug === slug ? updated : i)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  const handleNoteBlur = async (slug: string, note: string, status: SavedStatus) => {
    try {
      const updated = await workflowService.saveScheme(slug, note, status);
      setItems((prev) => prev.map((i) => (i.schemeSlug === slug ? updated : i)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save note');
    }
  };

  const handleRemove = async (slug: string) => {
    try {
      await workflowService.removeSaved(slug);
      setItems((prev) => prev.filter((i) => i.schemeSlug !== slug));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove scheme');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Saved Schemes"
        subtitle="Bookmark schemes you are actively preparing documents for or tracking."
      />

      {isDemoFallback && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs text-amber-900">
          Offline mode: saved schemes are stored locally in your browser until backend connection is restored.
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-muted">Loading saved schemes...</div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bookmark className="w-6 h-6" />}
          title="No saved schemes yet"
          description="Save schemes while browsing the directory or reviewing your eligibility receipt."
          action={
            <Link to="/explore">
              <Button size="md" variant="primary">
                Explore Scheme Directory
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4">
          {items.map((item) => (
            <Card key={item.schemeSlug}>
              <CardHeader className="flex flex-row items-start justify-between gap-4">
                <div>
                  <CardTitle className="text-base">
                    <Link to={`/schemes/${item.schemeSlug}`} className="hover:underline inline-flex items-center gap-1.5">
                      {item.schemeSlug}
                      <ExternalLink className="w-3.5 h-3.5 text-muted" />
                    </Link>
                  </CardTitle>
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${item.schemeSlug}`}
                  onClick={() => void handleRemove(item.schemeSlug)}
                  className="text-muted hover:text-red-600 p-1 rounded"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor={`status-${item.schemeSlug}`} className="block text-xs font-medium text-muted mb-1">
                    Preparation Status
                  </label>
                  <select
                    id={`status-${item.schemeSlug}`}
                    value={item.status}
                    onChange={(e) => void handleStatusChange(item.schemeSlug, e.target.value as SavedStatus, item.note)}
                    className="w-full rounded-md border border-line bg-white px-3 py-1.5 text-sm"
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor={`note-${item.schemeSlug}`} className="block text-xs font-medium text-muted mb-1">
                    Personal Note
                  </label>
                  <input
                    id={`note-${item.schemeSlug}`}
                    type="text"
                    defaultValue={item.note ?? ''}
                    placeholder="Add a reminder or checklist note..."
                    onBlur={(e) => void handleNoteBlur(item.schemeSlug, e.target.value, item.status)}
                    className="w-full rounded-md border border-line bg-white px-3 py-1.5 text-sm"
                  />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
