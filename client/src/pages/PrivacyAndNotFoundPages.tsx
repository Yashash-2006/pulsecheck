import React from 'react';
import { Link } from 'react-router-dom';
import { Footer, PublicHeader } from '../components/Layout';

export function PrivacyPage() {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <PublicHeader />
      <main className="page-main" style={{ flex: 1 }}>
        <div className="container" style={{ maxWidth: 740 }}>
          <div className="card stack-md">
            <h1 style={{ margin: 0, fontSize: 28, letterSpacing: '-0.02em' }}>Privacy Policy</h1>
            <p className="muted" style={{ margin: 0 }}>
              PulseCheck is built to collect only the minimum data needed to monitor your APIs and
              notify you when something goes down.
            </p>
            <div>
              <h2 style={{ fontSize: 17, margin: '8px 0 6px' }}>What we store</h2>
              <ul className="muted" style={{ margin: 0, paddingLeft: 20, lineHeight: 1.7 }}>
                <li>Your account email, optional name, and a salted bcrypt password hash.</li>
                <li>
                  Monitor settings you create (name, URL, interval, HTTP method, timeout,
                  thresholds).
                </li>
                <li>
                  Check results (timestamp, HTTP status code, response time, pass/fail, short error
                  text).
                </li>
                <li>
                  Incidents opened and resolved for your monitors, and alert email delivery logs.
                </li>
              </ul>
            </div>
            <div>
              <h2 style={{ fontSize: 17, margin: '8px 0 6px' }}>What we never read or share</h2>
              <ul className="muted" style={{ margin: 0, paddingLeft: 20, lineHeight: 1.7 }}>
                <li>PulseCheck never reads or stores HTTP response bodies from your endpoints.</li>
                <li>
                  Public status pages only show monitor names, statuses, 90-day uptime bars, and
                  incident times—never URLs or account details.
                </li>
                <li>
                  Sessions use HTTP-only cookies strictly for authentication; there are no tracking
                  cookies or third-party ad scripts.
                </li>
              </ul>
            </div>
            <div>
              <h2 style={{ fontSize: 17, margin: '8px 0 6px' }}>Data retention</h2>
              <p className="muted" style={{ margin: 0 }}>
                Check records older than 90 days are deleted automatically once a day. Deleting a
                monitor immediately removes its check history and incident records.
              </p>
            </div>
            <div style={{ paddingTop: 8 }}>
              <Link to="/" className="btn btn-secondary btn-sm">
                ← Back to home
              </Link>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <PublicHeader />
      <main className="auth-wrap" style={{ flex: 1 }}>
        <div className="empty-state" style={{ maxWidth: 460, width: '100%' }}>
          <div
            className="mono text-green"
            style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}
          >
            404
          </div>
          <h3>We could not find that page</h3>
          <p>The link may be outdated or the page may have been moved.</p>
          <div className="row-wrap" style={{ justifyContent: 'center' }}>
            <Link to="/" className="btn btn-primary">
              Go home
            </Link>
            <Link to="/app" className="btn btn-secondary">
              Open dashboard
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
