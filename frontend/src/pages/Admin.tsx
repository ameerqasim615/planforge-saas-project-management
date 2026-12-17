import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Bell, CheckCircle2, FolderKanban, ListTodo, Search, Trash2, Users } from 'lucide-react';
import { api, fmtDate, qs, titleCase, type Activity, type Paged, type Project, type User } from '../lib/api';
import { PageHead } from '../components/layout';
import { Avatar, ConfirmDialog, ErrorBox, Pagination, ProgressBar, Spinner, StatusBadge } from '../components/ui';
import { useApp } from '../context/AppContext';

interface Stats {
  stats: { users: number; active_users: number; projects: number; active_projects: number; tasks: number; tasks_done: number; tasks_overdue: number; unread_notifications: number; comments: number };
  recent: Activity[]; by_status: { status: string; n: number }[]; task_status: { status: string; n: number }[];
}
type Tab = 'overview' | 'users' | 'projects';

export default function Admin() {
  const { user: me, toast } = useApp();
  const [tab, setTab] = useState<Tab>('overview');
  const [stats, setStats] = useState<Stats | null>(null);
  const [users, setUsers] = useState<Paged<User> | null>(null);
  const [projects, setProjects] = useState<Paged<Project> | null>(null);
  const [error, setError] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [userRole, setUserRole] = useState('');
  const [userPage, setUserPage] = useState(1);
  const [projSearch, setProjSearch] = useState('');
  const [projStatus, setProjStatus] = useState('');
  const [projPage, setProjPage] = useState(1);
  const [deleteUser, setDeleteUser] = useState<User | null>(null);
  const [deleteProject, setDeleteProject] = useState<Project | null>(null);
  const [busy, setBusy] = useState(false);

  const loadStats = useCallback(() => {
    api<Stats>('/api/admin/stats').then(setStats).catch((e) => setError(e.message));
  }, []);
  const loadUsers = useCallback(() => {
    api<Paged<User>>(`/api/admin/users${qs({ search: userSearch, role: userRole, page: userPage, limit: 10 })}`)
      .then(setUsers).catch((e) => setError(e.message));
  }, [userSearch, userRole, userPage]);
  const loadProjects = useCallback(() => {
    api<Paged<Project>>(`/api/admin/projects${qs({ search: projSearch, status: projStatus, page: projPage, limit: 10 })}`)
      .then(setProjects).catch((e) => setError(e.message));
  }, [projSearch, projStatus, projPage]);

  useEffect(loadStats, [loadStats]);
  useEffect(() => { if (tab === 'users') loadUsers(); }, [tab, loadUsers]);
  useEffect(() => { if (tab === 'projects') loadProjects(); }, [tab, loadProjects]);

  const patchUser = async (u: User, patch: { role?: string; is_active?: number }) => {
    try {
      const r = await api<{ message: string }>(`/api/admin/users/${u.id}`, { method: 'PATCH', body: JSON.stringify(patch) });
      toast(r.message); loadUsers(); loadStats();
    } catch (e: any) { toast(e.message, 'error'); }
  };
  const confirmDeleteUser = async () => {
    if (!deleteUser) return; setBusy(true);
    try {
      const r = await api<{ message: string }>(`/api/admin/users/${deleteUser.id}`, { method: 'DELETE' });
      toast(r.message); setDeleteUser(null); loadUsers(); loadStats();
    } catch (e: any) { toast(e.message, 'error'); } finally { setBusy(false); }
  };
  const confirmDeleteProject = async () => {
    if (!deleteProject) return; setBusy(true);
    try {
      const r = await api<{ message: string }>(`/api/admin/projects/${deleteProject.id}`, { method: 'DELETE' });
      toast(r.message); setDeleteProject(null); loadProjects(); loadStats();
    } catch (e: any) { toast(e.message, 'error'); } finally { setBusy(false); }
  };

  const cards = stats ? [
    { label: 'Users', value: stats.stats.users, sub: `${stats.stats.active_users} active`, icon: Users },
    { label: 'Projects', value: stats.stats.projects, sub: `${stats.stats.active_projects} active`, icon: FolderKanban },
    { label: 'Tasks', value: stats.stats.tasks, sub: `${stats.stats.tasks_done} completed`, icon: ListTodo },
    { label: 'Overdue tasks', value: stats.stats.tasks_overdue, sub: 'need attention', icon: AlertTriangle },
    { label: 'Unread notifications', value: stats.stats.unread_notifications, sub: `${stats.stats.comments} comments total`, icon: Bell },
  ] : [];

  return (
    <div>
      <PageHead title="Admin dashboard" sub="Workspace-wide statistics, user management and every project — all live from the database." />
      <div className="mb-6 flex flex-wrap gap-2" role="tablist" aria-label="Admin sections">
        {(['overview', 'users', 'projects'] as Tab[]).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
            className={`rounded-xl px-4 py-2.5 text-sm font-bold capitalize transition ${tab === t ? 'grad text-white shadow-lg shadow-indigo-500/25' : 'border border-slate-300 bg-white text-slate-600 hover:border-indigo-300 hover:text-branddark'}`}>
            {t === 'projects' ? 'All projects' : t}
          </button>
        ))}
      </div>
      {error && <ErrorBox message={error} retry={() => { setError(''); loadStats(); }} />}

      {tab === 'overview' && (
        !stats ? <Spinner label="Loading statistics…" /> : (
          <>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
              {cards.map((c) => (
                <div key={c.label} className="card p-5">
                  <span className="grad inline-flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-lg shadow-indigo-500/25"><c.icon className="h-5 w-5" /></span>
                  <p className="mt-3 font-display text-3xl font-extrabold">{c.value}</p>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{c.label}</p>
                  <p className="mt-0.5 text-xs text-slate-400">{c.sub}</p>
                </div>
              ))}
            </div>
            <div className="mt-6 grid gap-6 lg:grid-cols-3">
              <section className="card p-6">
                <h2 className="font-display text-lg font-bold">Projects by status</h2>
                <ul className="mt-4 space-y-3">
                  {stats.by_status.map((s) => (
                    <li key={s.status} className="flex items-center justify-between text-sm">
                      <StatusBadge status={s.status} /><span className="font-display text-lg font-extrabold">{s.n}</span>
                    </li>
                  ))}
                  {stats.by_status.length === 0 && <li className="text-sm text-slate-500">No projects yet.</li>}
                </ul>
                <h2 className="mt-7 font-display text-lg font-bold">Tasks by status</h2>
                <ul className="mt-4 space-y-3">
                  {['todo', 'in_progress', 'review', 'done'].map((status) => (
                    <li key={status} className="flex items-center justify-between text-sm">
                      <StatusBadge status={status} />
                      <span className="font-display text-lg font-extrabold">{stats.task_status.find((t) => t.status === status)?.n || 0}</span>
                    </li>
                  ))}
                </ul>
              </section>
              <section className="card p-6 lg:col-span-2">
                <h2 className="font-display text-lg font-bold">Recent activity (workspace)</h2>
                <ul className="mt-4 space-y-3.5">
                  {stats.recent.map((a) => (
                    <li key={a.id} className="flex gap-3 text-sm">
                      <Avatar name={a.user_name} size="h-8 w-8 text-[10px]" />
                      <div>
                        <p className="leading-snug text-slate-700">{a.detail || titleCase(a.action)}</p>
                        <p className="mt-0.5 text-xs text-slate-400">{fmtDate(a.created_at)}{a.project_name ? ` · ${a.project_name}` : ''}</p>
                      </div>
                    </li>
                  ))}
                  {stats.recent.length === 0 && <li className="text-sm text-slate-500">No activity yet.</li>}
                </ul>
              </section>
            </div>
          </>
        )
      )}

      {tab === 'users' && (
        <>
          <div className="card mb-5 flex flex-col gap-3 p-4 md:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input className="input !pl-10" placeholder="Search users by name, email or job title…" value={userSearch}
                onChange={(e) => { setUserSearch(e.target.value); setUserPage(1); }} aria-label="Search users" />
            </div>
            <select className="input md:w-44" value={userRole} onChange={(e) => { setUserRole(e.target.value); setUserPage(1); }} aria-label="Filter by role">
              <option value="">All roles</option><option value="admin">Admin</option><option value="user">User</option>
            </select>
          </div>
          {!users ? <Spinner label="Loading users…" /> : (
            <>
              <p className="mb-3 text-sm text-slate-500">{users.total} user{users.total === 1 ? '' : 's'}</p>
              <div className="card overflow-x-auto">
                <table className="w-full min-w-[860px]">
                  <thead className="border-b border-slate-200 bg-slate-50">
                    <tr><th className="th">User</th><th className="th">Role</th><th className="th">Projects</th><th className="th">Open tasks</th><th className="th">Status</th><th className="th">Joined</th><th className="th">Actions</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {users.data.map((u) => (
                      <tr key={u.id} className="transition hover:bg-indigo-50/50">
                        <td className="td">
                          <span className="flex items-center gap-3">
                            <Avatar name={u.name} />
                            <span><span className="block font-semibold">{u.name}{u.id === me?.id ? ' (you)' : ''}</span>
                            <span className="block text-xs text-slate-500">{u.email}{u.job_title ? ` · ${u.job_title}` : ''}</span></span>
                          </span>
                        </td>
                        <td className="td">
                          <select className="input !w-28 !py-1.5" value={u.role} disabled={u.id === me?.id} aria-label={`Role of ${u.name}`}
                            onChange={(e) => patchUser(u, { role: e.target.value })}>
                            <option value="user">User</option><option value="admin">Admin</option>
                          </select>
                        </td>
                        <td className="td">{u.projects_owned} owned · {u.memberships} member</td>
                        <td className="td">{u.open_tasks}</td>
                        <td className="td">{u.is_active
                          ? <span className="badge bg-emerald-100 text-emerald-800"><CheckCircle2 className="h-3 w-3" /> Active</span>
                          : <span className="badge bg-red-100 text-red-800">Deactivated</span>}</td>
                        <td className="td">{fmtDate(u.created_at)}</td>
                        <td className="td">
                          <span className="flex gap-1.5">
                            <button className="btn-ghost !px-3 !py-1.5" disabled={u.id === me?.id}
                              onClick={() => patchUser(u, { is_active: u.is_active ? 0 : 1 })}>
                              {u.is_active ? 'Deactivate' : 'Activate'}
                            </button>
                            <button className="icon-btn hover:!border-red-300 hover:!text-red-600" disabled={u.id === me?.id}
                              aria-label={`Delete ${u.name}`} onClick={() => setDeleteUser(u)}><Trash2 className="h-4 w-4" /></button>
                          </span>
                        </td>
                      </tr>
                    ))}
                    {users.data.length === 0 && <tr><td className="td text-slate-500" colSpan={7}>No users match your search.</td></tr>}
                  </tbody>
                </table>
              </div>
              <Pagination page={users.page} pages={users.pages} onChange={setUserPage} />
            </>
          )}
        </>
      )}

      {tab === 'projects' && (
        <>
          <div className="card mb-5 flex flex-col gap-3 p-4 md:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input className="input !pl-10" placeholder="Search all projects…" value={projSearch}
                onChange={(e) => { setProjSearch(e.target.value); setProjPage(1); }} aria-label="Search projects" />
            </div>
            <select className="input md:w-48" value={projStatus} onChange={(e) => { setProjStatus(e.target.value); setProjPage(1); }} aria-label="Filter by status">
              <option value="">All statuses</option><option value="planning">Planning</option><option value="active">Active</option>
              <option value="on_hold">On hold</option><option value="completed">Completed</option><option value="archived">Archived</option>
            </select>
          </div>
          {!projects ? <Spinner label="Loading projects…" /> : (
            <>
              <p className="mb-3 text-sm text-slate-500">{projects.total} project{projects.total === 1 ? '' : 's'} in the workspace</p>
              <div className="card overflow-x-auto">
                <table className="w-full min-w-[860px]">
                  <thead className="border-b border-slate-200 bg-slate-50">
                    <tr><th className="th">Project</th><th className="th">Owner</th><th className="th">Status</th><th className="th">Progress</th><th className="th">Members</th><th className="th">Due</th><th className="th">Actions</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {projects.data.map((p) => (
                      <tr key={p.id} className="transition hover:bg-indigo-50/50">
                        <td className="td">
                          <Link to={`/projects/${p.id}`} className="font-semibold hover:text-branddark">{p.name}</Link>
                          <span className="block max-w-xs truncate text-xs text-slate-500">{p.description}</span>
                        </td>
                        <td className="td">{p.owner_name}<span className="block text-xs text-slate-500">{p.owner_email}</span></td>
                        <td className="td"><StatusBadge status={p.status} /></td>
                        <td className="td">
                          <span className="flex items-center gap-2"><ProgressBar value={p.progress} className="w-24" /><span className="text-xs font-bold">{p.progress}%</span></span>
                          <span className="text-xs text-slate-500">{p.task_done}/{p.task_total} tasks{p.task_overdue ? ` · ${p.task_overdue} overdue` : ''}</span>
                        </td>
                        <td className="td">{p.member_count}</td>
                        <td className="td">{fmtDate(p.due_date)}</td>
                        <td className="td">
                          <span className="flex gap-1.5">
                            <Link to={`/projects/${p.id}`} className="btn-ghost !px-3 !py-1.5">Open</Link>
                            <button className="icon-btn hover:!border-red-300 hover:!text-red-600" aria-label={`Delete ${p.name}`} onClick={() => setDeleteProject(p)}><Trash2 className="h-4 w-4" /></button>
                          </span>
                        </td>
                      </tr>
                    ))}
                    {projects.data.length === 0 && <tr><td className="td text-slate-500" colSpan={7}>No projects match your search.</td></tr>}
                  </tbody>
                </table>
              </div>
              <Pagination page={projects.page} pages={projects.pages} onChange={setProjPage} />
            </>
          )}
        </>
      )}

      <ConfirmDialog open={!!deleteUser} title="Delete this user?"
        text={`${deleteUser?.name} (${deleteUser?.email}) and their owned projects will be permanently deleted. This cannot be undone.`}
        busy={busy} onConfirm={confirmDeleteUser} onCancel={() => setDeleteUser(null)} />
      <ConfirmDialog open={!!deleteProject} title="Delete this project?"
        text={`“${deleteProject?.name}”, its tasks, comments and memberships will be permanently deleted. This cannot be undone.`}
        busy={busy} onConfirm={confirmDeleteProject} onCancel={() => setDeleteProject(null)} />
    </div>
  );
}
