import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Bell, CheckCircle2, FolderKanban, ListTodo, Plus } from 'lucide-react';
import { api, fmtDate, titleCase, type Activity, type Project, type Task } from '../lib/api';
import { useApp } from '../context/AppContext';
import { PageHead } from '../components/layout';
import { Avatar, CardSkeleton, EmptyState, ErrorBox, Modal, PriorityBadge, ProjectCard, StatusBadge } from '../components/ui';
import { ProjectForm } from '../components/forms';

interface DashData {
  stats: { projects: number; open_tasks: number; done_tasks: number; my_open_tasks: number; my_overdue: number; unread: number };
  projects: Project[]; my_tasks: Task[]; activity: Activity[]; by_status: { status: string; n: number }[];
}

export default function Dashboard() {
  const { user } = useApp();
  const navigate = useNavigate();
  const [data, setData] = useState<DashData | null>(null);
  const [error, setError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  const load = useCallback(() => {
    setError('');
    api<DashData>('/api/dashboard').then(setData).catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  const statCards = data ? [
    { label: 'Projects', value: data.stats.projects, icon: FolderKanban, to: '/projects' },
    { label: 'My open tasks', value: data.stats.my_open_tasks, icon: ListTodo, to: '/tasks' },
    { label: 'Completed tasks', value: data.stats.done_tasks, icon: CheckCircle2, to: '/tasks?status=done' },
    { label: 'My overdue', value: data.stats.my_overdue, icon: AlertTriangle, to: '/tasks?overdue=1' },
    { label: 'Unread notifications', value: data.stats.unread, icon: Bell, to: '/notifications' },
  ] : [];

  return (
    <div>
      <PageHead
        title={`Hello, ${user?.name?.split(' ')[0] || 'there'} 👋`}
        sub="Here is what is happening across your projects today."
        action={<button className="btn-primary" onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> New project</button>}
      />
      {error && <ErrorBox message={error} retry={load} />}
      {!data && !error && <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{[1, 2, 3].map((i) => <CardSkeleton key={i} />)}</div>}
      {data && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            {statCards.map((s) => (
              <Link key={s.label} to={s.to} className="card group p-5 transition hover:-translate-y-0.5">
                <span className="grad inline-flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-lg shadow-indigo-500/25"><s.icon className="h-5 w-5" /></span>
                <p className="mt-3 font-display text-3xl font-extrabold">{s.value}</p>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 group-hover:text-branddark">{s.label}</p>
              </Link>
            ))}
          </div>

          <div className="mt-8 grid gap-6 xl:grid-cols-3">
            <section className="xl:col-span-2">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-xl font-bold">Recent projects</h2>
                <Link to="/projects" className="inline-flex items-center gap-1 text-sm font-bold text-branddark hover:underline">All projects <ArrowRight className="h-4 w-4" /></Link>
              </div>
              {data.projects.length === 0
                ? <EmptyState title="No projects yet" text="Create your first project to start planning work with your team." action={<button className="btn-primary" onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> Create project</button>} />
                : <div className="grid gap-5 sm:grid-cols-2">{data.projects.slice(0, 4).map((p) => <ProjectCard key={p.id} p={p} />)}</div>}

              <h2 className="mb-4 mt-9 font-display text-xl font-bold">Task pipeline</h2>
              <div className="card grid grid-cols-2 gap-4 p-5 sm:grid-cols-4">
                {['todo', 'in_progress', 'review', 'done'].map((status) => {
                  const n = data.by_status.find((b) => b.status === status)?.n || 0;
                  return (
                    <div key={status} className="text-center">
                      <p className="font-display text-3xl font-extrabold">{n}</p>
                      <div className="mt-1.5"><StatusBadge status={status} /></div>
                    </div>
                  );
                })}
              </div>
            </section>

            <div className="space-y-6">
              <section className="card p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold">Due soon for you</h2>
                  <Link to="/tasks" className="text-sm font-bold text-branddark hover:underline">My tasks</Link>
                </div>
                {data.my_tasks.length === 0
                  ? <p className="py-4 text-sm text-slate-500">Nothing assigned to you right now. Enjoy the calm — or pick up a task from a project board.</p>
                  : <ul className="divide-y divide-slate-100">
                      {data.my_tasks.map((t) => (
                        <li key={t.id} className="py-3">
                          <Link to={`/projects/${t.project_id}`} className="font-semibold leading-snug hover:text-branddark">{t.title}</Link>
                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <PriorityBadge priority={t.priority} />
                            <span>{t.project_name}</span>
                            {t.due_date && <span>· due {fmtDate(t.due_date)}</span>}
                          </div>
                        </li>
                      ))}
                    </ul>}
              </section>

              <section className="card p-5">
                <h2 className="mb-3 font-display text-lg font-bold">Recent activity</h2>
                {data.activity.length === 0
                  ? <p className="py-4 text-sm text-slate-500">Activity from your projects will appear here.</p>
                  : <ul className="space-y-3.5">
                      {data.activity.slice(0, 7).map((a) => (
                        <li key={a.id} className="flex gap-3 text-sm">
                          <Avatar name={a.user_name} size="h-8 w-8 text-[10px]" />
                          <div className="min-w-0">
                            <p className="leading-snug text-slate-700">{a.detail || `${a.user_name || 'Someone'} · ${titleCase(a.action)}`}</p>
                            <p className="mt-0.5 text-xs text-slate-400">{fmtDate(a.created_at)}{a.project_name ? ` · ${a.project_name}` : ''}</p>
                          </div>
                        </li>
                      ))}
                    </ul>}
              </section>
            </div>
          </div>
        </>
      )}
      <Modal open={createOpen} title="Create a project" onClose={() => setCreateOpen(false)}>
        <ProjectForm onDone={(p) => { setCreateOpen(false); navigate(`/projects/${p.id}`); }} />
      </Modal>
    </div>
  );
}
