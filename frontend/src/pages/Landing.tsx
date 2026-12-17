import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, BarChart3, Bell, CalendarClock, Check, KanbanSquare, ShieldCheck,
  Sparkles, Users, Zap, History, ListChecks,
} from 'lucide-react';
import { api } from '../lib/api';
import { PublicFooter, PublicNav } from '../components/layout';
import { useApp } from '../context/AppContext';

const FEATURES = [
  { icon: KanbanSquare, title: 'Kanban boards that persist', text: 'Drag tasks between To Do, In Progress, Review and Done — every move is saved to the database instantly, with move buttons for touch and keyboard users.' },
  { icon: Users, title: 'Teams with real roles', text: 'Add teammates by email and give them owner, admin, member or viewer access per project. Permissions are enforced on the server, not just hidden in the UI.' },
  { icon: CalendarClock, title: 'Priorities & deadlines', text: 'Urgent to low priorities, due dates and overdue flags keep the important work visible before it becomes a fire drill.' },
  { icon: BarChart3, title: 'Progress you can trust', text: 'Project progress is calculated live from completed tasks — no manual percentage updates, no stale status reports.' },
  { icon: Bell, title: 'In-app notifications', text: 'Assignments, status changes, comments and team invites land in a database-backed notification inbox with read/unread state.' },
  { icon: History, title: 'Full activity log', text: 'Every create, move, assignment and role change is recorded, so “who changed this and when?” always has an answer.' },
];

const PLANS = [
  { name: 'Starter', price: '$0', note: 'For personal projects', features: ['Up to 3 projects', 'Kanban board & tasks', 'Priorities and deadlines', 'In-app notifications'], cta: 'Start free', featured: false },
  { name: 'Team', price: '$8', note: 'Per user / month', features: ['Unlimited projects', 'Team roles & permissions', 'Activity log & comments', 'Search, filters & sorting', 'Admin dashboard'], cta: 'Start team trial', featured: true },
  { name: 'Business', price: '$16', note: 'Per user / month', features: ['Everything in Team', 'Workspace admin controls', 'User management', 'Priority support', 'Advanced reporting'], cta: 'Talk to us', featured: false },
];

const FAQS = [
  { q: 'Is PlanForge really free to run?', a: 'This deployment runs entirely on free tiers — Cloudflare Pages, Workers and D1. There are no paid APIs, no credit card and no paid templates involved.' },
  { q: 'How do team invites work?', a: 'A project owner or admin adds a teammate by the email they registered with and picks a role (admin, member or viewer). The teammate gets an in-app notification and immediate access scoped to that project.' },
  { q: 'Where is my data stored?', a: 'Everything — projects, tasks, members, comments, notifications and activity — lives in a real SQL database (Cloudflare D1). The browser only holds your login token.' },
  { q: 'Can viewers change tasks?', a: 'No. Viewer access is read-only and enforced by the API on every request, so a viewer cannot create, move or delete tasks even with direct API calls.' },
];

function BoardMock() {
  const cols = [
    { label: 'To Do', dot: 'bg-slate-400', cards: [['SEO metadata for key pages', 'Medium', 'bg-sky-100 text-sky-800'], ['Accessibility pass', 'High', 'bg-orange-100 text-orange-800']] },
    { label: 'In Progress', dot: 'bg-indigo-400', cards: [['Design system tokens', 'Urgent', 'bg-red-100 text-red-800'], ['Landing page sections', 'High', 'bg-orange-100 text-orange-800']] },
    { label: 'Review', dot: 'bg-amber-400', cards: [['Contact form API', 'Medium', 'bg-sky-100 text-sky-800']] },
    { label: 'Done', dot: 'bg-emerald-400', cards: [['Homepage wireframes', 'High', 'bg-orange-100 text-orange-800'], ['Analytics audit', 'Done', 'bg-emerald-100 text-emerald-800']] },
  ];
  return (
    <div className="rise relative mx-auto mt-14 max-w-5xl rounded-3xl border border-white/15 bg-white/8 p-3 shadow-2xl shadow-black/40 backdrop-blur" aria-hidden>
      <div className="rounded-2xl bg-slate-50 p-4 text-left sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-display text-base font-bold text-ink">Website Relaunch</p>
            <p className="text-xs text-slate-500">5 members · due in 24 days</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="h-2 w-32 overflow-hidden rounded-full bg-slate-200"><div className="grad h-full w-[42%] rounded-full" /></div>
            <span className="text-xs font-bold text-branddark">42% done</span>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {cols.map((col) => (
            <div key={col.label} className="rounded-xl bg-slate-100 p-2.5">
              <p className="mb-2 flex items-center gap-1.5 px-1 text-[11px] font-bold uppercase tracking-wide text-slate-600">
                <span className={`h-2 w-2 rounded-full ${col.dot}`} />{col.label}
                <span className="ml-auto rounded-full bg-white px-1.5 text-[10px]">{col.cards.length}</span>
              </p>
              <div className="space-y-2">
                {col.cards.map(([title, pri, cls]) => (
                  <div key={title} className="rounded-lg border border-slate-200 bg-white p-2.5 shadow-sm">
                    <p className="text-xs font-semibold leading-snug text-ink">{title}</p>
                    <span className={`badge mt-2 !px-2 !py-0.5 !text-[9px] ${cls}`}>{pri}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function Landing() {
  const { user } = useApp();
  const [stats, setStats] = useState<{ users: number; projects: number; tasks: number; tasks_done: number } | null>(null);
  useEffect(() => { api<{ stats: any }>('/api/meta').then((r) => setStats(r.stats)).catch(() => {}); }, []);

  return (
    <div className="min-h-screen bg-white">
      <PublicNav />
      {/* Hero */}
      <section className="relative overflow-hidden bg-night pb-20 pt-32 text-center text-white sm:pt-40">
        <div className="pointer-events-none absolute -left-40 -top-40 h-96 w-96 rounded-full bg-indigo-600/40 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -right-32 top-24 h-96 w-96 rounded-full bg-fuchsia-600/30 blur-3xl" aria-hidden />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6">
          <p className="rise mx-auto inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-indigo-100">
            <Sparkles className="h-3.5 w-3.5" /> SaaS project management
          </p>
          <h1 className="rise mx-auto mt-6 max-w-4xl font-display text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-6xl">
            Plan the work. <span className="grad-text">Forge</span> it done, together.
          </h1>
          <p className="rise mx-auto mt-5 max-w-2xl text-base leading-relaxed text-indigo-100/80 sm:text-lg">
            Projects, Kanban boards, assignments, priorities, deadlines and team roles — one calm
            workspace where progress is calculated from real work, not status meetings.
          </p>
          <div className="rise mt-8 flex flex-wrap justify-center gap-3">
            <Link to={user ? '/dashboard' : '/register'} className="btn-primary !px-7 !py-3.5 !text-base">
              {user ? 'Open your workspace' : 'Start free'} <ArrowRight className="h-5 w-5" />
            </Link>
            <Link to="/login" className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-7 py-3.5 text-base font-semibold text-white transition hover:bg-white/20">
              Try the demo workspace
            </Link>
          </div>
          <p className="mt-4 text-xs text-indigo-100/60">Free tier · No credit card</p>
          <BoardMock />
          {stats && (
            <dl className="mx-auto mt-12 grid max-w-3xl grid-cols-2 gap-6 sm:grid-cols-4">
              {[[stats.projects, 'Projects tracked'], [stats.tasks, 'Tasks created'], [stats.tasks_done, 'Tasks completed'], [stats.users, 'Team members']].map(([n, label]) => (
                <div key={label as string}>
                  <dt className="sr-only">{label}</dt>
                  <dd className="font-display text-3xl font-extrabold">{n}</dd>
                  <dd className="mt-1 text-xs font-semibold uppercase tracking-wider text-indigo-100/60">{label}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-7xl scroll-mt-24 px-4 py-20 sm:px-6">
        <p className="text-center text-xs font-bold uppercase tracking-[0.2em] text-branddark">Everything in one workspace</p>
        <h2 className="mx-auto mt-3 max-w-2xl text-center font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Built for teams that ship</h2>
        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <article key={f.title} className="card p-6 transition duration-300 hover:-translate-y-1 hover:shadow-[0_24px_50px_-20px_rgba(79,70,229,0.4)]">
              <span className="grad inline-flex h-11 w-11 items-center justify-center rounded-xl text-white shadow-lg shadow-indigo-500/25"><f.icon className="h-5 w-5" /></span>
              <h3 className="mt-4 font-display text-lg font-bold">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{f.text}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Workflow */}
      <section id="workflow" className="scroll-mt-24 bg-mist py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <h2 className="text-center font-display text-3xl font-extrabold tracking-tight sm:text-4xl">From idea to done in three steps</h2>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {[
              { icon: ListChecks, step: '01', title: 'Create a project', text: 'Name it, pick a colour, set start and due dates. You become the owner with full control.' },
              { icon: Users, step: '02', title: 'Add your team', text: 'Invite teammates by email with admin, member or viewer roles. Assign tasks with priorities and deadlines.' },
              { icon: Zap, step: '03', title: 'Move work forward', text: 'Drag cards across the Kanban board. Progress, notifications and the activity log update themselves.' },
            ].map((s) => (
              <article key={s.step} className="card relative overflow-hidden p-7">
                <span className="font-display text-6xl font-extrabold text-indigo-100">{s.step}</span>
                <s.icon className="mt-3 h-7 w-7 text-branddark" />
                <h3 className="mt-3 font-display text-xl font-bold">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{s.text}</p>
              </article>
            ))}
          </div>
          <div className="card mt-10 flex flex-col items-start gap-4 p-7 sm:flex-row sm:items-center">
            <ShieldCheck className="h-10 w-10 shrink-0 text-branddark" />
            <div>
              <h3 className="font-display text-lg font-bold">Secure by default</h3>
              <p className="mt-1 text-sm text-slate-600">PBKDF2-hashed passwords, signed JWT sessions, server-side role checks on every endpoint, input validation and rate-limited auth — the same standards as a production SaaS.</p>
            </div>
            <Link to="/register" className="btn-primary shrink-0 sm:ml-auto">Create your workspace</Link>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="mx-auto max-w-7xl scroll-mt-24 px-4 py-20 sm:px-6">
        <p className="text-center text-xs font-bold uppercase tracking-[0.2em] text-branddark">Pricing</p>
        <h2 className="mt-3 text-center font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Start free, upgrade when you grow</h2>
        <div className="mt-12 grid items-stretch gap-6 lg:grid-cols-3">
          {PLANS.map((plan) => (
            <article key={plan.name} className={`relative flex flex-col rounded-3xl p-7 ${plan.featured ? 'bg-night text-white shadow-2xl shadow-indigo-900/30 lg:-my-3 lg:py-10' : 'card'}`}>
              {plan.featured && <span className="grad absolute -top-3 left-1/2 -translate-x-1/2 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-white">Most popular</span>}
              <h3 className="font-display text-lg font-bold">{plan.name}</h3>
              <p className={`mt-1 text-sm ${plan.featured ? 'text-indigo-100/70' : 'text-slate-500'}`}>{plan.note}</p>
              <p className="mt-5"><span className="font-display text-5xl font-extrabold">{plan.price}</span>{plan.price !== '$0' && <span className={plan.featured ? 'text-indigo-100/70' : 'text-slate-500'}> / user / mo</span>}</p>
              <ul className="mt-6 flex-1 space-y-2.5 text-sm">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2.5"><Check className={`mt-0.5 h-4 w-4 shrink-0 ${plan.featured ? 'text-indigo-300' : 'text-branddark'}`} />{f}</li>
                ))}
              </ul>
              <Link to="/register" className={`${plan.featured ? 'btn-primary' : 'btn-ghost'} mt-8 w-full`}>{plan.cta}</Link>
            </article>
          ))}
        </div>
        <p className="mt-6 text-center text-xs text-slate-400">Demo pricing shown for illustration — this deployment is free and takes no payments.</p>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-24 bg-mist py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <h2 className="text-center font-display text-3xl font-extrabold tracking-tight">Frequently asked questions</h2>
          <div className="mt-10 space-y-4">
            {FAQS.map((f) => (
              <details key={f.q} className="card group p-6">
                <summary className="cursor-pointer list-none font-display text-base font-bold marker:hidden">{f.q}</summary>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">{f.a}</p>
              </details>
            ))}
          </div>
          <div className="grad mt-12 rounded-3xl p-8 text-center text-white shadow-2xl shadow-indigo-500/30">
            <h3 className="font-display text-2xl font-extrabold sm:text-3xl">Your next project deserves a calmer home.</h3>
            <p className="mx-auto mt-2 max-w-xl text-sm text-white/85">Create a free workspace in under a minute, or explore the seeded demo with real projects and tasks.</p>
            <Link to={user ? '/dashboard' : '/register'} className="mt-6 inline-flex items-center gap-2 rounded-xl bg-white px-7 py-3.5 font-semibold text-branddark shadow-lg transition hover:brightness-105">
              {user ? 'Open your workspace' : 'Start free today'} <ArrowRight className="h-5 w-5" />
            </Link>
          </div>
        </div>
      </section>
      <PublicFooter />
    </div>
  );
}
