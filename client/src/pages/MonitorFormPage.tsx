import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError, apiRequest } from '../api';
import { AppShell } from '../components/Layout';

const INTERVAL_OPTIONS = [
  { value: 5, label: '5 minutes' },
  { value: 10, label: '10 minutes' },
  { value: 30, label: '30 minutes' },
  { value: 60, label: '1 hour' },
  { value: 360, label: '6 hours' },
  { value: 1440, label: '24 hours' },
];

interface MonitorFormState {
  name: string;
  url: string;
  intervalMinutes: number;
  method: 'GET' | 'HEAD';
  timeoutSeconds: number;
  expectedStatusCodes: string;
  failureThreshold: number;
  retries: number;
  followRedirects: boolean;
  alertEnabled: boolean;
}

const DEFAULT_FORM: MonitorFormState = {
  name: '',
  url: '',
  intervalMinutes: 5,
  method: 'GET',
  timeoutSeconds: 10,
  expectedStatusCodes: '200-299',
  failureThreshold: 3,
  retries: 1,
  followRedirects: false,
  alertEnabled: true,
};

export function MonitorFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [form, setForm] = useState<MonitorFormState>(DEFAULT_FORM);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isEdit || !id) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await apiRequest<{ monitor: MonitorFormState }>(`/api/monitors/${id}`);
        if (!cancelled) {
          setForm({
            name: res.monitor.name,
            url: res.monitor.url,
            intervalMinutes: res.monitor.intervalMinutes,
            method: res.monitor.method === 'HEAD' ? 'HEAD' : 'GET',
            timeoutSeconds: res.monitor.timeoutSeconds,
            expectedStatusCodes: res.monitor.expectedStatusCodes,
            failureThreshold: res.monitor.failureThreshold,
            retries: res.monitor.retries,
            followRedirects: Boolean(res.monitor.followRedirects),
            alertEnabled: Boolean(res.monitor.alertEnabled),
          });
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : 'Unable to load monitor.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, isEdit]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!form.name.trim()) {
      setError('Please enter a name for this monitor.');
      return;
    }
    if (!form.url.trim()) {
      setError('Please enter a public http:// or https:// URL.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...form,
        name: form.name.trim(),
        url: form.url.trim(),
        expectedStatusCodes: form.expectedStatusCodes.trim() || '200-299',
        intervalMinutes: Number(form.intervalMinutes),
        timeoutSeconds: Number(form.timeoutSeconds),
        failureThreshold: Number(form.failureThreshold),
        retries: Number(form.retries),
      };

      if (isEdit && id) {
        await apiRequest(`/api/monitors/${id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        navigate(`/app/monitors/${id}`);
      } else {
        const res = await apiRequest<{ monitor: { id: string } }>('/api/monitors', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        navigate(`/app/monitors/${res.monitor.id}`);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save monitor.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell>
      <div style={{ maxWidth: 700 }}>
        <Link to={isEdit && id ? `/app/monitors/${id}` : '/app'} className="breadcrumb">
          ← {isEdit ? 'Back to monitor' : 'Back to monitors'}
        </Link>

        <div className="page-header" style={{ marginBottom: 20 }}>
          <div>
            <h1>{isEdit ? 'Edit monitor' : 'Add monitor'}</h1>
            <p>Saving runs a live check immediately so you can confirm everything works.</p>
          </div>
        </div>

        {loading ? (
          <div className="loading-box">
            <div className="spinner" />
            Loading monitor settings...
          </div>
        ) : (
          <form className="card form-stack" onSubmit={handleSubmit} noValidate>
            {error && (
              <div className="alert alert-error" role="alert">
                {error}
              </div>
            )}

            <div className="field">
              <label htmlFor="m-name">Monitor name</label>
              <input
                id="m-name"
                type="text"
                placeholder="Checkout API"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="m-url">URL</label>
              <input
                id="m-url"
                type="url"
                className="mono"
                placeholder="https://example.com"
                value={form.url}
                onChange={(e) => setForm({ ...form, url: e.target.value })}
                required
              />
              <span className="hint">
                Public http:// or https:// URLs only. Private, localhost, and reserved IP addresses
                are blocked.
              </span>
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="m-interval">Check interval</label>
                <select
                  id="m-interval"
                  value={form.intervalMinutes}
                  onChange={(e) => setForm({ ...form, intervalMinutes: Number(e.target.value) })}
                >
                  {INTERVAL_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="m-method">HTTP method</label>
                <select
                  id="m-method"
                  value={form.method}
                  onChange={(e) =>
                    setForm({ ...form, method: e.target.value === 'HEAD' ? 'HEAD' : 'GET' })
                  }
                >
                  <option value="GET">GET</option>
                  <option value="HEAD">HEAD</option>
                </select>
              </div>
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="m-timeout">Timeout (seconds)</label>
                <input
                  id="m-timeout"
                  type="number"
                  min={1}
                  max={30}
                  value={form.timeoutSeconds}
                  onChange={(e) => setForm({ ...form, timeoutSeconds: Number(e.target.value) })}
                />
                <span className="hint">Between 1 and 30 seconds.</span>
              </div>

              <div className="field">
                <label htmlFor="m-status">Expected status codes</label>
                <input
                  id="m-status"
                  type="text"
                  className="mono"
                  placeholder="200-299"
                  value={form.expectedStatusCodes}
                  onChange={(e) => setForm({ ...form, expectedStatusCodes: e.target.value })}
                />
                <span className="hint">e.g. 200-299 or 200,204</span>
              </div>
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="m-failures">Failures before incident</label>
                <input
                  id="m-failures"
                  type="number"
                  min={1}
                  max={10}
                  value={form.failureThreshold}
                  onChange={(e) => setForm({ ...form, failureThreshold: Number(e.target.value) })}
                />
                <span className="hint">Consecutive failures required to open an incident.</span>
              </div>

              <div className="field">
                <label htmlFor="m-retries">Retries per check</label>
                <select
                  id="m-retries"
                  value={form.retries}
                  onChange={(e) => setForm({ ...form, retries: Number(e.target.value) })}
                >
                  <option value={0}>0 retries</option>
                  <option value={1}>1 retry</option>
                  <option value={2}>2 retries</option>
                </select>
                <span className="hint">Retried before recording a failed check.</span>
              </div>
            </div>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={form.followRedirects}
                onChange={(e) => setForm({ ...form, followRedirects: e.target.checked })}
              />
              <div>
                <strong>Follow redirects</strong>
                <span>
                  Off by default. When on, each redirect hop is re-checked for safety (max 5).
                </span>
              </div>
            </label>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={form.alertEnabled}
                onChange={(e) => setForm({ ...form, alertEnabled: e.target.checked })}
              />
              <div>
                <strong>Send email alerts</strong>
                <span>
                  Email once when an incident opens and once when it resolves (max 10/day per
                  account).
                </span>
              </div>
            </label>

            <div className="row-wrap" style={{ justifyContent: 'flex-end', paddingTop: 6 }}>
              <Link
                to={isEdit && id ? `/app/monitors/${id}` : '/app'}
                className="btn btn-secondary"
              >
                Cancel
              </Link>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving
                  ? 'Saving & running check...'
                  : isEdit
                    ? 'Save changes'
                    : 'Save & run first check'}
              </button>
            </div>
          </form>
        )}
      </div>
    </AppShell>
  );
}
