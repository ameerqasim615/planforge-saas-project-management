import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { api, qs, type Paged, type Project } from '../lib/api';
import { PageHead } from '../components/layout';
import { CardSkeleton, EmptyState, ErrorBox, Modal, Pagination, ProjectCard } from '../components/ui';
import { ProjectForm } from '../components/forms';

export default function Projects() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState<Paged<Project> | null>(null);
  const [error, setError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const search = params.get('search') || '';
  const status = params.get('status') || '';
  const sort = params.get('sort') || 'updated';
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
    api<Paged<Project>>(`/api/projects${qs({ search, status, sort, page, limit: 9 })}`)
      .then(setData).catch((e) => setError(e.message));
  }, [search, status, sort, page]);
  useEffect(load, [load]);

  return (
    <div>
      <PageHead title="Projects" sub="Every project you own or belong to, with live progress from completed tasks."
        action={<button className="btn-primary" onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> New project</button>} />

      <div className="card mb-6 flex flex-col gap-3 p-4 md:flex-row md:items-center">
        <form className="relative flex-1" onSubmit={(e) => { e.preventDefault(); setParam('search', searchInput.trim()); }}>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input className="input !pl-10" placeholder="Search projects by name or description…" value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)} aria-label="Search projects" />
        </form>
        <select className="input md:w-48" value={status} onChange={(e) => setParam('status', e.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>
          <option value="planning">Planning</option><option value="active">Active</option>
          <option value="on_hold">On hold</option><option value="completed">Completed</option><option value="archived">Archived</option>
        </select>
        <select className="input md:w-52" value={sort} onChange={(e) => setParam('sort', e.target.value)} aria-label="Sort projects">
          <option value="updated">Recently updated</option><option value="newest">Newest first</option>
          <option value="name">Name A–Z</option><option value="due">Due date</option><option value="progress">Highest progress</option>
        </select>
      </div>

      {error && <ErrorBox message={error} retry={load} />}
      {!data && !error && <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{[1, 2, 3, 4, 5, 6].map((i) => <CardSkeleton key={i} />)}</div>}
      {data && data.data.length === 0 && (
        <EmptyState title="No projects found" text={search || status ? 'Try a different search or clear the status filter.' : 'Create your first project to start planning work with your team.'}
          action={<button className="btn-primary" onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> Create project</button>} />
      )}
      {data && data.data.length > 0 && (
        <>
          <p className="mb-4 text-sm text-slate-500">Showing {data.data.length} of {data.total} project{data.total === 1 ? '' : 's'}</p>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.data.map((p) => <ProjectCard key={p.id} p={p} />)}
          </div>
          <Pagination page={data.page} pages={data.pages} onChange={(p) => setParam('page', String(p))} />
        </>
      )}

      <Modal open={createOpen} title="Create a project" onClose={() => setCreateOpen(false)}>
        <ProjectForm onDone={(p) => { setCreateOpen(false); navigate(`/projects/${p.id}`); }} />
      </Modal>
    </div>
  );
}
