import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, apiRequest } from '../api';
import { AppShell, StatusPill } from '../components/Layout';
import { formatDateTime, formatMs, formatUptime } from '../format';

interface RecentCheckItem {
  id: string;
  checkedAt: string;
  status: 'up' | 'degraded' | 'down';
  statusCode: number | null;
  responseTimeMs: number | null;
  error: string | null;
}

interface MonitorItem {
  id: string;
  name: string;
  url: string;
  intervalMinutes: number;
  paused: boolean;
  lastStatus: string;
  lastResponseTimeMs: number | null;
  lastCheckedAt: string | null;
  hasOpenIncident: boolean;
  recentChecks: RecentCheckItem[];
}

interface DashboardResponse {
  summary: {
    totalMonitors: number;
    maxMonitors: number;
    uptime24h: number | null;
    activeIncidents: number;
  };
  monitors: MonitorItem[];
}

export function DashboardPage() {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      setError(null);
      const res = await apiRequest<DashboardResponse>('/api/monitors');
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load monitors right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
    const timer = setInterval(() => {
      void loadDashboard();
    }, 30_000);
    return () => clearInterval(timer);
  }, [loadDashboard]);

  return (
    <AppShell>
      <div className="page-header">
        <div>
          <h1>Monitors</h1>
          <p>Live status and recent response times across your APIs.</p>
        </div>
        <Link to="/app/monitors/new" className="btn btn-primary">
          + Add monitor
        </Link>
      </div>

      {loading ? (
        <div className="loading-box">
          <div className="spinner" />
          Loading your monitors...
        </div>
      ) : error ? (
        <div className="card stack-md">
          <div className="alert alert-error">{error}</div>
          <div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void loadDashboard()}
            >
              Try again
            </button>
          </div>
        </div>
      ) : data ? (
        <div className="stack-lg">
          {/* Top stats */}
          <div className="grid-3">
            <div className="stat-card">
              <div className="stat-label">Monitors</div>
              <div className="stat-value">
                {data.summary.totalMonitors}
                <span className="muted" style={{ fontSize: 15, fontWeight: 400 }}>
                  {' '}
                  / {data.summary.maxMonitors}
                </span>
              </div>
              <div className="stat-sub">Active endpoints configured</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Uptime 24h</div>
              <div className="stat-value">{formatUptime(data.summary.uptime24h)}</div>
              <div className="stat-sub">Successful checks over total</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Active incidents</div>
              <div
                className={`stat-value ${data.summary.activeIncidents > 0 ? 'text-red' : 'text-green'}`}
              >
                {data.summary.activeIncidents}
              </div>
              <div className="stat-sub">
                {data.summary.activeIncidents > 0 ? (
                  <Link
                    to="/app/incidents"
                    style={{ color: '#fca5a5', textDecoration: 'underline' }}
                  >
                    View open incidents
                  </Link>
                ) : (
                  'All monitored services healthy'
                )}
              </div>
            </div>
          </div>

          {/* Monitor list */}
          {data.monitors.length === 0 ? (
            <div className="empty-state">
              <h3>No monitors yet</h3>
              <p>
                Add your first HTTP or HTTPS endpoint to start tracking uptime, latency, and
                incidents.
              </p>
              <Link to="/app/monitors/new" className="btn btn-primary">
                Add monitor
              </Link>
            </div>
          ) : (
            <div className="monitor-list">
              {data.monitors.map((m) => {
                // Pad to 30 slots on the left so bars align cleanly
                const emptySlots = Math.max(0, 30 - m.recentChecks.length);
                return (
                  <Link to={`/app/monitors/${m.id}`} className="monitor-row" key={m.id}>
                    <div className="monitor-name">
                      <span>{m.name}</span>
                      {m.paused && (
                        <span
                          className="pill pill-paused"
                          style={{ fontSize: 11, padding: '2px 7px' }}
                        >
                          Paused
                        </span>
                      )}
                    </div>
                    <div className="monitor-url monitor-row-url">{m.url}</div>
                    <div className="mono" style={{ fontSize: 13.5, color: '#e8ecf1' }}>
                      {formatMs(m.lastResponseTimeMs)}
                    </div>
                    <div>
                      <StatusPill status={m.paused ? 'paused' : m.lastStatus} />
                    </div>
                    <div
                      className="spark-bars monitor-row-bars"
                      title="Last 30 checks (oldest to newest)"
                      aria-label="Last 30 checks"
                    >
                      {Array.from({ length: emptySlots }).map((_, idx) => (
                        <span className="spark-bar" key={`e-${idx}`} title="No check yet" />
                      ))}
                      {m.recentChecks.map((c) => (
                        <span
                          key={c.id}
                          className={`spark-bar ${c.status}`}
                          title={`${formatDateTime(c.checkedAt)} · ${c.status.toUpperCase()}${
                            c.statusCode ? ` (${c.statusCode})` : ''
                          }${c.responseTimeMs !== null ? ` · ${c.responseTimeMs} ms` : ''}${
                            c.error ? ` · ${c.error}` : ''
                          }`}
                        />
                      ))}
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      ) : null}
    </AppShell>
  );
}
