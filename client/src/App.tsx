import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LandingPage } from './pages/LandingPage';
import { RegisterPage, SignInPage } from './pages/AuthPages';
import { DashboardPage } from './pages/DashboardPage';
import { MonitorFormPage } from './pages/MonitorFormPage';
import { MonitorDetailPage } from './pages/MonitorDetailPage';
import { IncidentsPage } from './pages/IncidentsPage';
import { StatusPagesAdminPage } from './pages/StatusPagesAdminPage';
import { PublicStatusPage } from './pages/PublicStatusPage';
import { NotFoundPage, PrivacyPage } from './pages/PrivacyAndNotFoundPages';

function RequireAuth({ children }: { children: React.ReactElement }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="loading-box" style={{ minHeight: '100vh', justifyContent: 'center' }}>
        <div className="spinner" />
        Checking session...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/sign-in" replace />;
  }
  return children;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/sign-in" element={<SignInPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/status/:slug" element={<PublicStatusPage />} />

          <Route
            path="/app"
            element={
              <RequireAuth>
                <DashboardPage />
              </RequireAuth>
            }
          />
          <Route
            path="/app/monitors/new"
            element={
              <RequireAuth>
                <MonitorFormPage />
              </RequireAuth>
            }
          />
          <Route
            path="/app/monitors/:id/edit"
            element={
              <RequireAuth>
                <MonitorFormPage />
              </RequireAuth>
            }
          />
          <Route
            path="/app/monitors/:id"
            element={
              <RequireAuth>
                <MonitorDetailPage />
              </RequireAuth>
            }
          />
          <Route
            path="/app/incidents"
            element={
              <RequireAuth>
                <IncidentsPage />
              </RequireAuth>
            }
          />
          <Route
            path="/app/status-pages"
            element={
              <RequireAuth>
                <StatusPagesAdminPage />
              </RequireAuth>
            }
          />

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
