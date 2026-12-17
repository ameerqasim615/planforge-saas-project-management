import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, ChevronLeft, ChevronRight, History, KanbanSquare, List, Pencil, Plus,
  Search, Send, Trash2, UserPlus, Users,
} from 'lucide-react';
import {
  api, fmtDate, qs, TASK_COLUMNS, titleCase,
  type Activity, type Comment, type Member, type Paged, type Project, type Task,
} from '../lib/api';
import { useApp } from '../context/AppContext';
import {
  Avatar, ConfirmDialog, EmptyState, ErrorBox, Modal, PriorityBadge, ProgressBar,
  Spinner, StatusBadge, TaskMeta,
} from '../components/ui';
import { ProjectForm, TaskForm } from '../components/forms';

type Tab = 'board' | 'list' | 'team' | 'activity';

export default function ProjectDetail() {
  const { id } = useParams();
  const projectId = Number(id);
  const navigate = useNavigate();
  const { user, toast } = useApp();
  const [project, setProject] = useState<Project | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [tab, setTab] = useState<Tab>('board');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [priority, setPriority] = useState('');
  const [assignee, setAssignee] = useState('');
  const [taskModal, setTaskModal] = useState<{ open: boolean; task?: Task; status?: string }>({ open: false });
  const [detailTask, setDetailTask] = useState<Task | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [editProject, setEditProject] = useState(false);
  const [deleteProject, setDeleteProject] = useState(false);
  const [deleteTask, setDeleteTask] = useState<Task | null>(null);
  const [removeMember, setRemoveMember] = useState<Member | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragId, setDragId] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState('');
  const [invite, setInvite] = useState({ email: '', role: 'member' });
  const [suggestions, setSuggestions] = useState<{ id: number; name: string; email: string; job_title?: string }[]>([]);

  const myRole = project?.my_role || '';
  const canEdit = user?.role === 'admin' || myRole !== 'viewer';
  const canManage = user?.role === 'admin' || ['owner', 'admin'].includes(myRole);

  const load = useCallback(async () => {
    setError('');
    try {
      const [p, t] = await Promise.all([
        api<{ data: Project; members: Member[] }>(`/api/projects/${projectId}`),
        api<Paged<Task>>(`/api/projects/${projectId}/tasks?limit=200`),
      ]);
      setProject(p.data); setMembers(p.members); setTasks(t.data);
    } catch (e: any) { setError(e.message); } finally { setLoading(false); }
  }, [projectId]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (tab !== 'activity') return;
    api<Paged<Activity>>(`/api/activity${qs({ project_id: projectId, limit: 50 })}`)
      .then((r) => setActivity(r.data)).catch((e) => toast(e.message, 'error'));
  }, [tab, projectId, toast]);

  const moveTask = async (task: Task, status: string) => {
    if (task.status === status) return;
    const prev = tasks;
    setTasks((ts) => ts.map((t) => (t.id === task.id ? { ...t, status } : t)));
    try {
      const r = await api<{ data: Task; project: Project; message: string }>(`/api/tasks/${task.id}/status`, {
        method: 'PATCH', body: JSON.stringify({ status }),
      });
      setTasks((ts) => ts.map((t) => (t.id === task.id ? r.data : t)));
      setProject((p) => (p ? { ...p, ...r.project, my_role: p.my_role } : p));
      toast(r.message);
    } catch (e: any) { setTasks(prev); toast(e.message, 'error'); }
  };

  const openDetail = async (task: Task) => {
    setDetailTask(task); setComments([]);
    try {
      const r = await api<{ data: Task; comments: Comment[] }>(`/api/tasks/${task.id}`);
      setDetailTask(r.data); setComments(r.comments);
    } catch (e: any) { toast(e.message, 'error'); }
  };

  const submitComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!detailTask || !commentText.trim()) return;
    try {
      await api(`/api/tasks/${detailTask.id}/comments`, { method: 'POST', body: JSON.stringify({ body: commentText.trim() }) });
      setCommentText('');
      const r = await api<{ data: Task; comments: Comment[] }>(`/api/tasks/${detailTask.id}`);
      setComments(r.comments); setDetailTask(r.data);
      setTasks((ts) => ts.map((t) => (t.id === r.data.id ? r.data : t)));
      toast('Comment added.');
    } catch (err: any) { toast(err.message, 'error'); }
  };

  const searchUsers = async (q: string) => {
    setInvite((v) => ({ ...v, email: q }));
    if (q.trim().length < 2) { setSuggestions([]); return; }
    try {
      const r = await api<{ data: typeof suggestions }>(`/api/users/search${qs({ q: q.trim() })}`);
      setSuggestions(r.data.filter((s) => !members.some((m) => m.user_id === s.id)));
    } catch { setSuggestions([]); }
  };

  const addMember = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      const r = await api<{ data: Member[]; message: string }>(`/api/projects/${projectId}/members`, {
        method: 'POST', body: JSON.stringify(invite),
      });
      setMembers(r.data); setInvite({ email: '', role: 'member' }); setSuggestions([]);
      toast(r.message); load();
    } catch (err: any) { toast(err.message, 'error'); } finally { setBusy(false); }
  };

  const changeRole = async (member: Member, role: string) => {
    try {
      const r = await api<{ data: Member[]; message: string }>(`/api/projects/${projectId}/members/${member.user_id}`, {
        method: 'PATCH', body: JSON.stringify({ role }),
      });
      setMembers(r.data); toast(r.message);
    } catch (e: any) { toast(e.message, 'error'); }
  };

  const confirmRemoveMember = async () => {
    if (!removeMember) return; setBusy(true);
    try {
      const r = await api<{ data: Member[]; message: string }>(`/api/projects/${projectId}/members/${removeMember.user_id}`, { method: 'DELETE' });
      setMembers(r.data); toast(r.message); setRemoveMember(null); load();
    } catch (e: any) { toast(e.message, 'error'); } finally { setBusy(false); }
  };

  const confirmDeleteTask = async () => {
    if (!deleteTask) return; setBusy(true);
    try {
      const r = await api<{ message: string }>(`/api/tasks/${deleteTask.id}`, { method: 'DELETE' });
      toast(r.message); setDeleteTask(null); setDetailTask(null); load();
    } catch (e: any) { toast(e.message, 'error'); } finally { setBusy(false); }
  };

  const confirmDeleteProject = async () => {
    setBusy(true);
    try {
      const r = await api<{ message: string }>(`/api/projects/${projectId}`, { method: 'DELETE' });
      toast(r.message); navigate('/projects');
    } catch (e: any) { toast(e.message, 'error'); setBusy(false); }
  };

  if (loading) return <Spinner label="Loading project…" />;
  if (error || !project) return <ErrorBox message={error || 'Project not found.'} retry={load} />;

  const filtered = tasks.filter((t) =>
    (!search || `${t.title} ${t.description}`.toLowerCase().includes(search.toLowerCase())) &&
    (!priority || t.priority === priority) &&
    (!assignee || String(t.assignee_id || '') === assignee));

  const tabs: { key: Tab; label: string; icon: any }[] = [
    { key: 'board', label: 'Board', icon: KanbanSquare },
    { key: 'list', label: 'List', icon: List },
    { key: 'team', label: `Team (${members.length})`, icon: Users },
    { key: 'activity', label: 'Activity', icon: History },
  ];

  const taskCard = (t: Task) => {
    const idx = TASK_COLUMNS.findIndex((c) => c.key === t.status);
    return (
      <article key={t.id} draggable={canEdit}
        onDragStart={() => setDragId(t.id)} onDragEnd={() => { setDragId(null); setDragOver(''); }}
        className={`rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm transition hover:shadow-md ${dragId === t.id ? 'opacity-50' : ''} ${canEdit ? 'cursor-grab active:cursor-grabbing' : ''}`}>
        <button className="block w-full text-left" onClick={() => openDetail(t)}>
          <h4 className="text-sm font-semibold leading-snug">{t.title}</h4>
          {t.description && <p className="mt-1 line-clamp-2 text-xs text-slate-500">{t.description}</p>}
        </button>
        <div className="mt-3"><TaskMeta t={t} /></div>
        {canEdit && (
          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
            <div className="flex gap-1">
              <button className="icon-btn !h-7 !w-7" disabled={idx <= 0} aria-label={`Move ${t.title} back`}
                onClick={() => moveTask(t, TASK_COLUMNS[idx - 1].key)}><ChevronLeft className="h-4 w-4" /></button>
              <button className="icon-btn !h-7 !w-7" disabled={idx >= TASK_COLUMNS.length - 1} aria-label={`Move ${t.title} forward`}
                onClick={() => moveTask(t, TASK_COLUMNS[idx + 1].key)}><ChevronRight className="h-4 w-4" /></button>
            </div>
            <div className="flex gap-1">
              <button className="icon-btn !h-7 !w-7" aria-label={`Edit ${t.title}`} onClick={() => setTaskModal({ open: true, task: t })}><Pencil className="h-3.5 w-3.5" /></button>
              <button className="icon-btn !h-7 !w-7 hover:!border-red-300 hover:!text-red-600" aria-label={`Delete ${t.title}`} onClick={() => setDeleteTask(t)}><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          </div>
        )}
      </article>
    );
  };

  return (
    <div>
      <Link to="/projects" className="mb-4 inline-flex items-center gap-1.5 text-sm font-bold text-branddark hover:underline">
        <ArrowLeft className="h-4 w-4" /> All projects
      </Link>
      <div className="card overflow-hidden">
        <div className="h-2 bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500" />
        <div className="p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-2xl">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="font-display text-3xl font-extrabold tracking-tight">{project.name}</h1>
                <StatusBadge status={project.status} />
                {myRole && <span className="badge bg-violet-100 text-violet-800">You: {myRole}</span>}
              </div>
              <p className="mt-2 text-slate-600">{project.description || 'No description yet.'}</p>
              <p className="mt-3 text-xs font-medium text-slate-500">
                Owner {project.owner_name} · {fmtDate(project.start_date)} → {fmtDate(project.due_date)} · {members.length} members
                {project.task_overdue > 0 && <span className="font-bold text-red-600"> · {project.task_overdue} overdue task{project.task_overdue === 1 ? '' : 's'}</span>}
              </p>
            </div>
            <div className="flex gap-2">
              {canManage && <button className="btn-ghost" onClick={() => setEditProject(true)}><Pencil className="h-4 w-4" /> Edit</button>}
              {(user?.role === 'admin' || myRole === 'owner') && (
                <button className="btn-ghost hover:!border-red-300 hover:!text-red-600" onClick={() => setDeleteProject(true)}><Trash2 className="h-4 w-4" /> Delete</button>
              )}
              {canEdit && <button className="btn-primary" onClick={() => setTaskModal({ open: true })}><Plus className="h-4 w-4" /> New task</button>}
            </div>
          </div>
          <div className="mt-6">
            <div className="flex items-center justify-between text-sm font-semibold">
              <span className="text-slate-600">{project.task_done} of {project.task_total} tasks completed</span>
              <span className="font-display text-lg font-extrabold text-branddark">{project.progress}%</span>
            </div>
            <ProgressBar value={project.progress} className="mt-2 !h-3" />
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Project views">
        {tabs.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${tab === t.key ? 'grad text-white shadow-lg shadow-indigo-500/25' : 'border border-slate-300 bg-white text-slate-600 hover:border-indigo-300 hover:text-branddark'}`}>
            <t.icon className="h-4 w-4" /> {t.label}
          </button>
        ))}
      </div>

      {(tab === 'board' || tab === 'list') && (
        <div className="card mt-5 flex flex-col gap-3 p-4 md:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className="input !pl-10" placeholder="Search tasks…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search tasks" />
          </div>
          <select className="input md:w-44" value={priority} onChange={(e) => setPriority(e.target.value)} aria-label="Filter by priority">
            <option value="">All priorities</option><option value="urgent">Urgent</option><option value="high">High</option>
            <option value="medium">Medium</option><option value="low">Low</option>
          </select>
          <select className="input md:w-52" value={assignee} onChange={(e) => setAssignee(e.target.value)} aria-label="Filter by assignee">
            <option value="">All assignees</option>
            {members.map((m) => <option key={m.user_id} value={m.user_id}>{m.name}</option>)}
          </select>
        </div>
      )}

      {tab === 'board' && (
        <div className="kanban-scroll mt-5 grid gap-4 overflow-x-auto pb-2 md:grid-cols-2 xl:grid-cols-4">
          {TASK_COLUMNS.map((col) => {
            const colTasks = filtered.filter((t) => t.status === col.key);
            return (
              <section key={col.key} aria-label={`${col.label} column`}
                onDragOver={(e) => { e.preventDefault(); setDragOver(col.key); }}
                onDragLeave={() => setDragOver('')}
                onDrop={(e) => {
                  e.preventDefault(); setDragOver('');
                  const t = tasks.find((x) => x.id === dragId);
                  if (t) moveTask(t, col.key);
                  setDragId(null);
                }}
                className={`min-h-48 rounded-2xl bg-slate-100/90 p-3 ${dragOver === col.key ? 'drag-over' : ''}`}>
                <header className="mb-3 flex items-center gap-2 px-1">
                  <span className={`h-2.5 w-2.5 rounded-full ${col.dot}`} />
                  <h3 className="text-sm font-bold uppercase tracking-wide text-slate-700">{col.label}</h3>
                  <span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold text-slate-500">{colTasks.length}</span>
                  {canEdit && (
                    <button className="icon-btn ml-auto !h-7 !w-7" aria-label={`Add task to ${col.label}`}
                      onClick={() => setTaskModal({ open: true, status: col.key })}><Plus className="h-4 w-4" /></button>
                  )}
                </header>
                <div className="space-y-3">
                  {colTasks.map(taskCard)}
                  {colTasks.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-400">No tasks here{canEdit ? ' — drag one in or tap +' : ''}.</p>}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {tab === 'list' && (
        <div className="card mt-5 overflow-x-auto">
          {filtered.length === 0
            ? <div className="p-6"><EmptyState title="No tasks match" text="Adjust the filters or create a new task." /></div>
            : <table className="w-full min-w-[760px]">
                <thead className="border-b border-slate-200 bg-slate-50">
                  <tr><th className="th">Task</th><th className="th">Status</th><th className="th">Priority</th><th className="th">Assignee</th><th className="th">Deadline</th><th className="th">Actions</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((t) => (
                    <tr key={t.id} className="transition hover:bg-indigo-50/50">
                      <td className="td"><button className="font-semibold hover:text-branddark" onClick={() => openDetail(t)}>{t.title}</button></td>
                      <td className="td">
                        {canEdit
                          ? <select className="input !w-36 !py-1.5" value={t.status} aria-label={`Status of ${t.title}`} onChange={(e) => moveTask(t, e.target.value)}>
                              {TASK_COLUMNS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                            </select>
                          : <StatusBadge status={t.status} />}
                      </td>
                      <td className="td"><PriorityBadge priority={t.priority} /></td>
                      <td className="td"><span className="flex items-center gap-2"><Avatar name={t.assignee_name} size="h-7 w-7 text-[10px]" />{t.assignee_name || 'Unassigned'}</span></td>
                      <td className="td">{fmtDate(t.due_date)}</td>
                      <td className="td">
                        {canEdit && <span className="flex gap-1">
                          <button className="icon-btn" aria-label={`Edit ${t.title}`} onClick={() => setTaskModal({ open: true, task: t })}><Pencil className="h-4 w-4" /></button>
                          <button className="icon-btn hover:!border-red-300 hover:!text-red-600" aria-label={`Delete ${t.title}`} onClick={() => setDeleteTask(t)}><Trash2 className="h-4 w-4" /></button>
                        </span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>}
        </div>
      )}

      {tab === 'team' && (
        <div className="mt-5 grid gap-6 lg:grid-cols-3">
          <section className="card overflow-x-auto lg:col-span-2">
            <h3 className="p-5 pb-0 font-display text-lg font-bold">Project members</h3>
            <table className="mt-3 w-full min-w-[560px]">
              <thead className="border-y border-slate-200 bg-slate-50">
                <tr><th className="th">Member</th><th className="th">Role</th><th className="th">Open tasks</th><th className="th">Joined</th><th className="th">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {members.map((m) => (
                  <tr key={m.user_id}>
                    <td className="td">
                      <span className="flex items-center gap-3">
                        <Avatar name={m.name} />
                        <span><span className="block font-semibold">{m.name}{m.user_id === user?.id ? ' (you)' : ''}</span>
                        <span className="block text-xs text-slate-500">{m.email}{m.job_title ? ` · ${m.job_title}` : ''}</span></span>
                      </span>
                    </td>
                    <td className="td">
                      {canManage && m.role !== 'owner'
                        ? <select className="input !w-32 !py-1.5" value={m.role} aria-label={`Role of ${m.name}`} onChange={(e) => changeRole(m, e.target.value)}>
                            <option value="admin">Admin</option><option value="member">Member</option><option value="viewer">Viewer</option>
                          </select>
                        : <span className="badge bg-violet-100 text-violet-800">{titleCase(m.role)}</span>}
                    </td>
                    <td className="td">{m.open_tasks}</td>
                    <td className="td">{fmtDate(m.joined_at)}</td>
                    <td className="td">
                      {m.role !== 'owner' && (canManage || m.user_id === user?.id) && (
                        <button className="btn-ghost !px-3 !py-1.5 hover:!border-red-300 hover:!text-red-600" onClick={() => setRemoveMember(m)}>
                          {m.user_id === user?.id ? 'Leave' : 'Remove'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="grid gap-3 p-5 text-xs text-slate-500 sm:grid-cols-2">
              <p><strong className="text-ink">Owner / Admin:</strong> edit the project, manage members and tasks.</p>
              <p><strong className="text-ink">Member:</strong> create, edit, assign and move tasks.</p>
              <p><strong className="text-ink">Viewer:</strong> read-only access to board, list and activity.</p>
              <p>Roles are enforced by the API on every request.</p>
            </div>
          </section>

          <section className="card h-fit p-6">
            <h3 className="flex items-center gap-2 font-display text-lg font-bold"><UserPlus className="h-5 w-5 text-branddark" /> Add a teammate</h3>
            {canManage ? (
              <form onSubmit={addMember} className="mt-4 space-y-4">
                <div className="relative">
                  <label className="label" htmlFor="invite-email">Email address</label>
                  <input id="invite-email" type="email" className="input" placeholder="teammate@company.com"
                    value={invite.email} onChange={(e) => searchUsers(e.target.value)} required autoComplete="off" />
                  {suggestions.length > 0 && (
                    <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
                      {suggestions.map((s) => (
                        <li key={s.id}>
                          <button type="button" className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left text-sm hover:bg-indigo-50"
                            onClick={() => { setInvite((v) => ({ ...v, email: s.email })); setSuggestions([]); }}>
                            <Avatar name={s.name} size="h-8 w-8 text-[10px]" />
                            <span><span className="block font-semibold">{s.name}</span><span className="block text-xs text-slate-500">{s.email}</span></span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-1.5 text-xs text-slate-400">Start typing to search registered users, or enter their exact email.</p>
                </div>
                <div><label className="label" htmlFor="invite-role">Role</label>
                  <select id="invite-role" className="input" value={invite.role} onChange={(e) => setInvite((v) => ({ ...v, role: e.target.value }))}>
                    <option value="admin">Admin</option><option value="member">Member</option><option value="viewer">Viewer</option>
                  </select></div>
                <button type="submit" className="btn-primary w-full" disabled={busy}>{busy ? 'Adding…' : 'Add to project'}</button>
                <p className="text-xs text-slate-400">They receive an in-app notification.</p>
              </form>
            ) : (
              <p className="mt-3 text-sm text-slate-500">Only the project owner or a project admin can add members. Your role here is <strong>{myRole}</strong>.</p>
            )}
          </section>
        </div>
      )}

      {tab === 'activity' && (
        <section className="card mt-5 p-6">
          <h3 className="mb-5 font-display text-lg font-bold">Project activity</h3>
          {activity.length === 0
            ? <p className="text-sm text-slate-500">No activity recorded for this project yet.</p>
            : <ol className="relative space-y-5 border-l-2 border-indigo-100 pl-6">
                {activity.map((a) => (
                  <li key={a.id} className="relative">
                    <span className="absolute -left-[31px] top-0"><Avatar name={a.user_name} size="h-6 w-6 text-[9px]" /></span>
                    <p className="text-sm text-slate-700">{a.detail || titleCase(a.action)}</p>
                    <p className="mt-0.5 text-xs text-slate-400">{fmtDate(a.created_at)} · {titleCase(a.action)}</p>
                  </li>
                ))}
              </ol>}
        </section>
      )}

      <Modal open={taskModal.open} title={taskModal.task ? 'Edit task' : 'Create task'} onClose={() => setTaskModal({ open: false })}>
        <TaskForm projectId={projectId} members={members} initial={taskModal.task} defaultStatus={taskModal.status}
          onDone={() => { setTaskModal({ open: false }); load(); }} />
      </Modal>

      <Modal open={editProject} title="Edit project" onClose={() => setEditProject(false)}>
        <ProjectForm initial={project} onDone={() => { setEditProject(false); load(); }} />
      </Modal>

      <Modal open={!!detailTask} title={detailTask?.title || 'Task'} onClose={() => setDetailTask(null)} wide>
        {detailTask && (
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={detailTask.status} />
              <PriorityBadge priority={detailTask.priority} />
              <span className="text-sm text-slate-500">Due {fmtDate(detailTask.due_date)}</span>
            </div>
            <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{detailTask.description || 'No description.'}</p>
            <dl className="mt-5 grid grid-cols-2 gap-4 rounded-2xl bg-slate-50 p-4 text-sm">
              <div><dt className="label">Assignee</dt><dd className="flex items-center gap-2 font-semibold"><Avatar name={detailTask.assignee_name} size="h-7 w-7 text-[10px]" />{detailTask.assignee_name || 'Unassigned'}</dd></div>
              <div><dt className="label">Created by</dt><dd className="font-semibold">{detailTask.creator_name || '—'}</dd></div>
              <div><dt className="label">Created</dt><dd>{fmtDate(detailTask.created_at)}</dd></div>
              <div><dt className="label">Project</dt><dd>{detailTask.project_name || project.name}</dd></div>
            </dl>
            {canEdit && (
              <div className="mt-5 flex flex-wrap gap-2">
                <select className="input !w-44" value={detailTask.status} aria-label="Move task to status"
                  onChange={async (e) => { await moveTask(detailTask, e.target.value); setDetailTask((t) => (t ? { ...t, status: e.target.value } : t)); }}>
                  {TASK_COLUMNS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                </select>
                <button className="btn-ghost" onClick={() => { setTaskModal({ open: true, task: detailTask }); setDetailTask(null); }}><Pencil className="h-4 w-4" /> Edit task</button>
                <button className="btn-ghost hover:!border-red-300 hover:!text-red-600" onClick={() => setDeleteTask(detailTask)}><Trash2 className="h-4 w-4" /> Delete</button>
              </div>
            )}
            <h4 className="mt-7 font-display text-base font-bold">Comments ({comments.length})</h4>
            <ul className="mt-3 space-y-4">
              {comments.map((cm) => (
                <li key={cm.id} className="flex gap-3">
                  <Avatar name={cm.user_name} size="h-8 w-8 text-[10px]" />
                  <div className="rounded-2xl rounded-tl-md bg-slate-50 px-4 py-3">
                    <p className="text-xs font-bold">{cm.user_name} <span className="ml-2 font-medium text-slate-400">{fmtDate(cm.created_at)}</span></p>
                    <p className="mt-1 text-sm text-slate-700">{cm.body}</p>
                  </div>
                </li>
              ))}
              {comments.length === 0 && <li className="text-sm text-slate-400">No comments yet. Start the conversation below.</li>}
            </ul>
            <form onSubmit={submitComment} className="mt-5 flex gap-2">
              <input className="input flex-1" placeholder="Write a comment…" value={commentText}
                onChange={(e) => setCommentText(e.target.value)} maxLength={2000} aria-label="Write a comment" />
              <button type="submit" className="btn-primary shrink-0" disabled={!commentText.trim()}><Send className="h-4 w-4" /> Post</button>
            </form>
          </div>
        )}
      </Modal>

      <ConfirmDialog open={deleteProject} title="Delete this project?"
        text={`“${project.name}”, its tasks, comments and memberships will be permanently deleted. This cannot be undone.`}
        busy={busy} onConfirm={confirmDeleteProject} onCancel={() => setDeleteProject(false)} />
      <ConfirmDialog open={!!deleteTask} title="Delete this task?"
        text={`“${deleteTask?.title}” and its comments will be permanently deleted.`}
        busy={busy} onConfirm={confirmDeleteTask} onCancel={() => setDeleteTask(null)} />
      <ConfirmDialog open={!!removeMember} title={removeMember?.user_id === user?.id ? 'Leave this project?' : 'Remove this member?'}
        text={removeMember?.user_id === user?.id
          ? 'You will lose access to this project and your assigned tasks will become unassigned.'
          : `${removeMember?.name} will lose access and their assigned tasks in this project will become unassigned.`}
        confirmLabel={removeMember?.user_id === user?.id ? 'Leave project' : 'Remove member'}
        busy={busy} onConfirm={confirmRemoveMember} onCancel={() => setRemoveMember(null)} />
    </div>
  );
}
