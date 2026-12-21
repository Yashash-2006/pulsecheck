import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, apiRequest } from '../api';
import { AppShell, StatusPill } from '../components/Layout';

interface MonitorSummary {
  id: string;
  name: string;
  lastStatus: string;
}

interface StatusPageItem {
  id: string;
  title: string;
  slug: string;
  createdAt: string;
  monitors: MonitorSummary[];
}

export function StatusPagesAdminPage() {
  const [pages, setPages] = useState<StatusPageItem[]>([]);
  const [monitors, setMonitors] = useState<MonitorSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const loadAll = useCallback(async () => {
    try {
      setError(null);
      const [spRes, monRes] = await Promise.all([
        apiRequest<{ statusPages: StatusPageItem[] }>('/api/status-pages'),
        apiRequest<{ monitors: MonitorSummary[] }>('/api/monitors'),
      ]);
      setPages(spRes.statusPages);
      setMonitors(monRes.monitors);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load status pages.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const toggleMonitor = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setSlug('');
    setSelectedIds([]);
    setFormError(null);
  };

  const startEdit = (page: StatusPageItem) => {
    setEditingId(page.id);
    setTitle(page.title);
    setSlug(page.slug);
    setSelectedIds(page.monitors.map((m) => m.id));
    setFormError(null);
    setSuccessMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessMsg(null);

    if (!title.trim()) {
      setFormError('Please enter a title for the status page.');
      return;
    }
    if (!slug.trim()) {
      setFormError('Please enter a unique URL slug (e.g. my-api).');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        slug: slug.trim().toLowerCase(),
        monitorIds: selectedIds,
      };
      if (editingId) {
        await apiRequest(`/api/status-pages/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setSuccessMsg('Status page updated.');
      } else {
        await apiRequest('/api/status-pages', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setSuccessMsg('Status page created.');
      }
      resetForm();
      await loadAll();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to save status page.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, pageTitle: string) => {
    if (!window.confirm(`Delete status page "${pageTitle}"?`)) return;
    try {
      await apiRequest(`/api/status-pages/${id}`, { method: 'DELETE' });
      if (editingId === id) resetForm();
      setSuccessMsg('Status page deleted.');
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not delete status page.');
    }
  };

  return (
    <AppShell>
      <div className="page-header">
        <div>
          <h1>Status pages</h1>
          <p>Publish a clean public page with 90-day uptime bars. Internal URLs are never shown.</p>
        </div>
      </div>

      {loading ? (
        <div className="loading-box">
          <div className="spinner" />
          Loading status pages...
        </div>
      ) : (
        <div className="grid-2" style={{ alignItems: 'start', gap: 24 }}>
          {/* Create / Edit form */}
          <form className="card form-stack" onSubmit={handleSubmit} noValidate>
            <h2 style={{ margin: 0, fontSize: 18 }}>
              {editingId ? 'Edit status page' : 'Create status page'}
            </h2>

            {formError && <div className="alert alert-error">{formError}</div>}
            {successMsg && <div className="alert alert-success">{successMsg}</div>}

            <div className="field">
              <label htmlFor="sp-title">Page title</label>
              <input
                id="sp-title"
                type="text"
                placeholder="Acme API Status"
                value={title}
                onChange={(e) => {
                  const val = e.target.value;
                  setTitle(val);
                  if (!editingId && !slug) {
                    const suggested = val
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '-')
                      .replace(/^-+|-+$/g, '')
                      .slice(0, 40);
                    if (suggested) setSlug(suggested);
                  }
                }}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="sp-slug">Unique slug</label>
              <input
                id="sp-slug"
                type="text"
                className="mono"
                placeholder="acme-status"
                value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase())}
                required
              />
              <span className="hint">
                Public URL: <span className="mono">/status/{slug || 'your-slug'}</span>
              </span>
            </div>

            <div className="field">
              <label>Monitors to display</label>
              {monitors.length === 0 ? (
                <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                  No monitors yet.{' '}
                  <Link to="/app/monitors/new" style={{ color: '#4ade80' }}>
                    Add one first
                  </Link>
                  .
                </p>
              ) : (
                <div className="stack-md" style={{ gap: 8 }}>
                  {monitors.map((m) => (
                    <label
                      className="checkbox-row"
                      key={m.id}
                      style={{ padding: '10px 12px', alignItems: 'center' }}
                    >
                      <input
                        type="checkbox"
                        style={{ marginTop: 0 }}
                        checked={selectedIds.includes(m.id)}
                        onChange={() => toggleMonitor(m.id)}
                      />
                      <span style={{ flex: 1, fontSize: 14, color: 'var(--text)' }}>{m.name}</span>
                      <StatusPill status={m.lastStatus} />
                    </label>
                  ))}
                </div>
              )}
            </div>

            <div className="row-wrap" style={{ justifyContent: 'flex-end' }}>
              {editingId && (
                <button type="button" className="btn btn-secondary" onClick={resetForm}>
                  Cancel
                </button>
              )}
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving...' : editingId ? 'Save changes' : 'Create status page'}
              </button>
            </div>
          </form>

          {/* List of status pages */}
          <div className="stack-md">
            {error && <div className="alert alert-error">{error}</div>}
            {pages.length === 0 ? (
              <div className="empty-state">
                <h3>No status pages yet</h3>
                <p>
                  Create your first public status page using the form to share uptime with users.
                </p>
              </div>
            ) : (
              pages.map((p) => (
                <div className="card stack-md" key={p.id}>
                  <div
                    className="row-wrap"
                    style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}
                  >
                    <div>
                      <h3 style={{ margin: '0 0 4px', fontSize: 17 }}>{p.title}</h3>
                      <div className="mono muted" style={{ fontSize: 13 }}>
                        /status/{p.slug}
                      </div>
                    </div>
                    <Link to={`/status/${p.slug}`} className="btn btn-secondary btn-sm">
                      Open public page ↗
                    </Link>
                  </div>

                  <div className="row-wrap" style={{ gap: 8 }}>
                    {p.monitors.length === 0 ? (
                      <span className="muted" style={{ fontSize: 13 }}>
                        No monitors selected.
                      </span>
                    ) : (
                      p.monitors.map((m) => (
                        <span
                          key={m.id}
                          style={{
                            fontSize: 12.5,
                            padding: '4px 10px',
                            borderRadius: 6,
                            border: '1px solid var(--border)',
                            background: 'var(--bg-elevated)',
                          }}
                        >
                          {m.name}
                        </span>
                      ))
                    )}
                  </div>

                  <div className="row-wrap" style={{ gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => startEdit(p)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => void handleDelete(p.id, p.title)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
