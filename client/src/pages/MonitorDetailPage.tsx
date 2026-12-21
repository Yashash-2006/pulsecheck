import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError, apiRequest } from '../api';
import { LatencyChart, type LatencyPoint } from '../components/LatencyChart';
import { AppShell, StatusPill } from '../components/Layout';
import {
  formatDateTime,
  formatDuration,
  formatMs,
  formatRelativeTime,
  formatUptime,
  intervalLabel,
} from '../format';

interface MonitorDetailResponse {
  monitor: {
    id: string;
    name: string;
    url: string;
    intervalMinutes: number;
    method: string;
    timeoutSeconds: number;
    expectedStatusCodes: string;
    failureThreshold: number;
    retries: number;
    followRedirects: boolean;
    alertEnabled: boolean;
    paused: boolean;
    lastStatus: string;
    lastResponseTimeMs: number | null;
    lastCheckedAt: string | null;
  };
  uptime: {
    h24: number | null;
    d7: number | null;
    d30: number | null;
    d90: number | null;
  };
  latency: {
    avgMs: number | null;
    p50Ms: number | null;
    p95Ms: number | null;
    sampleCount: number;
  };
  range: '24h' | '7d' | '30d' | '90d';
  chartPoints: LatencyPoint[];
  recentChecks: Array<{
    id: string;
    checkedAt: string;
    statusCode: number | null;
    responseTimeMs: number | null;
    isUp: boolean;
    isDegraded: boolean;
    error: string | null;
  }>;
  incidents: Array<{
    id: string;
    startedAt: string;
    resolvedAt: string | null;
    initialError: string | null;
    durationSeconds: number | null;
  }>;
}

export function MonitorDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [range, setRange] = useState<'24h' | '7d' | '30d' | '90d'>('24h');
  const [data, setData] = useState<MonitorDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const loadDetail = useCallback(
    async (selectedRange = range) => {
      if (!id) return;
      try {
        setError(null);
        const res = await apiRequest<MonitorDetailResponse>(
          `/api/monitors/${id}?range=${selectedRange}`
        );
        setData(res);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Unable to load monitor details.');
      } finally {
        setLoading(false);
      }
    },
    [id, range]
  );

  useEffect(() => {
    void loadDetail(range);
  }, [loadDetail, range]);

  const handleRunNow = async () => {
    if (!id) return;
    setBusyAction('check');
    setActionMessage(null);
    try {
      const res = await apiRequest<{
        monitorStatus: string;
        check: { responseTimeMs: number | null };
      }>(`/api/monitors/${id}/check`, { method: 'POST' });
      setActionMessage(
        `Check complete: ${res.monitorStatus.toUpperCase()}${
          res.check.responseTimeMs !== null ? ` (${res.check.responseTimeMs} ms)` : ''
        }`
      );
      await loadDetail(range);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not run check right now.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleTogglePause = async () => {
    if (!id) return;
    setBusyAction('pause');
    setActionMessage(null);
    try {
      const res = await apiRequest<{ monitor: { paused: boolean } }>(`/api/monitors/${id}/pause`, {
        method: 'POST',
      });
      setActionMessage(res.monitor.paused ? 'Monitor paused.' : 'Monitor resumed.');
      await loadDetail(range);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update monitor status.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDelete = async () => {
    if (!id) return;
    setBusyAction('delete');
    try {
      await apiRequest(`/api/monitors/${id}`, { method: 'DELETE' });
      navigate('/app');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not delete monitor.');
      setConfirmDelete(false);
      setBusyAction(null);
    }
  };

  return (
    <AppShell>
      <Link to="/app" className="breadcrumb">
        ← Back to monitors
      </Link>

      {loading ? (
        <div className="loading-box">
          <div className="spinner" />
          Loading monitor details...
        </div>
      ) : error && !data ? (
        <div className="card stack-md">
          <div className="alert alert-error">{error}</div>
          <div>
            <Link to="/app" className="btn btn-secondary btn-sm">
              Back to dashboard
            </Link>
          </div>
        </div>
      ) : data ? (
        <div className="stack-lg">
          {/* Header */}
          <div className="page-header" style={{ marginBottom: 0 }}>
            <div style={{ minWidth: 0, flex: '1 1 280px' }}>
              <div className="row-wrap" style={{ gap: 12, marginBottom: 6 }}>
                <h1>{data.monitor.name}</h1>
                <StatusPill status={data.monitor.paused ? 'paused' : data.monitor.lastStatus} />
              </div>
              <div className="monitor-url" style={{ fontSize: 13.5 }}>
                {data.monitor.method} · {data.monitor.url}
              </div>
              <div className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>
                Every {intervalLabel(data.monitor.intervalMinutes)} · Expects{' '}
                <span className="mono">{data.monitor.expectedStatusCodes}</span> · Last check{' '}
                {formatRelativeTime(data.monitor.lastCheckedAt)}
              </div>
            </div>

            <div className="row-wrap">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleTogglePause}
                disabled={busyAction !== null}
              >
                {data.monitor.paused ? 'Resume' : 'Pause'}
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleRunNow}
                disabled={busyAction !== null}
              >
                {busyAction === 'check' ? 'Checking...' : 'Run check now'}
              </button>
              <Link
                to={`/app/monitors/${data.monitor.id}/edit`}
                className="btn btn-secondary btn-sm"
              >
                Edit
              </Link>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => setConfirmDelete(true)}
                disabled={busyAction !== null}
              >
                Delete
              </button>
            </div>
          </div>

          {error && <div className="alert alert-error">{error}</div>}
          {actionMessage && <div className="alert alert-success">{actionMessage}</div>}

          {/* Uptime row */}
          <div className="grid-4">
            <div className="stat-card">
              <div className="stat-label">Uptime 24h</div>
              <div className="stat-value">{formatUptime(data.uptime.h24)}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Uptime 7d</div>
              <div className="stat-value">{formatUptime(data.uptime.d7)}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Uptime 30d</div>
              <div className="stat-value">{formatUptime(data.uptime.d30)}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Uptime 90d</div>
              <div className="stat-value">{formatUptime(data.uptime.d90)}</div>
            </div>
          </div>

          {/* Latency stats + chart */}
          <div className="card stack-md">
            <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 17 }}>Response times</h2>
                <span className="muted" style={{ fontSize: 12.5 }}>
                  Nearest-rank percentiles on successful checks ({data.latency.sampleCount} samples)
                </span>
              </div>
              <div className="tabs" role="tablist" aria-label="Time range">
                {(['24h', '7d', '30d', '90d'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    role="tab"
                    aria-selected={range === r}
                    className={`tab-btn ${range === r ? 'active' : ''}`}
                    onClick={() => setRange(r)}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid-3">
              <div
                style={{
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border)',
                  borderRadius: 8,
                  padding: '12px 16px',
                }}
              >
                <div className="stat-label" style={{ marginBottom: 2 }}>
                  Average
                </div>
                <div className="mono" style={{ fontSize: 20, fontWeight: 600 }}>
                  {formatMs(data.latency.avgMs)}
                </div>
              </div>
              <div
                style={{
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border)',
                  borderRadius: 8,
                  padding: '12px 16px',
                }}
              >
                <div className="stat-label" style={{ marginBottom: 2 }}>
                  P50
                </div>
                <div className="mono" style={{ fontSize: 20, fontWeight: 600 }}>
                  {formatMs(data.latency.p50Ms)}
                </div>
              </div>
              <div
                style={{
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border)',
                  borderRadius: 8,
                  padding: '12px 16px',
                }}
              >
                <div className="stat-label" style={{ marginBottom: 2 }}>
                  P95
                </div>
                <div className="mono" style={{ fontSize: 20, fontWeight: 600 }}>
                  {formatMs(data.latency.p95Ms)}
                </div>
              </div>
            </div>

            <LatencyChart points={data.chartPoints} />
          </div>

          {/* Incidents */}
          <div className="card stack-md">
            <h2 style={{ margin: 0, fontSize: 17 }}>Incidents</h2>
            {data.incidents.length === 0 ? (
              <p className="muted" style={{ margin: 0, fontSize: 14 }}>
                No incidents recorded for this monitor.
              </p>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Status</th>
                      <th>Started</th>
                      <th>Resolved</th>
                      <th>Duration</th>
                      <th>Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.incidents.map((inc) => (
                      <tr key={inc.id}>
                        <td>
                          <StatusPill status={inc.resolvedAt ? 'up' : 'down'} />
                        </td>
                        <td className="mono">{formatDateTime(inc.startedAt)}</td>
                        <td className="mono">
                          {inc.resolvedAt ? formatDateTime(inc.resolvedAt) : 'Ongoing'}
                        </td>
                        <td className="mono">{formatDuration(inc.durationSeconds)}</td>
                        <td className="wrap muted">{inc.initialError || 'Check failed'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Recent checks table */}
          <div className="card stack-md">
            <h2 style={{ margin: 0, fontSize: 17 }}>Recent checks</h2>
            {data.recentChecks.length === 0 ? (
              <p className="muted" style={{ margin: 0, fontSize: 14 }}>
                No checks stored yet. Click &ldquo;Run check now&rdquo; to trigger one immediately.
              </p>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Result</th>
                      <th>Status code</th>
                      <th>Response time</th>
                      <th>Error</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentChecks.map((c) => {
                      const st = !c.isUp ? 'down' : c.isDegraded ? 'degraded' : 'up';
                      return (
                        <tr key={c.id}>
                          <td className="mono">{formatDateTime(c.checkedAt)}</td>
                          <td>
                            <StatusPill status={st} />
                          </td>
                          <td className="mono">{c.statusCode ?? '-'}</td>
                          <td className="mono">{formatMs(c.responseTimeMs)}</td>
                          <td className="wrap muted">{c.error || '-'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* Confirm delete modal */}
      {confirmDelete && data && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
        >
          <div className="modal-card">
            <h3 id="delete-modal-title">Delete &ldquo;{data.monitor.name}&rdquo;?</h3>
            <p>
              This permanently removes this monitor along with its check history and incidents. This
              action cannot be undone.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setConfirmDelete(false)}
                disabled={busyAction === 'delete'}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={handleDelete}
                disabled={busyAction === 'delete'}
              >
                {busyAction === 'delete' ? 'Deleting...' : 'Delete monitor'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
