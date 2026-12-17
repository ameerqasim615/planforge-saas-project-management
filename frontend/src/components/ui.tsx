import { AlertTriangle, CalendarDays, ChevronLeft, ChevronRight, MessageSquare } from 'lucide-react';
import { fmtDate, initials, isOverdue, titleCase, type Project, type Task, PROJECT_COLORS } from '../lib/api';
import { Link } from 'react-router-dom';

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className="grad flex h-9 w-9 items-end justify-center gap-[3px] rounded-[10px] p-[7px] shadow-lg shadow-indigo-500/30" aria-hidden>
        <span className="w-[5px] rounded-sm bg-white" style={{ height: '100%' }} />
        <span className="w-[5px] rounded-sm bg-white/75" style={{ height: '68%' }} />
        <span className="w-[5px] rounded-sm bg-white/50" style={{ height: '42%' }} />
      </span>
      <span className={`font-display text-xl font-bold tracking-tight ${light ? 'text-white' : 'text-ink'}`}>Plan<span className="grad-text">Forge</span></span>
    </span>
  );
}

export function Avatar({ name, size = 'h-8 w-8 text-[11px]' }: { name?: string | null; size?: string }) {
  return <span title={name || 'Unassigned'} className={`grad inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white ${size}`}>{initials(name)}</span>;
}

export function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    planning: 'bg-sky-100 text-sky-800', active: 'bg-indigo-100 text-indigo-800',
    on_hold: 'bg-amber-100 text-amber-800', completed: 'bg-emerald-100 text-emerald-800', archived: 'bg-slate-200 text-slate-600',
    todo: 'bg-slate-200 text-slate-700', in_progress: 'bg-indigo-100 text-indigo-800', review: 'bg-amber-100 text-amber-800', done: 'bg-emerald-100 text-emerald-800',
  };
  return <span className={`badge ${styles[status] || 'bg-slate-200 text-slate-700'}`}>{titleCase(status)}</span>;
}

export function PriorityBadge({ priority }: { priority: string }) {
  const styles: Record<string, string> = {
    low: 'bg-slate-100 text-slate-600', medium: 'bg-sky-100 text-sky-800',
    high: 'bg-orange-100 text-orange-800', urgent: 'bg-red-100 text-red-800',
  };
  return <span className={`badge ${styles[priority] || styles.medium}`}>{priority}</span>;
}

export function ProgressBar({ value, className = '' }: { value: number; className?: string }) {
  return (
    <div className={`h-2 overflow-hidden rounded-full bg-slate-200 ${className}`} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className="grad h-full rounded-full transition-all duration-500" style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}

export function ProjectCard({ p }: { p: Project }) {
  return (
    <Link to={`/projects/${p.id}`} className="card group block overflow-hidden transition duration-300 hover:-translate-y-1 hover:shadow-[0_24px_50px_-20px_rgba(79,70,229,0.45)]">
      <div className={`h-2 bg-gradient-to-r ${PROJECT_COLORS[p.color] || PROJECT_COLORS.indigo}`} />
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-display text-lg font-bold leading-snug group-hover:text-branddark">{p.name}</h3>
          <StatusBadge status={p.status} />
        </div>
        <p className="mt-1.5 line-clamp-2 min-h-10 text-sm text-slate-600">{p.description || 'No description yet.'}</p>
        <div className="mt-4 flex items-center justify-between text-xs font-semibold text-slate-500">
          <span>{p.task_done} of {p.task_total} tasks done</span>
          <span className="text-branddark">{p.progress}%</span>
        </div>
        <ProgressBar value={p.progress} className="mt-1.5" />
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 pt-3.5 text-xs font-medium text-slate-500">
          <span>{p.member_count} member{p.member_count === 1 ? '' : 's'}</span>
          {p.task_overdue > 0 && <span className="font-bold text-red-600">{p.task_overdue} overdue</span>}
          <span className="ml-auto inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" /> {fmtDate(p.due_date)}</span>
        </div>
      </div>
    </Link>
  );
}

export function TaskMeta({ t }: { t: Task }) {
  const overdue = isOverdue(t);
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
      <PriorityBadge priority={t.priority} />
      {t.due_date && <span className={`inline-flex items-center gap-1 font-semibold ${overdue ? 'text-red-600' : ''}`}><CalendarDays className="h-3.5 w-3.5" />{fmtDate(t.due_date)}{overdue ? ' · overdue' : ''}</span>}
      {(t.comment_count ?? 0) > 0 && <span className="inline-flex items-center gap-1"><MessageSquare className="h-3.5 w-3.5" />{t.comment_count}</span>}
      <span className="ml-auto"><Avatar name={t.assignee_name} size="h-6 w-6 text-[9px]" /></span>
    </div>
  );
}

export function ErrorBox({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="card flex flex-col items-center gap-3 p-10 text-center" role="alert">
      <AlertTriangle className="h-10 w-10 text-amber-500" />
      <p className="max-w-md text-slate-600">{message}</p>
      {retry && <button className="btn-primary" onClick={retry}>Try again</button>}
    </div>
  );
}

export function EmptyState({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-2 p-12 text-center">
      <p className="font-display text-2xl font-bold">{title}</p>
      <p className="max-w-md text-slate-500">{text}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function Pagination({ page, pages, onChange }: { page: number; pages: number; onChange: (p: number) => void }) {
  if (pages <= 1) return null;
  return (
    <nav className="mt-8 flex items-center justify-center gap-2" aria-label="Pagination">
      <button className="icon-btn" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></button>
      {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
        <button key={n} onClick={() => onChange(n)} aria-current={n === page ? 'page' : undefined}
          className={`h-9 w-9 rounded-lg text-sm font-bold transition ${n === page ? 'grad text-white' : 'bg-white text-ink hover:bg-indigo-50'}`}>{n}</button>
      ))}
      <button className="icon-btn" disabled={page >= pages} onClick={() => onChange(page + 1)} aria-label="Next page"><ChevronRight className="h-4 w-4" /></button>
    </nav>
  );
}

export function Modal({ open, title, onClose, children, wide = false }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-ink/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className={`card rise my-8 w-full p-6 ${wide ? 'max-w-2xl' : 'max-w-lg'}`} onClick={(e) => e.stopPropagation()}>
        <div className="mb-5 flex items-center justify-between gap-4">
          <h3 className="font-display text-xl font-bold">{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, title, text, confirmLabel = 'Delete', busy, onConfirm, onCancel }: {
  open: boolean; title: string; text: string; confirmLabel?: string; busy?: boolean;
  onConfirm: () => void; onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-ink/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={title}>
      <div className="card rise w-full max-w-md p-7">
        <h3 className="font-display text-xl font-bold">{title}</h3>
        <p className="mt-2 text-sm text-slate-600">{text}</p>
        <div className="mt-6 flex justify-end gap-3">
          <button className="btn-ghost" onClick={onCancel} disabled={busy}>Cancel</button>
          <button className="btn-danger" onClick={onConfirm} disabled={busy}>{busy ? 'Working…' : confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return <div className="flex items-center justify-center gap-3 py-16 text-slate-500"><span className="h-6 w-6 animate-spin rounded-full border-[3px] border-indigo-200 border-t-brand" /> {label}</div>;
}

export function CardSkeleton() {
  return <div className="card space-y-3 p-5"><div className="skeleton h-5 w-2/3 rounded" /><div className="skeleton h-4 w-full rounded" /><div className="skeleton h-4 w-1/2 rounded" /><div className="skeleton h-2 w-full rounded-full" /></div>;
}
