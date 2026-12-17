import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, BellRing, CheckCheck, Search, Trash2 } from 'lucide-react';
import { api, fmtDate, qs, type Notification, type Paged } from '../lib/api';
import { PageHead } from '../components/layout';
import { EmptyState, ErrorBox, Pagination, Spinner } from '../components/ui';
import { useApp } from '../context/AppContext';

export default function Notifications() {
  const { toast, refreshUnread } = useApp();
  const [data, setData] = useState<(Paged<Notification> & { unread: number }) | null>(null);
  const [error, setError] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const load = useCallback(() => {
    setError('');
    api<Paged<Notification> & { unread: number }>(`/api/notifications${qs({ unread: unreadOnly ? 1 : undefined, search, page, limit: 15 })}`)
      .then(setData).catch((e) => setError(e.message));
  }, [unreadOnly, search, page]);
  useEffect(load, [load]);

  const markRead = async (n: Notification) => {
    if (n.is_read) return;
    try {
      await api(`/api/notifications/${n.id}/read`, { method: 'PATCH' });
      setData((d) => d ? { ...d, unread: Math.max(0, d.unread - 1), data: d.data.map((x) => x.id === n.id ? { ...x, is_read: 1 } : x) } : d);
      refreshUnread();
    } catch (e: any) { toast(e.message, 'error'); }
  };
  const readAll = async () => {
    try {
      const r = await api<{ message: string }>('/api/notifications/read-all', { method: 'POST' });
      toast(r.message); refreshUnread(); load();
    } catch (e: any) { toast(e.message, 'error'); }
  };
  const remove = async (n: Notification) => {
    try {
      await api(`/api/notifications/${n.id}`, { method: 'DELETE' });
      toast('Notification deleted.'); refreshUnread(); load();
    } catch (e: any) { toast(e.message, 'error'); }
  };

  return (
    <div>
      <PageHead title="Notifications" sub="Assignments, status changes, comments and team updates — stored in the database, not your browser."
        action={data && data.unread > 0 ? <button className="btn-primary" onClick={readAll}><CheckCheck className="h-4 w-4" /> Mark all read ({data.unread})</button> : undefined} />

      <div className="card mb-6 flex flex-col gap-3 p-4 md:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input className="input !pl-10" placeholder="Search notifications…" value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }} aria-label="Search notifications" />
        </div>
        <label className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold">
          <input type="checkbox" className="h-4 w-4 accent-indigo-600" checked={unreadOnly}
            onChange={(e) => { setUnreadOnly(e.target.checked); setPage(1); }} /> Unread only
        </label>
      </div>

      {error && <ErrorBox message={error} retry={load} />}
      {!data && !error && <Spinner label="Loading notifications…" />}
      {data && data.data.length === 0 && (
        <EmptyState title="All caught up" text={unreadOnly || search ? 'No notifications match your filters.' : 'New assignments and updates will appear here.'} />
      )}
      {data && data.data.length > 0 && (
        <>
          <ul className="space-y-3">
            {data.data.map((n) => (
              <li key={n.id} className={`card flex gap-4 p-5 ${n.is_read ? 'opacity-75' : 'border-indigo-200 bg-indigo-50/40'}`}>
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${n.is_read ? 'bg-slate-100 text-slate-500' : 'grad text-white shadow-lg shadow-indigo-500/25'}`}>
                  {n.is_read ? <Bell className="h-5 w-5" /> : <BellRing className="h-5 w-5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{n.title}{!n.is_read && <span className="badge ml-2 bg-indigo-600 text-white">New</span>}</p>
                  {n.body && <p className="mt-0.5 text-sm text-slate-600">{n.body}</p>}
                  <p className="mt-1.5 text-xs text-slate-400">{fmtDate(n.created_at)}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {n.link && <Link to={n.link} onClick={() => markRead(n)} className="btn-ghost !px-3.5 !py-1.5">Open</Link>}
                    {!n.is_read && <button className="btn-ghost !px-3.5 !py-1.5" onClick={() => markRead(n)}>Mark read</button>}
                    <button className="btn-ghost !px-3.5 !py-1.5 hover:!border-red-300 hover:!text-red-600" onClick={() => remove(n)}>
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <Pagination page={data.page} pages={data.pages} onChange={setPage} />
        </>
      )}
    </div>
  );
}
