export type Role = 'admin' | 'user';
export interface User { id: number; name: string; email: string; role: Role; job_title?: string; is_active?: number; created_at?: string; projects_owned?: number; memberships?: number; open_tasks?: number }
export interface Project {
  id: number; name: string; description: string; status: string; color: string;
  owner_id: number; owner_name?: string; owner_email?: string;
  start_date?: string | null; due_date?: string | null;
  member_count: number; task_total: number; task_done: number; task_overdue: number; progress: number;
  my_role?: string | null; created_at: string; updated_at: string;
}
export interface Member { project_id: number; user_id: number; role: string; joined_at: string; name: string; email: string; job_title?: string; global_role: string; open_tasks: number }
export interface Task {
  id: number; project_id: number; project_name?: string; project_color?: string;
  title: string; description: string; status: string; priority: string;
  assignee_id: number | null; assignee_name?: string | null; assignee_email?: string | null;
  created_by: number; creator_name?: string; due_date?: string | null; position: number;
  comment_count?: number; completed_at?: string | null; created_at: string; updated_at: string;
}
export interface Comment { id: number; task_id: number; user_id: number; user_name: string; body: string; created_at: string }
export interface Notification { id: number; user_id: number; type: string; title: string; body: string; link: string; is_read: number; created_at: string }
export interface Activity { id: number; user_id: number | null; user_name?: string | null; project_id: number | null; project_name?: string | null; action: string; entity: string; entity_id: number | null; detail: string; created_at: string }
export interface Paged<T> { data: T[]; page: number; limit: number; total: number; pages: number }

const BASE = (import.meta.env.VITE_API_URL as string | undefined) || '';
export const getToken = () => localStorage.getItem('planforge_token');
export const setToken = (t: string | null) => (t ? localStorage.setItem('planforge_token', t) : localStorage.removeItem('planforge_token'));

export class ApiError extends Error { status: number; constructor(msg: string, status: number) { super(msg); this.status = status; } }

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(options.headers || {}) },
    });
  } catch {
    throw new ApiError('Cannot reach the server. Is the API running on port 8787?', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((data as any).error || `Request failed (${res.status})`, res.status);
  return data as T;
}

export const qs = (params: Record<string, string | number | undefined>) => {
  const p = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== '') p.set(k, String(v)); });
  const s = p.toString();
  return s ? `?${s}` : '';
};

export const titleCase = (s: string) => s.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
export const fmtDate = (d?: string | null) => {
  if (!d) return '—';
  const date = new Date(d.length <= 10 ? `${d}T00:00:00` : d.replace(' ', 'T') + (d.includes('Z') ? '' : 'Z'));
  return Number.isNaN(date.getTime()) ? d : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};
export const isOverdue = (t: Task) => t.status !== 'done' && !!t.due_date && t.due_date < new Date().toISOString().slice(0, 10);
export const initials = (name?: string | null) => (name || '?').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
export const PROJECT_COLORS: Record<string, string> = {
  indigo: 'from-indigo-500 to-violet-500', violet: 'from-violet-500 to-purple-500',
  fuchsia: 'from-fuchsia-500 to-pink-500', sky: 'from-sky-500 to-cyan-400',
  emerald: 'from-emerald-500 to-teal-400', amber: 'from-amber-500 to-orange-400', rose: 'from-rose-500 to-red-400',
};
export const TASK_COLUMNS = [
  { key: 'todo', label: 'To Do', dot: 'bg-slate-400' },
  { key: 'in_progress', label: 'In Progress', dot: 'bg-indigo-500' },
  { key: 'review', label: 'Review', dot: 'bg-amber-500' },
  { key: 'done', label: 'Done', dot: 'bg-emerald-500' },
];
