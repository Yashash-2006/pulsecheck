import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, apiRequest } from '../api';
import { AppShell, StatusPill } from '../components/Layout';
import { formatDateTime, formatDuration } from '../format';

interface IncidentItem {
  id: string;
  monitorId: string;
  monitorName: string;
  monitorUrl: string;
  startedAt: string;
  resolvedAt: string | null;
  initialError: string | null;
  isOpen: boolean;
  durationSeconds: number | null;
}

export function IncidentsPage() {
  const [filter, setFilter] = useState<'all' | 'open' | 'resolved'>('all');
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadIncidents = useCallback(
    async (statusFilter = filter) => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiRequest<{ incidents: IncidentItem[] }>(
          `/api/incidents?status=${statusFilter}`
        );
        setIncidents(res.incidents);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Unable to load incidents.');
      } finally {
        setLoading(false);
      }
    },
    [filter]
  );

  useEffect(() => {
    void loadIncidents(filter);
  }, [filter, loadIncidents]);

  return (
    <AppShell>
      <div className="page-header">
        <div>
          <h1>Incidents</h1>
          <p>Outages detected across your monitors, newest first.</p>
        </div>

        <div className="tabs" role="tablist" aria-label="Incident filter">
          {(['all', 'open', 'resolved'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={filter === tab}
              className={`tab-btn ${filter === tab ? 'active' : ''}`}
              onClick={() => setFilter(tab)}
            >
              {tab === 'all' ? 'All' : tab === 'open' ? 'Open' : 'Resolved'}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="loading-box">
          <div className="spinner" />
          Loading incidents...
        </div>
      ) : error ? (
        <div className="card stack-md">
          <div className="alert alert-error">{error}</div>
          <div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void loadIncidents(filter)}
            >
              Try again
            </button>
          </div>
        </div>
      ) : incidents.length === 0 ? (
        <div className="empty-state">
          <h3>
            {filter === 'open'
              ? 'No open incidents'
              : filter === 'resolved'
                ? 'No resolved incidents yet'
                : 'No incidents recorded'}
          </h3>
          <p>
            {filter === 'open'
              ? 'Everything you monitor is currently healthy.'
              : 'When a monitor hits its consecutive failure limit, it will appear here.'}
          </p>
        </div>
      ) : (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Status</th>
                  <th>Monitor</th>
                  <th>Started</th>
                  <th>Resolved</th>
                  <th>Duration</th>
                  <th>Reason</th>
                </tr>
              </thead>
              <tbody>
                {incidents.map((inc) => (
                  <tr key={inc.id}>
                    <td>
                      <StatusPill status={inc.isOpen ? 'down' : 'up'} />
                    </td>
                    <td>
                      <Link
                        to={`/app/monitors/${inc.monitorId}`}
                        style={{ fontWeight: 600, color: '#e8ecf1' }}
                      >
                        {inc.monitorName}
                      </Link>
                      <div className="monitor-url" style={{ maxWidth: 260, fontSize: 12 }}>
                        {inc.monitorUrl}
                      </div>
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
        </div>
      )}
    </AppShell>
  );
}
