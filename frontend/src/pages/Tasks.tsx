import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { api, fmtDate, isOverdue, qs, TASK_COLUMNS, type Paged, type Project, type Task } from '../lib/api';
import { PageHead } from '../components/layout';
import { Avatar, EmptyState, ErrorBox, Pagination, PriorityBadge, Spinner, StatusBadge } from '../components/ui';
import { useApp } from '../context/AppContext';

export default function Tasks() {
  const { toast } = useApp();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState<Paged<Task> | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [error, setError] = useState('');
  const search = params.get('search') || '';
  const status = params.get('status') || '';
  const priority = params.get('priority') || '';
  const projectId = params.get('project_id') || '';
  const scope = params.get('scope') || 'me';
  const overdue = params.get('overdue') || '';
  const sort = params.get('sort') || 'due';
  const page = Math.max(1, parseInt(params.get('page') || '1', 10) || 1);
  const [searchInput, setSearchInput] = useState(search);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
  };

  const load = useCallback(() => {
    setError('');
    api<Paged<Task>>(`/api/tasks${qs({
      search, status, priority, project_id: projectId, sort, page, limit: 12,
      assignee: scope === 'me' ? 'me' : undefined, overdue: overdue || undefined,
    })}`).then(setData).catch((e) => setError(e.message));
  }, [search, status, priority, projectId, scope, overdue, sort, page]);
  useEffect(load, [load]);
  useEffect(() => {
    api<Paged<Project>>('/api/projects?limit=50').then((r) => setProjects(r.data)).catch(() => {});
  }, []);

  const move = async (task: Task, nextStatus: string) => {
    try {
      const r = await api<{ message: string }>(`/api/tasks/${task.id}/status`, { method: 'PATCH', body: JSON.stringify({ status: nextStatus }) });
      toast(r.message); load();
    } catch (e: any) { toast(e.message, 'error'); }
  };

  return (
    <div>
      <PageHead title="Tasks" sub="Work across all your projects. Move a task's status right from this list — it saves to the database." />
      <div className="card mb-6 flex flex-col gap-3 p-4">
        <div className="flex flex-col gap-3 md:flex-row">
          <form className="relative flex-1" onSubmit={(e) => { e.preventDefault(); setParam('search', searchInput.trim()); }}>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className="input !pl-10" placeholder="Search tasks or projects…" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} aria-label="Search tasks" />
          </form>
          <select className="input md:w-44" value={scope} onChange={(e) => setParam('scope', e.target.value)} aria-label="Task scope">
            <option value="me">Assigned to me</option><option value="all">All my projects</option>
          </select>
          <select className="input md:w-44" value={status} onChange={(e) => setParam('status', e.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option>
            {TASK_COLUMNS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-3 md:flex-row">
          <select className="input md:w-44" value={priority} onChange={(e) => setParam('priority', e.target.value)} aria-label="Filter by priority">
            <option value="">All priorities</option><option value="urgent">Urgent</option><option value="high">High</option>
            <option value="medium">Medium</option><option value="low">Low</option>
          </select>
          <select className="input md:flex-1" value={projectId} onChange={(e) => setParam('project_id', e.target.value)} aria-label="Filter by project">
            <option value="">All projects</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <select className="input md:w-48" value={sort} onChange={(e) => setParam('sort', e.target.value)} aria-label="Sort tasks">
            <option value="due">Due date</option><option value="priority">Priority</option><option value="newest">Newest first</option>
          </select>
          <label className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold">
            <input type="checkbox" className="h-4 w-4 accent-indigo-600" checked={overdue === '1'}
              onChange={(e) => setParam('overdue', e.target.checked ? '1' : '')} /> Overdue only
          </label>
        </div>
      </div>

      {error && <ErrorBox message={error} retry={load} />}
      {!data && !error && <Spinner label="Loading tasks…" />}
      {data && data.data.length === 0 && (
        <EmptyState title="No tasks found" text="Try different filters, or create tasks from a project board."
          action={<Link to="/projects" className="btn-primary">Go to projects</Link>} />
      )}
      {data && data.data.length > 0 && (
        <>
          <p className="mb-4 text-sm text-slate-500">Showing {data.data.length} of {data.total} task{data.total === 1 ? '' : 's'}</p>
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[820px]">
              <thead className="border-b border-slate-200 bg-slate-50">
                <tr><th className="th">Task</th><th className="th">Project</th><th className="th">Status</th><th className="th">Priority</th><th className="th">Assignee</th><th className="th">Deadline</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.data.map((t) => (
                  <tr key={t.id} className="transition hover:bg-indigo-50/50">
                    <td className="td">
                      <Link to={`/projects/${t.project_id}`} className="font-semibold hover:text-branddark">{t.title}</Link>
                      {t.description && <span className="block max-w-sm truncate text-xs text-slate-500">{t.description}</span>}
                    </td>
                    <td className="td"><Link to={`/projects/${t.project_id}`} className="font-medium text-branddark hover:underline">{t.project_name}</Link></td>
                    <td className="td">
                      <select className="input !w-36 !py-1.5" value={t.status} aria-label={`Status of ${t.title}`} onChange={(e) => move(t, e.target.value)}>
                        {TASK_COLUMNS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                      </select>
                    </td>
                    <td className="td"><PriorityBadge priority={t.priority} /></td>
                    <td className="td"><span className="flex items-center gap-2"><Avatar name={t.assignee_name} size="h-7 w-7 text-[10px]" />{t.assignee_name || 'Unassigned'}</span></td>
                    <td className={`td font-medium ${isOverdue(t) ? 'text-red-600' : ''}`}>{fmtDate(t.due_date)}{isOverdue(t) ? ' · overdue' : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="sr-only"><StatusBadge status="todo" /></div>
          <Pagination page={data.page} pages={data.pages} onChange={(p) => setParam('page', String(p))} />
        </>
      )}
    </div>
  );
}
