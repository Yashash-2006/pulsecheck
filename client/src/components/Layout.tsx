import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { statusLabel } from '../format';

export function BrandLogo() {
  return (
    <span className="brand">
      <span className="brand-mark" aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
          <path
            d="M3 13h4l2.5-7 4 12 2.5-5H21"
            stroke="#22c55e"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span>PulseCheck</span>
    </span>
  );
}

export function StatusPill({ status }: { status: string }) {
  const normalized = ['up', 'degraded', 'down', 'paused', 'pending'].includes(status)
    ? status
    : 'pending';
  return (
    <span className={`pill pill-${normalized}`}>
      <span className="pill-dot" />
      {statusLabel(normalized)}
    </span>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <div className="row-wrap" style={{ gap: 16 }}>
          <Link to="/">
            <BrandLogo />
          </Link>
          <span>Calm API uptime monitoring.</span>
        </div>
        <div className="row-wrap" style={{ gap: 20 }}>
          <Link to="/status/demo" className="nav-link">
            Demo status page
          </Link>
          <Link to="/privacy" className="nav-link">
            Privacy
          </Link>
        </div>
      </div>
    </footer>
  );
}

export function PublicHeader() {
  const { user } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="topbar">
      <div className="container">
        <div className="topbar-inner">
          <Link to="/">
            <BrandLogo />
          </Link>
          <nav className="nav-links desktop-only" aria-label="Main">
            <a href="/#features" className="nav-link">
              Features
            </a>
            <a href="/#how-it-works" className="nav-link">
              How it works
            </a>
            <a href="/#security" className="nav-link">
              Security
            </a>
          </nav>
          <div className="nav-actions">
            {user ? (
              <Link to="/app" className="btn btn-primary btn-sm">
                Open dashboard
              </Link>
            ) : (
              <>
                <Link to="/sign-in" className="btn btn-ghost btn-sm">
                  Sign in
                </Link>
                <Link to="/register" className="btn btn-primary btn-sm">
                  Start monitoring
                </Link>
              </>
            )}
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="Toggle menu"
            >
              {menuOpen ? '✕' : '☰'}
            </button>
          </div>
        </div>
        {menuOpen && (
          <div className="mobile-drawer">
            <a href="/#features" className="nav-link" onClick={() => setMenuOpen(false)}>
              Features
            </a>
            <a href="/#how-it-works" className="nav-link" onClick={() => setMenuOpen(false)}>
              How it works
            </a>
            <a href="/#security" className="nav-link" onClick={() => setMenuOpen(false)}>
              Security
            </a>
            <Link to="/status/demo" className="nav-link" onClick={() => setMenuOpen(false)}>
              Demo status page
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header className="topbar">
        <div className="container">
          <div className="topbar-inner">
            <div className="row-wrap" style={{ gap: 28 }}>
              <Link to="/app">
                <BrandLogo />
              </Link>
              <nav className="nav-links desktop-only" aria-label="App">
                <NavLink
                  to="/app"
                  end
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                >
                  Monitors
                </NavLink>
                <NavLink
                  to="/app/incidents"
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                >
                  Incidents
                </NavLink>
                <NavLink
                  to="/app/status-pages"
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                >
                  Status pages
                </NavLink>
              </nav>
            </div>
            <div className="nav-actions">
              {user && (
                <span className="muted hide-mobile-email" style={{ fontSize: 13 }}>
                  {user.email}
                </span>
              )}
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleSignOut}>
                Sign out
              </button>
              <button
                type="button"
                className="mobile-menu-btn"
                onClick={() => setMenuOpen((o) => !o)}
                aria-label="Toggle navigation"
              >
                {menuOpen ? '✕' : '☰'}
              </button>
            </div>
          </div>
          {menuOpen && (
            <div className="mobile-drawer">
              <Link to="/app" className="nav-link" onClick={() => setMenuOpen(false)}>
                Monitors
              </Link>
              <Link to="/app/incidents" className="nav-link" onClick={() => setMenuOpen(false)}>
                Incidents
              </Link>
              <Link to="/app/status-pages" className="nav-link" onClick={() => setMenuOpen(false)}>
                Status pages
              </Link>
            </div>
          )}
        </div>
      </header>
      <main className="page-main" style={{ flex: 1 }}>
        <div className="container">{children}</div>
      </main>
      <Footer />
      <style>{`@media (max-width: 680px) { .hide-mobile-email { display: none; } }`}</style>
    </div>
  );
}
