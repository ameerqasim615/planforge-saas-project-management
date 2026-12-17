import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { AppShell } from './components/layout';
import { Spinner } from './components/ui';
import { useApp } from './context/AppContext';
import Landing from './pages/Landing';
import { Login, Register } from './pages/Auth';
import Dashboard from './pages/Dashboard';
import Projects from './pages/Projects';
import ProjectDetail from './pages/ProjectDetail';
import Tasks from './pages/Tasks';
import Notifications from './pages/Notifications';
import Settings from './pages/Settings';
import Admin from './pages/Admin';

function Protected({ children, adminOnly = false }: { children: ReactNode; adminOnly?: boolean }) {
  const { user, authLoading } = useApp();
  const location = useLocation();
  if (authLoading) return <main className="pt-24"><Spinner label="Checking your session…" /></main>;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (adminOnly && user.role !== 'admin') {
    return (
      <AppShell>
        <div className="mx-auto max-w-xl py-16 text-center">
          <h1 className="font-display text-4xl font-extrabold">Admins only</h1>
          <p className="mt-3 text-slate-500">Your account ({user.email}) does not have administrator access. This is also enforced by the API on the server.</p>
          <Link to="/dashboard" className="btn-primary mt-7">Go to my dashboard</Link>
        </div>
      </AppShell>
    );
  }
  return <AppShell>{children}</AppShell>;
}

function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-night px-4 text-center text-white">
      <p className="grad-text font-display text-8xl font-extrabold">404</p>
      <h1 className="mt-2 font-display text-3xl font-bold">This page fell off the board</h1>
      <p className="mt-3 max-w-md text-indigo-100/70">The page you are looking for does not exist or was moved to Done a long time ago.</p>
      <div className="mt-8 flex gap-3">
        <Link to="/" className="btn-primary">Back home</Link>
        <Link to="/dashboard" className="inline-flex items-center rounded-xl border border-white/25 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/20">Open app</Link>
      </div>
    </main>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/dashboard" element={<Protected><Dashboard /></Protected>} />
      <Route path="/projects" element={<Protected><Projects /></Protected>} />
      <Route path="/projects/:id" element={<Protected><ProjectDetail /></Protected>} />
      <Route path="/tasks" element={<Protected><Tasks /></Protected>} />
      <Route path="/notifications" element={<Protected><Notifications /></Protected>} />
      <Route path="/settings" element={<Protected><Settings /></Protected>} />
      <Route path="/admin" element={<Protected adminOnly><Admin /></Protected>} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
