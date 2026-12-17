import { useState, type FormEvent } from 'react';
import { api, type Member, type Project, type Task } from '../lib/api';
import { useApp } from '../context/AppContext';

const COLORS = ['indigo', 'violet', 'fuchsia', 'sky', 'emerald', 'amber', 'rose'];

export function ProjectForm({ initial, onDone }: { initial?: Project; onDone: (p: Project) => void }) {
  const { toast } = useApp();
  const [form, setForm] = useState({
    name: initial?.name || '', description: initial?.description || '',
    status: initial?.status || 'active', color: initial?.color || 'indigo',
    start_date: initial?.start_date || '', due_date: initial?.due_date || '',
  });
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (form.name.trim().length < 3) { toast('Project name must be at least 3 characters.', 'error'); return; }
    if (form.start_date && form.due_date && form.due_date < form.start_date) { toast('Due date cannot be before the start date.', 'error'); return; }
    setBusy(true);
    try {
      const payload = { ...form, start_date: form.start_date || null, due_date: form.due_date || null };
      const r = initial
        ? await api<{ data: Project; message: string }>(`/api/projects/${initial.id}`, { method: 'PUT', body: JSON.stringify(payload) })
        : await api<{ data: Project; message: string }>('/api/projects', { method: 'POST', body: JSON.stringify(payload) });
      toast(r.message); onDone(r.data);
    } catch (err: any) { toast(err.message, 'error'); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <div><label className="label" htmlFor="p-name">Project name *</label>
        <input id="p-name" className="input" value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Website Relaunch" required minLength={3} maxLength={120} /></div>
      <div><label className="label" htmlFor="p-desc">Description</label>
        <textarea id="p-desc" className="input" rows={3} value={form.description} onChange={(e) => set('description', e.target.value)} placeholder="What is this project about? Goals, scope, links…" maxLength={3000} /></div>
      <div className="grid grid-cols-2 gap-4">
        <div><label className="label" htmlFor="p-status">Status</label>
          <select id="p-status" className="input" value={form.status} onChange={(e) => set('status', e.target.value)}>
            <option value="planning">Planning</option><option value="active">Active</option>
            <option value="on_hold">On hold</option><option value="completed">Completed</option><option value="archived">Archived</option>
          </select></div>
        <div><span className="label">Colour</span>
          <div className="flex flex-wrap gap-2 pt-1">
            {COLORS.map((col) => (
              <button key={col} type="button" aria-label={`Colour ${col}`} aria-pressed={form.color === col}
                onClick={() => set('color', col)}
                className={`h-8 w-8 rounded-full bg-gradient-to-br ${col === 'indigo' ? 'from-indigo-500 to-violet-500' : col === 'violet' ? 'from-violet-500 to-purple-500' : col === 'fuchsia' ? 'from-fuchsia-500 to-pink-500' : col === 'sky' ? 'from-sky-500 to-cyan-400' : col === 'emerald' ? 'from-emerald-500 to-teal-400' : col === 'amber' ? 'from-amber-500 to-orange-400' : 'from-rose-500 to-red-400'} ${form.color === col ? 'ring-2 ring-ink ring-offset-2' : ''}`} />
            ))}
          </div></div>
        <div><label className="label" htmlFor="p-start">Start date</label>
          <input id="p-start" type="date" className="input" value={form.start_date} onChange={(e) => set('start_date', e.target.value)} /></div>
        <div><label className="label" htmlFor="p-due">Due date</label>
          <input id="p-due" type="date" className="input" value={form.due_date} onChange={(e) => set('due_date', e.target.value)} /></div>
      </div>
      <div className="flex justify-end gap-3 pt-1">
        <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Saving…' : initial ? 'Save changes' : 'Create project'}</button>
      </div>
    </form>
  );
}

export function TaskForm({ projectId, members, initial, defaultStatus, onDone }: {
  projectId: number; members: Member[]; initial?: Task; defaultStatus?: string; onDone: (t: Task) => void;
}) {
  const { toast } = useApp();
  const [form, setForm] = useState({
    title: initial?.title || '', description: initial?.description || '',
    status: initial?.status || defaultStatus || 'todo', priority: initial?.priority || 'medium',
    assignee_id: initial?.assignee_id ? String(initial.assignee_id) : '', due_date: initial?.due_date || '',
  });
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (form.title.trim().length < 3) { toast('Task title must be at least 3 characters.', 'error'); return; }
    setBusy(true);
    try {
      const payload = { ...form, assignee_id: form.assignee_id ? +form.assignee_id : null, due_date: form.due_date || null };
      const r = initial
        ? await api<{ data: Task; message: string }>(`/api/tasks/${initial.id}`, { method: 'PUT', body: JSON.stringify(payload) })
        : await api<{ data: Task; message: string }>(`/api/projects/${projectId}/tasks`, { method: 'POST', body: JSON.stringify(payload) });
      toast(r.message); onDone(r.data);
    } catch (err: any) { toast(err.message, 'error'); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <div><label className="label" htmlFor="t-title">Task title *</label>
        <input id="t-title" className="input" value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Design the pricing page" required minLength={3} maxLength={160} /></div>
      <div><label className="label" htmlFor="t-desc">Description</label>
        <textarea id="t-desc" className="input" rows={3} value={form.description} onChange={(e) => set('description', e.target.value)} placeholder="Details, acceptance criteria, links…" maxLength={3000} /></div>
      <div className="grid grid-cols-2 gap-4">
        <div><label className="label" htmlFor="t-status">Status</label>
          <select id="t-status" className="input" value={form.status} onChange={(e) => set('status', e.target.value)}>
            <option value="todo">To Do</option><option value="in_progress">In Progress</option>
            <option value="review">Review</option><option value="done">Done</option>
          </select></div>
        <div><label className="label" htmlFor="t-priority">Priority</label>
          <select id="t-priority" className="input" value={form.priority} onChange={(e) => set('priority', e.target.value)}>
            <option value="low">Low</option><option value="medium">Medium</option>
            <option value="high">High</option><option value="urgent">Urgent</option>
          </select></div>
        <div><label className="label" htmlFor="t-assignee">Assign to</label>
          <select id="t-assignee" className="input" value={form.assignee_id} onChange={(e) => set('assignee_id', e.target.value)}>
            <option value="">Unassigned</option>
            {members.map((m) => <option key={m.user_id} value={m.user_id}>{m.name} ({m.role})</option>)}
          </select></div>
        <div><label className="label" htmlFor="t-due">Deadline</label>
          <input id="t-due" type="date" className="input" value={form.due_date} onChange={(e) => set('due_date', e.target.value)} /></div>
      </div>
      <div className="flex justify-end gap-3 pt-1">
        <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Saving…' : initial ? 'Save changes' : 'Create task'}</button>
      </div>
    </form>
  );
}
