import React from 'react';
import { Link } from 'react-router-dom';
import { Footer, PublicHeader, StatusPill } from '../components/Layout';

const SAMPLE_MONITORS = [
  {
    name: 'Checkout API',
    url: 'https://api.acme.dev/v1/checkout',
    ms: '124 ms',
    status: 'up',
    pattern: 'uuuuuuuuuuuuuuuuuuuuuuuuuuuuuu',
  },
  {
    name: 'Auth service',
    url: 'https://auth.acme.dev/health',
    ms: '1380 ms',
    status: 'degraded',
    pattern: 'uuuuuuuuuuuuuuuuuudddddddddddd',
  },
  {
    name: 'Partner webhook',
    url: 'https://hooks.partner.io/events',
    ms: '-',
    status: 'down',
    pattern: 'uuuuuuuuuuuuuuuuuuuuuuuuxxxxxx',
  },
  {
    name: 'Search index',
    url: 'https://search.acme.dev/ping',
    ms: '182 ms',
    status: 'up',
    pattern: 'uuuuuuuuuuuuxuuuuuuuuuuuuuuuuu',
  },
];

const FEATURES = [
  {
    title: 'Scheduled API checks',
    desc: 'Check any public HTTP or HTTPS endpoint every 5 minutes to 24 hours using GET or HEAD with custom status ranges and retries.',
    icon: (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    title: 'P50 & P95 latency tracking',
    desc: 'Spot slowdowns before hard outages. Nearest-rank percentiles track real response times and flag responses over 1000 ms as degraded.',
    icon: (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <path d="M3 17l6-6 4 4 8-8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    title: 'Smart incident grouping',
    desc: 'Avoid alert fatigue. Wait for consecutive failures before opening a single incident, and close it automatically on recovery.',
    icon: (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <path
          d="M12 9v4m0 4h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    title: 'Email alerts with safeguards',
    desc: 'Receive one email when an incident opens and one when it resolves, with automatic retries and daily rate protection.',
    icon: (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M3 7l9 6 9-6" />
      </svg>
    ),
  },
  {
    title: 'Public status pages',
    desc: 'Share calm, transparent 90-day uptime bars and incident timelines with your customers without exposing internal URLs.',
    icon: (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3a15 15 0 010 18M12 3a15 15 0 000 18" />
      </svg>
    ),
  },
  {
    title: '90 days of clean history',
    desc: 'Inspect check logs, status codes, errors, and uptime across 24h, 7d, 30d, and 90d. Older records are pruned automatically.',
    icon: (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <path d="M4 6h16M4 12h16M4 18h10" strokeLinecap="round" />
      </svg>
    ),
  },
];

const SECURITY_ITEMS = [
  {
    title: 'Strict SSRF & IP protection',
    desc: 'Resolves DNS first and blocks private, localhost, link-local, CGNAT, multicast, and cloud metadata IPs across IPv4 and IPv6.',
  },
  {
    title: 'Pinned IP connections',
    desc: 'Connects directly to the exact IP address that passed validation so DNS rebinding cannot sneak past checks.',
  },
  {
    title: 'Safe redirect handling',
    desc: 'Redirects are off by default. When enabled, every redirect hop is re-validated up to a maximum of 5 hops.',
  },
  {
    title: 'Minimal requests, zero body reads',
    desc: 'Sends only fixed headers with no cookies or body, and closes the stream immediately without reading response bodies.',
  },
  {
    title: 'HTTP-only cookie sessions',
    desc: 'Passwords are hashed with bcrypt, sessions live in HTTP-only cookies, and login attempts are rate limited per IP.',
  },
  {
    title: 'Account isolation & same-origin checks',
    desc: 'Users can only access their own monitors, and every state-changing request enforces same-origin validation.',
  },
];

export function LandingPage() {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <PublicHeader />
      <main style={{ flex: 1 }}>
        {/* Hero */}
        <section className="hero">
          <div className="container">
            <div className="hero-eyebrow">
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 999,
                  background: '#22c55e',
                  display: 'inline-block',
                }}
              />
              Simple, private API uptime monitoring
            </div>
            <h1>Know your APIs are down before your users do.</h1>
            <p>
              PulseCheck quietly watches your critical endpoints, tracks P95 latency, opens clean
              incidents when failures repeat, and publishes customer-friendly status pages.
            </p>
            <div className="hero-actions">
              <Link to="/register" className="btn btn-primary btn-lg">
                Start monitoring
              </Link>
              <Link to="/status/demo" className="btn btn-secondary btn-lg">
                View demo status page
              </Link>
            </div>

            <div className="hero-stats">
              <div className="hero-stat-card">
                <div className="hero-stat-value">5 min</div>
                <div className="hero-stat-label">Check interval</div>
              </div>
              <div className="hero-stat-card">
                <div className="hero-stat-value">P95</div>
                <div className="hero-stat-label">Latency tracking</div>
              </div>
              <div className="hero-stat-card">
                <div className="hero-stat-value">90 days</div>
                <div className="hero-stat-label">History kept</div>
              </div>
            </div>

            {/* Sample dashboard card */}
            <div className="sample-preview" aria-label="Sample PulseCheck dashboard preview">
              <div className="sample-preview-header">
                <span style={{ fontWeight: 600, color: '#e8ecf1' }}>Monitors · Live preview</span>
                <span className="mono">4 monitors · 1 active incident</span>
              </div>
              {SAMPLE_MONITORS.map((m) => (
                <div className="sample-row" key={m.name}>
                  <div style={{ fontWeight: 600 }}>{m.name}</div>
                  <div className="monitor-url hide-sm">{m.url}</div>
                  <div className="mono hide-sm" style={{ fontSize: 13, color: '#e8ecf1' }}>
                    {m.ms}
                  </div>
                  <div>
                    <StatusPill status={m.status} />
                  </div>
                  <div className="spark-bars hide-sm" aria-hidden="true">
                    {m.pattern.split('').map((ch, idx) => (
                      <span
                        key={idx}
                        className={`spark-bar ${ch === 'u' ? 'up' : ch === 'd' ? 'degraded' : 'down'}`}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Features */}
        <section className="section" id="features">
          <div className="container">
            <div className="section-header">
              <h2>Everything you need. Nothing noisy.</h2>
              <p>
                Built for small teams and indie builders who want trustworthy uptime signals without
                configuring queues or cloud clusters.
              </p>
            </div>
            <div className="grid-3">
              {FEATURES.map((f) => (
                <div className="card feature-card" key={f.title}>
                  <div className="feature-icon">{f.icon}</div>
                  <h3>{f.title}</h3>
                  <p>{f.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="section" id="how-it-works">
          <div className="container">
            <div className="section-header">
              <h2>Up and watching in under a minute</h2>
              <p>
                Three straightforward steps from signup to live incident alerts and a shareable
                status page.
              </p>
            </div>
            <div className="grid-3">
              <div className="card step-card">
                <div className="step-number">1</div>
                <h3>Add your API URL</h3>
                <p>
                  Enter a public endpoint, pick how often to check it, and choose your timeout and
                  expected HTTP status codes.
                </p>
              </div>
              <div className="card step-card">
                <div className="step-number">2</div>
                <h3>PulseCheck checks & measures</h3>
                <p>
                  The built-in timer checks due monitors every 30 seconds, records status codes,
                  latency, and flags slow responses.
                </p>
              </div>
              <div className="card step-card">
                <div className="step-number">3</div>
                <h3>Get alerted & share status</h3>
                <p>
                  When consecutive failures hit your threshold, one incident opens, an email fires,
                  and your public status page updates.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Security */}
        <section className="section" id="security">
          <div className="container">
            <div className="section-header">
              <h2>Security built into every check</h2>
              <p>
                Monitoring external URLs carries real risk if done carelessly. PulseCheck locks down
                every request by default.
              </p>
            </div>
            <ul className="security-list">
              {SECURITY_ITEMS.map((item) => (
                <li className="security-item" key={item.title}>
                  <svg
                    className="security-check"
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                  >
                    <path d="M20 6L9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <div>
                    <strong>{item.title}</strong>
                    <span>{item.desc}</span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Final CTA */}
        <section className="section">
          <div className="container">
            <div className="cta-card">
              <h2>Stop learning about outages from customers.</h2>
              <p>
                Create your free workspace and add your first monitor in seconds. Your first check
                runs right away.
              </p>
              <div className="row-wrap" style={{ justifyContent: 'center' }}>
                <Link to="/register" className="btn btn-primary btn-lg">
                  Start monitoring
                </Link>
                <Link to="/sign-in" className="btn btn-secondary btn-lg">
                  Sign in
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
