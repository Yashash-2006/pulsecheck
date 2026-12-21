import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError, apiRequest } from '../api';
import { BrandLogo, Footer, StatusPill } from '../components/Layout';
import { formatDateTime, formatDuration, formatUptime } from '../format';

interface DayBucket {
  date: string;
  status: 'up' | 'degraded' | 'down' | 'nodata';
  totalChecks: number;
  upChecks: number;
  degradedChecks: number;
  downChecks: number;
  uptimePercent: number | null;
}

interface PublicStatusResponse {
  title: string;
  slug: string;
  updatedAt: string;
  overallStatus: 'operational' | 'degraded';
  overallMessage: string;
  monitors: Array<{
    key: string;
    name: string;
    status: string;
    uptime90d: number | null;
    days: DayBucket[];
  }>;
  incidents: Array<{
    id: string;
    serviceName: string;
    startedAt: string;
    resolvedAt: string | null;
    isOpen: boolean;
    durationSeconds: number | null;
  }>;
}

export function PublicStatusPage() {
  const { slug } = useParams<{ slug: string }>();
  const [data, setData] = useState<PublicStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    if (!slug) return;
    try {
      setError(null);
      const res = await apiRequest<PublicStatusResponse>(`/api/public/status/${slug}`);
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load this status page.');
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void loadStatus();
    const timer = setInterval(() => {
      void loadStatus();
    }, 60_000);
    return () => clearInterval(timer);
  }, [loadStatus]);

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header className="topbar">
        <div className="container topbar-inner">
          <Link to="/">
            <BrandLogo />
          </Link>
          <span className="muted mono" style={{ fontSize: 12.5 }}>
            Public status
          </span>
        </div>
      </header>

      <main className="page-main" style={{ flex: 1 }}>
        <div className="container" style={{ maxWidth: 880 }}>
          {loading ? (
            <div className="loading-box">
              <div className="spinner" />
              Loading live status...
            </div>
          ) : error ? (
            <div className="empty-state">
              <h3>Status page unavailable</h3>
              <p>{error}</p>
              <Link to="/" className="btn btn-secondary">
                Back to PulseCheck
              </Link>
            </div>
          ) : data ? (
            <div className="stack-lg">
              <div>
                <h1 style={{ margin: '0 0 6px', fontSize: 30, letterSpacing: '-0.025em' }}>
                  {data.title}
                </h1>
                <p className="muted mono" style={{ margin: 0, fontSize: 12.5 }}>
                  Last updated {formatDateTime(data.updatedAt)}
                </p>
              </div>

              <div className={`status-banner ${data.overallStatus}`}>
                <div
                  style={{
                    width: 14,
                    height: 14,
                    borderRadius: 999,
                    background: data.overallStatus === 'operational' ? '#22c55e' : '#ef4444',
                    flexShrink: 0,
                  }}
                />
                <div>
                  <h2>{data.overallMessage}</h2>
                  <p>
                    {data.overallStatus === 'operational'
                      ? 'Every monitored component is responding normally.'
                      : 'At least one monitored service is experiencing slowdowns or downtime.'}
                  </p>
                </div>
              </div>

              {/* Services + 90-day bars */}
              <div className="stack-md">
                {data.monitors.length === 0 ? (
                  <div className="empty-state">
                    <h3>No services listed yet</h3>
                    <p>This status page does not have any monitors attached yet.</p>
                  </div>
                ) : (
                  data.monitors.map((m) => (
                    <div className="card-compact" key={m.key}>
                      <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                        <strong style={{ fontSize: 16 }}>{m.name}</strong>
                        <StatusPill status={m.status} />
                      </div>

                      <div className="uptime-90-bar" aria-label={`${m.name} 90-day uptime history`}>
                        {m.days.map((day) => {
                          const tip =
                            day.status === 'nodata'
                              ? `${day.date}: No data`
                              : `${day.date}: ${formatUptime(day.uptimePercent)} (${day.upChecks}/${day.totalChecks} up${
                                  day.degradedChecks > 0 ? `, ${day.degradedChecks} slow` : ''
                                })`;
                          return (
                            <span
                              key={day.date}
                              className={`uptime-90-block ${day.status}`}
                              title={tip}
                            />
                          );
                        })}
                      </div>

                      <div className="uptime-axis">
                        <span>90 days ago</span>
                        <span className="mono">{formatUptime(m.uptime90d)} uptime</span>
                        <span>Today</span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Legend */}
              <div className="row-wrap muted" style={{ fontSize: 12, gap: 18 }}>
                <span className="row-wrap" style={{ gap: 6 }}>
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 2,
                      background: '#22c55e',
                      display: 'inline-block',
                    }}
                  />
                  Operational
                </span>
                <span className="row-wrap" style={{ gap: 6 }}>
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 2,
                      background: '#f59e0b',
                      display: 'inline-block',
                    }}
                  />
                  Degraded
                </span>
                <span className="row-wrap" style={{ gap: 6 }}>
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 2,
                      background: '#ef4444',
                      display: 'inline-block',
                    }}
                  />
                  Downtime
                </span>
                <span className="row-wrap" style={{ gap: 6 }}>
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 2,
                      background: '#222931',
                      display: 'inline-block',
                    }}
                  />
                  No data
                </span>
              </div>

              {/* Incident history */}
              <div className="card stack-md">
                <h2 style={{ margin: 0, fontSize: 18 }}>Incident history</h2>
                {data.incidents.length === 0 ? (
                  <p className="muted" style={{ margin: 0, fontSize: 14 }}>
                    No incidents reported in the last 90 days.
                  </p>
                ) : (
                  <div className="stack-md" style={{ gap: 12 }}>
                    {data.incidents.map((inc) => (
                      <div
                        key={inc.id}
                        style={{
                          paddingBottom: 12,
                          borderBottom: '1px solid var(--border)',
                          display: 'flex',
                          flexWrap: 'wrap',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 10,
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 600 }}>{inc.serviceName}</div>
                          <div className="muted mono" style={{ fontSize: 12.5 }}>
                            Started {formatDateTime(inc.startedAt)}
                            {inc.resolvedAt ? ` · Resolved ${formatDateTime(inc.resolvedAt)}` : ''}
                          </div>
                        </div>
                        <div className="row-wrap" style={{ gap: 10 }}>
                          <span className="muted mono" style={{ fontSize: 12.5 }}>
                            {formatDuration(inc.durationSeconds)}
                          </span>
                          <StatusPill status={inc.isOpen ? 'down' : 'up'} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </main>
      <Footer />
    </div>
  );
}
