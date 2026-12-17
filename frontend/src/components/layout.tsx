import { useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Bell, CheckSquare, FolderKanban, LayoutDashboard, LogOut, Menu, Settings, ShieldCheck, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Avatar, Logo } from './ui';

export function PublicNav() {
  const { user, logout } = useApp();
  const [open, setOpen] = useState(false);
  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-white/10 bg-night/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link to="/" aria-label="PlanForge home"><Logo light /></Link>
        <nav className="hidden items-center gap-8 text-sm font-semibold text-indigo-100/80 md:flex">
          <a href="/#features" className="transition hover:text-white">Features</a>
          <a href="/#workflow" className="transition hover:text-white">Workflow</a>
          <a href="/#pricing" className="transition hover:text-white">Pricing</a>
          <a href="/#faq" className="transition hover:text-white">FAQ</a>
        </nav>
        <div className="hidden items-center gap-3 md:flex">
          {user ? (
            <>
              <Link to="/dashboard" className="btn-primary">Open app</Link>
              <button onClick={logout} className="text-sm font-semibold text-indigo-100/80 hover:text-white">Log out</button>
            </>
          ) : (
            <>
              <Link to="/login" className="text-sm font-semibold text-indigo-100/90 hover:text-white">Log in</Link>
              <Link to="/register" className="btn-primary">Start free</Link>
            </>
          )}
        </div>
        <button className="text-white md:hidden" onClick={() => setOpen(!open)} aria-label="Toggle menu">{open ? <X /> : <Menu />}</button>
      </div>
      {open && (
        <nav className="space-y-1 border-t border-white/10 px-4 py-4 text-sm font-semibold text-indigo-100 md:hidden">
          <a href="/#features" className="block py-2" onClick={() => setOpen(false)}>Features</a>
          <a href="/#workflow" className="block py-2" onClick={() => setOpen(false)}>Workflow</a>
          <a href="/#pricing" className="block py-2" onClick={() => setOpen(false)}>Pricing</a>
          {user
            ? <Link to="/dashboard" className="btn-primary mt-2 w-full">Open app</Link>
            : <div className="flex gap-3 pt-2"><Link to="/login" className="btn-ghost flex-1">Log in</Link><Link to="/register" className="btn-primary flex-1">Start free</Link></div>}
        </nav>
      )}
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="bg-night text-indigo-100/70">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-4">
        <div className="md:col-span-2">
          <Logo light />
          <p className="mt-4 max-w-sm text-sm leading-relaxed">Projects, Kanban boards, assignments, deadlines and team activity — one calm workspace for getting work done.</p>
        </div>
        <div>
          <h4 className="font-display text-sm font-bold uppercase tracking-wider text-white">Product</h4>
          <ul className="mt-4 space-y-2 text-sm">
            <li><a href="/#features" className="hover:text-white">Features</a></li>
            <li><a href="/#pricing" className="hover:text-white">Pricing</a></li>
            <li><Link to="/register" className="hover:text-white">Create account</Link></li>
            <li><Link to="/login" className="hover:text-white">Log in</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="font-display text-sm font-bold uppercase tracking-wider text-white">Workspace</h4>
          <ul className="mt-4 space-y-2 text-sm">
            <li><Link to="/dashboard" className="hover:text-white">Dashboard</Link></li>
            <li><Link to="/projects" className="hover:text-white">Projects</Link></li>
            <li><Link to="/tasks" className="hover:text-white">My tasks</Link></li>
            <li><Link to="/notifications" className="hover:text-white">Notifications</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs">PlanForge demo workspace — built with React, Cloudflare Workers and D1 on free tiers.</div>
    </footer>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { user, logout, unread } = useApp();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const links = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/projects', label: 'Projects', icon: FolderKanban },
    { to: '/tasks', label: 'My Tasks', icon: CheckSquare },
    { to: '/notifications', label: 'Notifications', icon: Bell, badge: unread },
    { to: '/settings', label: 'Settings', icon: Settings },
    ...(user?.role === 'admin' ? [{ to: '/admin', label: 'Admin', icon: ShieldCheck }] : []),
  ];
  const sidebar = (
    <div className="flex h-full flex-col">
      <Link to="/" className="px-2 py-1" aria-label="PlanForge home"><Logo light /></Link>
      <nav className="mt-8 flex-1 space-y-1" aria-label="App">
        {links.map((l) => (
          <NavLink key={l.to} to={l.to} onClick={() => setOpen(false)}
            className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}>
            <l.icon className="h-5 w-5 shrink-0" />
            <span className="flex-1">{l.label}</span>
            {!!l.badge && <span className="grad rounded-full px-2 py-0.5 text-[11px] font-bold text-white">{l.badge}</span>}
          </NavLink>
        ))}
      </nav>
      <div className="mt-6 rounded-2xl bg-white/8 p-4">
        <div className="flex items-center gap-3">
          <Avatar name={user?.name} size="h-10 w-10 text-xs" />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-white">{user?.name}</p>
            <p className="truncate text-xs text-indigo-100/60">{user?.email}</p>
          </div>
        </div>
        <p className="mt-3"><span className="badge bg-white/12 text-indigo-100">{user?.role === 'admin' ? 'Platform admin' : 'Team member'}</span></p>
        <button onClick={() => { logout(); navigate('/'); }} className="mt-4 flex w-full items-center gap-2 rounded-xl bg-white/10 px-3.5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20">
          <LogOut className="h-4 w-4" /> Log out
        </button>
      </div>
    </div>
  );
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[272px_1fr]">
      <aside className="sticky top-0 hidden h-screen bg-night p-5 lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-[80] bg-ink/60 lg:hidden" onClick={() => setOpen(false)}>
          <aside className="h-full w-[280px] bg-night p-5" onClick={(e) => e.stopPropagation()}>{sidebar}</aside>
        </div>
      )}
      <div className="min-w-0">
        <div className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-slate-200 bg-white/85 px-4 backdrop-blur-md sm:px-6 lg:hidden">
          <button className="icon-btn" onClick={() => setOpen(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
          <Logo />
          <Link to="/notifications" className="icon-btn relative" aria-label="Notifications">
            <Bell className="h-5 w-5" />
            {unread > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">{unread}</span>}
          </Link>
        </div>
        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:py-9">{children}</main>
      </div>
    </div>
  );
}

export function PageHead({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h1>
        {sub && <p className="mt-1.5 max-w-2xl text-slate-500">{sub}</p>}
      </div>
      {action}
    </div>
  );
}
