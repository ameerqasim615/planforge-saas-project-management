import { Hono } from 'hono';
import { cors } from 'hono/cors';

type Env = { DB: D1Database; JWT_SECRET?: string };
type Role = 'admin' | 'user';
type AuthUser = { id: number; name: string; email: string; role: Role };
type Vars = { user?: AuthUser };

const app = new Hono<{ Bindings: Env; Variables: Vars }>();

app.use('*', cors({ origin: (o) => o ?? '*', allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'], allowHeaders: ['Content-Type', 'Authorization'] }));
app.use('*', async (c, next) => {
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
});

/* ---------- crypto helpers (WebCrypto only, no paid services) ---------- */
const enc = new TextEncoder();
const b64 = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf as ArrayBuffer)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));
const b64url = (s: string) => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = (s: string) => atob(s.replace(/-/g, '+').replace(/_/g, '/'));

async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100_000, hash: 'SHA-256' }, key, 256);
  return `pbkdf2$100000$${b64(salt)}$${b64(bits)}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = parseInt(parts[1], 10);
  const salt = unb64(parts[2]);
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, key, 256);
  const expected = unb64(parts[3]);
  const actual = new Uint8Array(bits);
  if (expected.length !== actual.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected[i] ^ actual[i];
  return diff === 0;
}

async function signToken(user: AuthUser, secret: string): Promise<string> {
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = b64url(JSON.stringify({ sub: user.id, name: user.name, email: user.email, role: user.role, exp: Math.floor(Date.now() / 1000) + 7 * 24 * 3600 }));
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(`${header}.${payload}`));
  return `${header}.${payload}.${b64(sig).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}

async function verifyToken(token: string, secret: string): Promise<AuthUser | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  let sig: Uint8Array;
  try { sig = unb64(parts[2].replace(/-/g, '+').replace(/_/g, '/')); } catch { return null; }
  const ok = await crypto.subtle.verify('HMAC', key, sig, enc.encode(`${parts[0]}.${parts[1]}`));
  if (!ok) return null;
  try {
    const payload = JSON.parse(unb64url(parts[1]));
    if (!payload.sub || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return { id: payload.sub, name: payload.name, email: payload.email, role: payload.role };
  } catch { return null; }
}

/* ---------- middleware ---------- */
const secret = (c: any): string => { if (!c.env.JWT_SECRET) throw new Error('JWT_SECRET is not configured'); return c.env.JWT_SECRET; };

async function optionalAuth(c: any, next: any) {
  const header = c.req.header('Authorization') || '';
  if (header.startsWith('Bearer ')) {
    const user = await verifyToken(header.slice(7), secret(c));
    if (user) {
      const row = await c.env.DB.prepare('SELECT id,name,email,role,is_active FROM users WHERE id=?').bind(user.id).first();
      if (row && row.is_active === 1) c.set('user', { id: row.id, name: row.name, email: row.email, role: row.role });
    }
  }
  await next();
}
app.use('/api/*', optionalAuth);

const requireAuth = async (c: any, next: any) => {
  if (!c.get('user')) return c.json({ error: 'Please log in to continue.' }, 401);
  await next();
};
const requireAdmin = async (c: any, next: any) => {
  const u = c.get('user');
  if (!u) return c.json({ error: 'Please log in to continue.' }, 401);
  if (u.role !== 'admin') return c.json({ error: 'Admin access required.' }, 403);
  await next();
};

const hits = new Map<string, number[]>();
const rateLimit = async (c: any, next: any) => {
  const ip = c.req.header('CF-Connecting-IP') || 'local';
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  if (arr.length >= 40) return c.json({ error: 'Too many attempts. Try again in a minute.' }, 429);
  arr.push(now); hits.set(ip, arr);
  await next();
};

/* ---------- helpers ---------- */
const emailOk = (e: unknown) => typeof e === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 160;
const str = (v: unknown, min: number, max: number) => typeof v === 'string' && v.trim().length >= min && v.trim().length <= max;
const dateOk = (v: unknown) => v === null || v === undefined || v === '' || (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)));
async function body(c: any) { try { return await c.req.json(); } catch { return {}; } }
const pageParams = (q: any, defLimit = 12, maxLimit = 50) => ({
  page: Math.max(1, parseInt(q.page || '1', 10) || 1),
  limit: Math.min(maxLimit, Math.max(1, parseInt(q.limit || String(defLimit), 10) || defLimit)),
});
const paged = (data: any[], page: number, limit: number, total: number) => ({ data, page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) });

async function log(db: D1Database, userId: number | null, projectId: number | null, action: string, entity = '', entityId: number | null = null, detail = '') {
  try {
    await db.prepare('INSERT INTO activity_log (user_id,project_id,action,entity,entity_id,detail) VALUES (?,?,?,?,?,?)')
      .bind(userId, projectId, action, entity, entityId, detail).run();
  } catch { /* non-fatal */ }
}
async function notify(db: D1Database, userId: number, type: string, title: string, bodyText = '', link = '') {
  try {
    await db.prepare('INSERT INTO notifications (user_id,type,title,body,link) VALUES (?,?,?,?,?)').bind(userId, type, title, bodyText, link).run();
  } catch { /* non-fatal */ }
}

const PROJECT_STATUSES = ['planning', 'active', 'on_hold', 'completed', 'archived'];
const PROJECT_COLORS = ['indigo', 'violet', 'fuchsia', 'sky', 'emerald', 'amber', 'rose'];
const TASK_STATUSES = ['todo', 'in_progress', 'review', 'done'];
const PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const MEMBER_ROLES = ['admin', 'member', 'viewer'];

function validateProject(b: any): string | null {
  if (!str(b.name, 3, 120)) return 'Project name must be 3-120 characters.';
  if (b.description && !str(b.description, 0, 3000)) return 'Description is too long.';
  if (b.status && !PROJECT_STATUSES.includes(b.status)) return 'Invalid project status.';
  if (b.color && !PROJECT_COLORS.includes(b.color)) return 'Invalid project colour.';
  if (!dateOk(b.start_date) || !dateOk(b.due_date)) return 'Dates must be valid (YYYY-MM-DD).';
  if (b.start_date && b.due_date && b.due_date < b.start_date) return 'Due date cannot be before the start date.';
  return null;
}
function validateTask(b: any): string | null {
  if (!str(b.title, 3, 160)) return 'Task title must be 3-160 characters.';
  if (b.description && !str(b.description, 0, 3000)) return 'Description is too long.';
  if (b.status && !TASK_STATUSES.includes(b.status)) return 'Invalid task status.';
  if (b.priority && !PRIORITIES.includes(b.priority)) return 'Invalid priority.';
  if (!dateOk(b.due_date)) return 'Due date must be a valid date (YYYY-MM-DD).';
  return null;
}

const PROJECT_SELECT = `SELECT p.*, o.name AS owner_name, o.email AS owner_email,
  (SELECT COUNT(*) FROM project_members pm WHERE pm.project_id=p.id) AS member_count,
  (SELECT COUNT(*) FROM tasks t WHERE t.project_id=p.id) AS task_total,
  (SELECT COUNT(*) FROM tasks t WHERE t.project_id=p.id AND t.status='done') AS task_done,
  (SELECT COUNT(*) FROM tasks t WHERE t.project_id=p.id AND t.status<>'done' AND t.due_date IS NOT NULL AND t.due_date < date('now')) AS task_overdue
  FROM projects p JOIN users o ON o.id=p.owner_id`;
const withProgress = (rows: any[]) => rows.map((r) => ({ ...r, progress: r.task_total ? Math.round((r.task_done / r.task_total) * 100) : 0 }));

const TASK_SELECT = `SELECT t.*, p.name AS project_name, p.color AS project_color,
  a.name AS assignee_name, a.email AS assignee_email, cb.name AS creator_name,
  (SELECT COUNT(*) FROM task_comments tc WHERE tc.task_id=t.id) AS comment_count
  FROM tasks t JOIN projects p ON p.id=t.project_id
  LEFT JOIN users a ON a.id=t.assignee_id JOIN users cb ON cb.id=t.created_by`;

/** Returns { project, memberRole } if the user may see the project, else null. */
async function projectAccess(db: D1Database, projectId: number, user: AuthUser) {
  const project: any = await db.prepare(`${PROJECT_SELECT} WHERE p.id=?`).bind(projectId).first();
  if (!project) return null;
  const member: any = await db.prepare('SELECT role FROM project_members WHERE project_id=? AND user_id=?').bind(projectId, user.id).first();
  if (!member && user.role !== 'admin') return null;
  return { project: withProgress([project])[0], memberRole: (member?.role as string) || 'admin' };
}
const canManageProject = (access: any, user: AuthUser) => user.role === 'admin' || ['owner', 'admin'].includes(access.memberRole);
const canEditTasks = (access: any, user: AuthUser) => user.role === 'admin' || access.memberRole !== 'viewer';

async function membersOf(db: D1Database, projectId: number) {
  const rows = await db.prepare(`SELECT pm.project_id, pm.user_id, pm.role, pm.joined_at, u.name, u.email, u.job_title, u.role AS global_role,
    (SELECT COUNT(*) FROM tasks t WHERE t.project_id=pm.project_id AND t.assignee_id=pm.user_id AND t.status<>'done') AS open_tasks
    FROM project_members pm JOIN users u ON u.id=pm.user_id WHERE pm.project_id=?
    ORDER BY CASE pm.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 WHEN 'member' THEN 2 ELSE 3 END, u.name`).bind(projectId).all();
  return rows.results;
}

/* ---------- health & meta ---------- */
app.get('/api/health', (c) => c.json({ ok: true, service: 'planforge-api' }));

app.get('/api/meta', async (c) => {
  const stats: any = await c.env.DB.prepare(`SELECT
    (SELECT COUNT(*) FROM users WHERE is_active=1) AS users,
    (SELECT COUNT(*) FROM projects) AS projects,
    (SELECT COUNT(*) FROM tasks) AS tasks,
    (SELECT COUNT(*) FROM tasks WHERE status='done') AS tasks_done`).first();
  return c.json({ stats });
});

/* ---------- auth ---------- */
app.post('/api/auth/register', rateLimit, async (c) => {
  const b = await body(c);
  if (!str(b.name, 2, 80)) return c.json({ error: 'Name must be 2-80 characters.' }, 400);
  if (!emailOk(b.email)) return c.json({ error: 'Enter a valid email address.' }, 400);
  if (typeof b.password !== 'string' || b.password.length < 8) return c.json({ error: 'Password must be at least 8 characters.' }, 400);
  const email = b.email.trim().toLowerCase();
  const existing = await c.env.DB.prepare('SELECT id FROM users WHERE email=?').bind(email).first();
  if (existing) return c.json({ error: 'An account with this email already exists.' }, 409);
  const hash = await hashPassword(b.password);
  const res = await c.env.DB.prepare('INSERT INTO users (name,email,password_hash,role,job_title) VALUES (?,?,?,?,?)')
    .bind(b.name.trim(), email, hash, 'user', b.job_title ? String(b.job_title).slice(0, 80) : '').run();
  const user: AuthUser = { id: Number(res.meta.last_row_id), name: b.name.trim(), email, role: 'user' };
  await notify(c.env.DB, user.id, 'welcome', 'Welcome to PlanForge', 'Create your first project or ask a teammate to add you to theirs.', '/projects');
  await log(c.env.DB, user.id, null, 'auth.register', 'user', user.id, `${user.name} created an account`);
  return c.json({ token: await signToken(user, secret(c)), user }, 201);
});

app.post('/api/auth/login', rateLimit, async (c) => {
  const b = await body(c);
  if (!emailOk(b.email) || typeof b.password !== 'string') return c.json({ error: 'Enter your email and password.' }, 400);
  const row: any = await c.env.DB.prepare('SELECT * FROM users WHERE email=?').bind(b.email.trim().toLowerCase()).first();
  if (!row || !(await verifyPassword(b.password, row.password_hash))) return c.json({ error: 'Invalid email or password.' }, 401);
  if (row.is_active !== 1) return c.json({ error: 'This account has been deactivated. Contact the administrator.' }, 403);
  const user: AuthUser = { id: row.id, name: row.name, email: row.email, role: row.role };
  await log(c.env.DB, user.id, null, 'auth.login', 'user', user.id, `${user.name} signed in`);
  return c.json({ token: await signToken(user, secret(c)), user });
});

app.post('/api/auth/logout', requireAuth, async (c) => c.json({ ok: true }));
app.get('/api/auth/me', requireAuth, async (c) => {
  const u = c.get('user') as AuthUser;
  const row: any = await c.env.DB.prepare('SELECT id,name,email,role,job_title,is_active,created_at FROM users WHERE id=?').bind(u.id).first();
  const unread: any = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM notifications WHERE user_id=? AND is_read=0').bind(u.id).first();
  return c.json({ user: row, unread_notifications: unread.n });
});
app.patch('/api/auth/me', requireAuth, async (c) => {
  const u = c.get('user') as AuthUser;
  const b = await body(c);
  if (!str(b.name, 2, 80)) return c.json({ error: 'Name must be 2-80 characters.' }, 400);
  await c.env.DB.prepare("UPDATE users SET name=?,job_title=?,updated_at=datetime('now') WHERE id=?")
    .bind(b.name.trim(), b.job_title ? String(b.job_title).slice(0, 80) : '', u.id).run();
  const row: any = await c.env.DB.prepare('SELECT id,name,email,role,job_title,is_active,created_at FROM users WHERE id=?').bind(u.id).first();
  return c.json({ user: row, message: 'Profile updated.' });
});
app.post('/api/auth/change-password', requireAuth, async (c) => {
  const u = c.get('user') as AuthUser;
  const b = await body(c);
  if (typeof b.new_password !== 'string' || b.new_password.length < 8) return c.json({ error: 'New password must be at least 8 characters.' }, 400);
  const row: any = await c.env.DB.prepare('SELECT password_hash FROM users WHERE id=?').bind(u.id).first();
  if (!row || !(await verifyPassword(String(b.current_password || ''), row.password_hash))) return c.json({ error: 'Current password is incorrect.' }, 401);
  await c.env.DB.prepare("UPDATE users SET password_hash=?,updated_at=datetime('now') WHERE id=?").bind(await hashPassword(b.new_password), u.id).run();
  return c.json({ ok: true, message: 'Password changed.' });
});

/* ---------- dashboard ---------- */
app.get('/api/dashboard', requireAuth, async (c) => {
  const u = c.get('user') as AuthUser;
  const scope = u.role === 'admin' ? '1=1' : 'p.id IN (SELECT project_id FROM project_members WHERE user_id=?)';
  const binds = u.role === 'admin' ? [] : [u.id];
  const stats: any = await c.env.DB.prepare(`SELECT
    (SELECT COUNT(*) FROM projects p WHERE ${scope}) AS projects,
    (SELECT COUNT(*) FROM tasks t JOIN projects p ON p.id=t.project_id WHERE ${scope} AND t.status<>'done') AS open_tasks,
    (SELECT COUNT(*) FROM tasks t JOIN projects p ON p.id=t.project_id WHERE ${scope} AND t.status='done') AS done_tasks,
    (SELECT COUNT(*) FROM tasks WHERE assignee_id=? AND status<>'done') AS my_open_tasks,
    (SELECT COUNT(*) FROM tasks WHERE assignee_id=? AND status<>'done' AND due_date IS NOT NULL AND due_date < date('now')) AS my_overdue,
    (SELECT COUNT(*) FROM notifications WHERE user_id=? AND is_read=0) AS unread`).bind(...binds, ...binds, ...binds, u.id, u.id, u.id).first();
  const projects = await c.env.DB.prepare(`${PROJECT_SELECT} WHERE ${scope.replaceAll('p.id', 'p.id')} ORDER BY p.updated_at DESC LIMIT 6`).bind(...binds).all();
  const myTasks = await c.env.DB.prepare(`${TASK_SELECT} WHERE t.assignee_id=? AND t.status<>'done'
    ORDER BY CASE t.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, t.due_date IS NULL, t.due_date LIMIT 8`).bind(u.id).all();
  const activity = await c.env.DB.prepare(`SELECT a.*, u.name AS user_name, p.name AS project_name FROM activity_log a
    LEFT JOIN users u ON u.id=a.user_id LEFT JOIN projects p ON p.id=a.project_id
    WHERE ${u.role === 'admin' ? '1=1' : '(a.project_id IN (SELECT project_id FROM project_members WHERE user_id=?) OR a.user_id=?)'}
    ORDER BY a.id DESC LIMIT 10`).bind(...(u.role === 'admin' ? [] : [u.id, u.id])).all();
  const byStatus = await c.env.DB.prepare(`SELECT t.status, COUNT(*) AS n FROM tasks t JOIN projects p ON p.id=t.project_id WHERE ${scope} GROUP BY t.status`).bind(...binds).all();
  return c.json({ stats, projects: withProgress(projects.results as any[]), my_tasks: myTasks.results, activity: activity.results, by_status: byStatus.results });
});

/* ---------- user directory (for team invites) ---------- */
app.get('/api/users/search', requireAuth, async (c) => {
  const q = (c.req.query('q') || '').trim();
  if (q.length < 2) return c.json({ data: [] });
  const s = `%${q}%`;
  const rows = await c.env.DB.prepare(`SELECT id,name,email,job_title FROM users
    WHERE is_active=1 AND (name LIKE ? OR email LIKE ?) ORDER BY name LIMIT 8`).bind(s, s).all();
  return c.json({ data: rows.results });
});

/* ---------- projects ---------- */
app.get('/api/projects', requireAuth, async (c) => {
  const u = c.get('user') as AuthUser;
  const q = c.req.query();
  const { page, limit } = pageParams(q);
  const where: string[] = [u.role === 'admin' ? '1=1' : 'p.id IN (SELECT project_id FROM project_members WHERE user_id=?)'];
  const binds: any[] = u.role === 'admin' ? [] : [u.id];
  if (q.search) { where.push('(p.name LIKE ? OR p.description LIKE ?)'); binds.push(`%${q.search}%`, `%${q.search}%`); }
  if (q.status && PROJECT_STATUSES.includes(q.status)) { where.push('p.status=?'); binds.push(q.status); }
  if (q.mine === '1') { where.push('p.owner_id=?'); binds.push(u.id); }
  const sorts: Record<string, string> = {
    newest: 'p.created_at DESC', updated: 'p.updated_at DESC', name: 'p.name ASC',
    due: 'p.due_date IS NULL, p.due_date ASC',
    progress: '(CASE WHEN (SELECT COUNT(*) FROM tasks t WHERE t.project_id=p.id)=0 THEN 0 ELSE (SELECT COUNT(*) FROM tasks t WHERE t.project_id=p.id AND t.status=\'done\')*1.0/(SELECT COUNT(*) FROM tasks t WHERE t.project_id=p.id) END) DESC',
  };
  const order = sorts[q.sort || 'updated'] || sorts.updated;
  const whereSql = where.join(' AND ');
  const totalRow: any = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM projects p WHERE ${whereSql}`).bind(...binds).first();
  const rows = await c.env.DB.prepare(`${PROJECT_SELECT} WHERE ${whereSql} ORDER BY ${order} LIMIT ? OFFSET ?`)
    .bind(...binds, limit, (page - 1) * limit).all();
  const data = withProgress(rows.results as any[]);
  // attach my role per project
  const mine = await c.env.DB.prepare('SELECT project_id, role FROM project_members WHERE user_id=?').bind(u.id).all();
  const roleMap = new Map((mine.results as any[]).map((m) => [m.project_id, m.role]));
  data.forEach((d: any) => (d.my_role = roleMap.get(d.id) || (u.role === 'admin' ? 'admin' : null)));
  return c.json(paged(data, page, limit, totalRow.n));
});

app.post('/api/projects', requireAuth, async (c) => {
  const u = c.get('user') as AuthUser;
  const b = await body(c);
  const err = validateProject(b);
  if (err) return c.json({ error: err }, 400);
  const res = await c.env.DB.prepare(`INSERT INTO projects (name,description,status,color,owner_id,start_date,due_date) VALUES (?,?,?,?,?,?,?)`)
    .bind(b.name.trim(), (b.description || '').trim(), b.status || 'active', b.color || 'indigo', u.id, b.start_date || null, b.due_date || null).run();
  const id = Number(res.meta.last_row_id);
  await c.env.DB.prepare("INSERT INTO project_members (project_id,user_id,role) VALUES (?,?,'owner')").bind(id, u.id).run();
  await log(c.env.DB, u.id, id, 'project.create', 'project', id, `${u.name} created project “${b.name.trim()}”`);
  const access = await projectAccess(c.env.DB, id, u);
  return c.json({ data: access!.project, message: 'Project created.' }, 201);
});

app.get('/api/projects/:id', requireAuth, async (c) => {
  const u = c.get('user') as AuthUser;
  const access = await projectAccess(c.env.DB, +c.req.param('id'), u);
  if (!access) return c.json({ error: 'Project not found or you do not have access.' }, 404);
  const members = await membersOf(c.env.DB, access.project.id);
  return c.json({ data: { ...access.project, my_role: access.memberRole }, members });
});

app.put('/api/projects/:id', requireAuth, async (c) => {
  const u = c.get('user') as AuthUser;
  const id = +c.req.param('id');
  const access = await projectAccess(c.env.DB, id, u);
  if (!access) return c.json({ error: 'Project not found or you do not have access.' }, 404);
  if (!canManageProject(access, u)) return c.json({ error: 'Only the project owner or a project admin can edit this project.' }, 403);
  const b = await body(c);
  const merged = { ...access.project, ...b };
  const err = validateProject(merged);
  if (err) return c.json({ error: err }, 400);
  await c.env.DB.prepare(`UPDATE projects SET name=?,description=?,status=?,color=?,start_date=?,due_date=?,updated_at=datetime('now') WHERE id=?`)
    .bind(merged.name.trim(), (merged.description || '').trim(), merged.status, merged.color, merged.start_date || null, merged.due_date || null, id).run();
  await log(c.env.DB, u.id, id, 'project.update', 'project', id, `${u.name} updated project “${merged.name.trim()}”`);
  const fresh = await projectAccess(c.env.DB, id, u);
  return c.json({ data: fresh!.project, message: 'Project updated.' });
});

app.delete('/api/projects/:id', requireAuth, async (c) => {
  const u = c.get('user') as AuthUser;
  const id = +c.req.param('id');
  const access = await projectAccess(c.env.DB, id, u);
  if (!access) return c.json({ error: 'Project not found or you do not have access.' }, 404);
  if (u.role !== 'admin' && access.memberRole !== 'owner') return c.json({ error: 'Only the project owner or a platform admin can delete this project.' }, 403);
  const members = await membersOf(c.env.DB, id);
  await c.env.DB.prepare('DELETE FROM projects WHERE id=?').bind(id).run();
  for (const m of members as any[]) if (m.user_id !== u.id) await notify(c.env.DB, m.user_id, 'project', 'Project deleted', `“${access.project.name}” was deleted by ${u.name}.`, '/projects');
  return c.json({ ok: true, message: 'Project deleted.' });
});

/* ---------- team members ---------- */
app.get('/api/projects/:id/members', requireAuth, async (c) => {
  const u = c.get('user') as AuthUser;
  const access = await projectAccess(c.env.DB, +c.req.param('id'), u);
  if (!access) return c.json({ error: 'Project not found or you do not have access.' }, 404);
  return c.json({ data: await membersOf(c.env.DB, access.project.id), my_role: access.memberRole });
});

app.post('/api/projects/:id/members', requireAuth, async (c) => {
  const u = c.get('user') as AuthUser;
  const id = +c.req.param('id');
  const access = await projectAccess(c.env.DB, id, u);
  if (!access) return c.json({ error: 'Project not found or you do not have access.' }, 404);
  if (!canManageProject(access, u)) return c.json({ error: 'Only the project owner or a project admin can add members.' }, 403);
  const b = await body(c);
  if (!emailOk(b.email)) return c.json({ error: 'Enter a valid email address.' }, 400);
  const role = b.role || 'member';
  if (!MEMBER_ROLES.includes(role)) return c.json({ error: 'Role must be admin, member or viewer.' }, 400);
  const target: any = await c.env.DB.prepare('SELECT id,name,email FROM users WHERE email=? AND is_active=1').bind(b.email.trim().toLowerCase()).first();
  if (!target) return c.json({ error: 'No PlanForge account with that email yet. Ask them to register first, then add them.' }, 404);
  const existing = await c.env.DB.prepare('SELECT role FROM project_members WHERE project_id=? AND user_id=?').bind(id, target.id).first();
  if (existing) return c.json({ error: `${target.name} is already a member of this project.` }, 409);
  await c.env.DB.prepare('INSERT INTO project_members (project_id,user_id,role) VALUES (?,?,?)').bind(id, target.id, role).run();
  await notify(c.env.DB, target.id, 'team', 'You were added to a project', `${u.name} added you to “${access.project.name}” as ${role}.`, `/projects/${id}`);
  await log(c.env.DB, u.id, id, 'member.add', 'user', target.id, `${u.name} added ${target.name} to “${access.project.name}” as ${role}`);
  return c.json({ data: await membersOf(c.env.DB, id), message: `${target.name} added as ${role}.` }, 201);
});

app.patch('/api/projects/:id/members/:userId', requireAuth, async (c) => {
  const u = c.get('user') as AuthUser;
  const id = +c.req.param('id'); const userId = +c.req.param('userId');
  const access = await projectAccess(c.env.DB, id, u);
  if (!access) return c.json({ error: 'Project not found or you do not have access.' }, 404);
  if (!canManageProject(access, u)) return c.json({ error: 'Only the project owner or a project admin can change roles.' }, 403);
  const b = await body(c);
  if (!MEMBER_ROLES.includes(b.role)) return c.json({ error: 'Role must be admin, member or viewer.' }, 400);
  const member: any = await c.env.DB.prepare('SELECT role FROM project_members WHERE project_id=? AND user_id=?').bind(id, userId).first();
  if (!member) return c.json({ error: 'Member not found.' }, 404);
  if (member.role === 'owner') return c.json({ error: 'The project owner role cannot be changed.' }, 400);
  await c.env.DB.prepare('UPDATE project_members SET role=? WHERE project_id=? AND user_id=?').bind(b.role, id, userId).run();
  await notify(c.env.DB, userId, 'team', 'Your project role changed', `Your role in “${access.project.name}” is now ${b.role}.`, `/projects/${id}`);
  await log(c.env.DB, u.id, id, 'member.role', 'user', userId, `${u.name} changed a member role to ${b.role} in “${access.project.name}”`);
  return c.json({ data: await membersOf(c.env.DB, id), message: 'Member role updated.' });
});

app.delete('/api/projects/:id/members/:userId', requireAuth, async (c) => {
  const u = c.get('user') as AuthUser;
  const id = +c.req.param('id'); const userId = +c.req.param('userId');
  const access = await projectAccess(c.env.DB, id, u);
  if (!access) return c.json({ error: 'Project not found or you do not have access.' }, 404);
  if (!canManageProject(access, u) && userId !== u.id) return c.json({ error: 'Only the project owner or a project admin can remove members.' }, 403);
  const member: any = await c.env.DB.prepare('SELECT role FROM project_members WHERE project_id=? AND user_id=?').bind(id, userId).first();
  if (!member) return c.json({ error: 'Member not found.' }, 404);
  if (member.role === 'owner') return c.json({ error: 'The project owner cannot be removed.' }, 400);
  await c.env.DB.prepare('DELETE FROM project_members WHERE project_id=? AND user_id=?').bind(id, userId).run();
  await c.env.DB.prepare('UPDATE tasks SET assignee_id=NULL WHERE project_id=? AND assignee_id=?').bind(id, userId).run();
  if (userId !== u.id) await notify(c.env.DB, userId, 'team', 'Removed from a project', `${u.name} removed you from “${access.project.name}”.`, '/projects');
  await log(c.env.DB, u.id, id, 'member.remove', 'user', userId, `${u.name} removed a member from “${access.project.name}”`);
  return c.json({ data: await membersOf(c.env.DB, id), message: userId === u.id ? 'You left the project.' : 'Member removed.' });
});

/* ---------- tasks ---------- */
async function checkAssignee(db: D1Database, projectId: number, assigneeId: any): Promise<string | null> {
  if (assigneeId === null || assigneeId === undefined || assigneeId === '') return null;
  const m = await db.prepare('SELECT 1 FROM project_members WHERE project_id=? AND user_id=?').bind(projectId, +assigneeId).first();
  return m ? null : 'Assignee must be a member of this project.';
}

app.get('/api/projects/:id/tasks', requireAuth, async (c) => {
  const u = c.get('user') as AuthUser;
  const access = await projectAccess(c.env.DB, +c.req.param('id'), u);
  if (!access) return c.json({ error: 'Project not found or you do not have access.' }, 404);
  const q = c.req.query();
  const { page, limit } = pageParams(q, 100, 200);
  const where: string[] = ['t.project_id=?']; const binds: any[] = [access.project.id];
  if (q.search) { where.push('(t.title LIKE ? OR t.description LIKE ?)'); binds.push(`%${q.search}%`, `%${q.search}%`); }
  if (q.status && TASK_STATUSES.includes(q.status)) { where.push('t.status=?'); binds.push(q.status); }
  if (q.priority && PRIORITIES.includes(q.priority)) { where.push('t.priority=?'); binds.push(q.priority); }
  if (q.assignee_id) { where.push('t.assignee_id=?'); binds.push(+q.assignee_id); }
  const sorts: Record<string, string> = {
    board: 't.position ASC, t.created_at ASC', newest: 't.created_at DESC',
    due: 't.due_date IS NULL, t.due_date ASC',
    priority: "CASE t.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, t.due_date IS NULL, t.due_date",
  };
  const whereSql = where.join(' AND ');
  const totalRow: any = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM tasks t WHERE ${whereSql}`).bind(...binds).first();
  const rows = await c.env.DB.prepare(`${TASK_SELECT} WHERE ${whereSql} ORDER BY ${sorts[q.sort || 'board'] || sorts.board} LIMIT ? OFFSET ?`)
    .bind(...binds, limit, (page - 1) * limit).all();
  return c.json(paged(rows.results as any[], page, limit, totalRow.n));
});

app.post('/api/projects/:id/tasks', requireAuth, async (c) => {
  const u = c.get('user') as AuthUser;
  const id = +c.req.param('id');
  const access = await projectAccess(c.env.DB, id, u);
  if (!access) return c.json({ error: 'Project not found or you do not have access.' }, 404);
  if (!canEditTasks(access, u)) return c.json({ error: 'Viewers cannot create tasks.' }, 403);
  const b = await body(c);
  const err = validateTask(b) || (await checkAssignee(c.env.DB, id, b.assignee_id));
  if (err) return c.json({ error: err }, 400);
  const status = b.status || 'todo';
  const pos: any = await c.env.DB.prepare('SELECT COALESCE(MAX(position),0)+1 AS n FROM tasks WHERE project_id=? AND status=?').bind(id, status).first();
  const res = await c.env.DB.prepare(`INSERT INTO tasks (project_id,title,description,status,priority,assignee_id,created_by,due_date,position,completed_at)
    VALUES (?,?,?,?,?,?,?,?,?,?)`)
    .bind(id, b.title.trim(), (b.description || '').trim(), status, b.priority || 'medium',
      b.assignee_id ? +b.assignee_id : null, u.id, b.due_date || null, pos.n, status === 'done' ? new Date().toISOString() : null).run();
  const taskId = Number(res.meta.last_row_id);
  await c.env.DB.prepare("UPDATE projects SET updated_at=datetime('now') WHERE id=?").bind(id).run();
  if (b.assignee_id && +b.assignee_id !== u.id)
    await notify(c.env.DB, +b.assignee_id, 'task_assigned', 'New task assigned to you', `“${b.title.trim()}” in ${access.project.name}${b.due_date ? `, due ${b.due_date}` : ''}.`, `/projects/${id}`);
  await log(c.env.DB, u.id, id, 'task.create', 'task', taskId, `${u.name} created task “${b.title.trim()}” in “${access.project.name}”`);
  const task: any = await c.env.DB.prepare(`${TASK_SELECT} WHERE t.id=?`).bind(taskId).first();
  return c.json({ data: task, message: 'Task created.' }, 201);
});

app.get('/api/tasks', requireAuth, async (c) => {
  const u = c.get('user') as AuthUser;
  const q = c.req.query();
  const { page, limit } = pageParams(q);
  const where: string[] = [u.role === 'admin' ? '1=1' : 't.project_id IN (SELECT project_id FROM project_members WHERE user_id=?)'];
  const binds: any[] = u.role === 'admin' ? [] : [u.id];
  if (q.search) { where.push('(t.title LIKE ? OR t.description LIKE ? OR p.name LIKE ?)'); const s = `%${q.search}%`; binds.push(s, s, s); }
  if (q.status && TASK_STATUSES.includes(q.status)) { where.push('t.status=?'); binds.push(q.status); }
  if (q.priority && PRIORITIES.includes(q.priority)) { where.push('t.priority=?'); binds.push(q.priority); }
  if (q.project_id) { where.push('t.project_id=?'); binds.push(+q.project_id); }
  if (q.assignee === 'me') { where.push('t.assignee_id=?'); binds.push(u.id); }
  else if (q.assignee_id) { where.push('t.assignee_id=?'); binds.push(+q.assignee_id); }
  if (q.overdue === '1') where.push("t.status<>'done' AND t.due_date IS NOT NULL AND t.due_date < date('now')");
  const sorts: Record<string, string> = {
    due: 't.due_date IS NULL, t.due_date ASC', newest: 't.created_at DESC',
    priority: "CASE t.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, t.due_date IS NULL, t.due_date",
  };
  const whereSql = where.join(' AND ');
  const totalRow: any = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM tasks t JOIN projects p ON p.id=t.project_id WHERE ${whereSql}`).bind(...binds).first();
  const rows = await c.env.DB.prepare(`${TASK_SELECT} WHERE ${whereSql} ORDER BY ${sorts[q.sort || 'due'] || sorts.due} LIMIT ? OFFSET ?`)
    .bind(...binds, limit, (page - 1) * limit).all();
  return c.json(paged(rows.results as any[], page, limit, totalRow.n));
});

async function taskAccess(db: D1Database, taskId: number, user: AuthUser) {
  const task: any = await db.prepare(`${TASK_SELECT} WHERE t.id=?`).bind(taskId).first();
  if (!task) return null;
  const access = await projectAccess(db, task.project_id, user);
  if (!access) return null;
  return { task, access };
}

app.get('/api/tasks/:id', requireAuth, async (c) => {
  const u = c.get('user') as AuthUser;
  const found = await taskAccess(c.env.DB, +c.req.param('id'), u);
  if (!found) return c.json({ error: 'Task not found or you do not have access.' }, 404);
  const comments = await c.env.DB.prepare(`SELECT tc.*, u.name AS user_name, u.email AS user_email FROM task_comments tc
    JOIN users u ON u.id=tc.user_id WHERE tc.task_id=? ORDER BY tc.id ASC`).bind(found.task.id).all();
  return c.json({ data: found.task, comments: comments.results, my_role: found.access.memberRole });
});

app.put('/api/tasks/:id', requireAuth, async (c) => {
  const u = c.get('user') as AuthUser;
  const id = +c.req.param('id');
  const found = await taskAccess(c.env.DB, id, u);
  if (!found) return c.json({ error: 'Task not found or you do not have access.' }, 404);
  if (!canEditTasks(found.access, u)) return c.json({ error: 'Viewers cannot edit tasks.' }, 403);
  const b = await body(c);
  const merged = { ...found.task, ...b };
  const err = validateTask(merged) || (await checkAssignee(c.env.DB, found.task.project_id, merged.assignee_id));
  if (err) return c.json({ error: err }, 400);
  await c.env.DB.prepare(`UPDATE tasks SET title=?,description=?,status=?,priority=?,assignee_id=?,due_date=?,
    completed_at=CASE WHEN ?='done' AND completed_at IS NULL THEN datetime('now') WHEN ?<>'done' THEN NULL ELSE completed_at END,
    updated_at=datetime('now') WHERE id=?`)
    .bind(merged.title.trim(), (merged.description || '').trim(), merged.status, merged.priority,
      merged.assignee_id ? +merged.assignee_id : null, merged.due_date || null, merged.status, merged.status, id).run();
  if (merged.assignee_id && +merged.assignee_id !== u.id && +merged.assignee_id !== found.task.assignee_id)
    await notify(c.env.DB, +merged.assignee_id, 'task_assigned', 'Task assigned to you', `“${merged.title.trim()}” in ${found.access.project.name}.`, `/projects/${found.task.project_id}`);
  await log(c.env.DB, u.id, found.task.project_id, 'task.update', 'task', id, `${u.name} updated task “${merged.title.trim()}”`);
  const task: any = await c.env.DB.prepare(`${TASK_SELECT} WHERE t.id=?`).bind(id).first();
  return c.json({ data: task, message: 'Task updated.' });
});

app.patch('/api/tasks/:id/status', requireAuth, async (c) => {
  const u = c.get('user') as AuthUser;
  const id = +c.req.param('id');
  const found = await taskAccess(c.env.DB, id, u);
  if (!found) return c.json({ error: 'Task not found or you do not have access.' }, 404);
  if (!canEditTasks(found.access, u)) return c.json({ error: 'Viewers cannot move tasks.' }, 403);
  const b = await body(c);
  if (!TASK_STATUSES.includes(b.status)) return c.json({ error: 'Invalid task status.' }, 400);
  const pos: any = await c.env.DB.prepare('SELECT COALESCE(MAX(position),0)+1 AS n FROM tasks WHERE project_id=? AND status=?').bind(found.task.project_id, b.status).first();
  await c.env.DB.prepare(`UPDATE tasks SET status=?,position=?,
    completed_at=CASE WHEN ?='done' THEN datetime('now') ELSE NULL END, updated_at=datetime('now') WHERE id=?`)
    .bind(b.status, pos.n, b.status, id).run();
  await c.env.DB.prepare("UPDATE projects SET updated_at=datetime('now') WHERE id=?").bind(found.task.project_id).run();
  const label = b.status.replace('_', ' ');
  if (found.task.assignee_id && found.task.assignee_id !== u.id)
    await notify(c.env.DB, found.task.assignee_id, 'task_status', 'Task status changed', `“${found.task.title}” moved to ${label} by ${u.name}.`, `/projects/${found.task.project_id}`);
  await log(c.env.DB, u.id, found.task.project_id, 'task.status', 'task', id, `${u.name} moved “${found.task.title}” to ${label}`);
  const task: any = await c.env.DB.prepare(`${TASK_SELECT} WHERE t.id=?`).bind(id).first();
  const fresh = await projectAccess(c.env.DB, found.task.project_id, u);
  return c.json({ data: task, project: fresh!.project, message: `Task moved to ${label}.` });
});

app.delete('/api/tasks/:id', requireAuth, async (c) => {
  const u = c.get('user') as AuthUser;
  const id = +c.req.param('id');
  const found = await taskAccess(c.env.DB, id, u);
  if (!found) return c.json({ error: 'Task not found or you do not have access.' }, 404);
  if (!canEditTasks(found.access, u)) return c.json({ error: 'Viewers cannot delete tasks.' }, 403);
  await c.env.DB.prepare('DELETE FROM tasks WHERE id=?').bind(id).run();
  await log(c.env.DB, u.id, found.task.project_id, 'task.delete', 'task', id, `${u.name} deleted task “${found.task.title}”`);
  return c.json({ ok: true, message: 'Task deleted.' });
});

app.post('/api/tasks/:id/comments', requireAuth, async (c) => {
  const u = c.get('user') as AuthUser;
  const id = +c.req.param('id');
  const found = await taskAccess(c.env.DB, id, u);
  if (!found) return c.json({ error: 'Task not found or you do not have access.' }, 404);
  const b = await body(c);
  if (!str(b.body, 1, 2000)) return c.json({ error: 'Comment must be 1-2000 characters.' }, 400);
  const res = await c.env.DB.prepare('INSERT INTO task_comments (task_id,user_id,body) VALUES (?,?,?)').bind(id, u.id, b.body.trim()).run();
  if (found.task.assignee_id && found.task.assignee_id !== u.id)
    await notify(c.env.DB, found.task.assignee_id, 'comment', 'New comment on your task', `${u.name} commented on “${found.task.title}”.`, `/projects/${found.task.project_id}`);
  await log(c.env.DB, u.id, found.task.project_id, 'task.comment', 'task', id, `${u.name} commented on “${found.task.title}”`);
  return c.json({ id: Number(res.meta.last_row_id), message: 'Comment added.' }, 201);
});

/* ---------- activity & notifications ---------- */
app.get('/api/activity', requireAuth, async (c) => {
  const u = c.get('user') as AuthUser;
  const q = c.req.query();
  const { page, limit } = pageParams(q, 20);
  const where: string[] = []; const binds: any[] = [];
  if (q.project_id) {
    const access = await projectAccess(c.env.DB, +q.project_id, u);
    if (!access) return c.json({ error: 'Project not found or you do not have access.' }, 404);
    where.push('a.project_id=?'); binds.push(+q.project_id);
  } else if (u.role !== 'admin') {
    where.push('(a.project_id IN (SELECT project_id FROM project_members WHERE user_id=?) OR a.user_id=?)'); binds.push(u.id, u.id);
  }
  if (q.search) { where.push('(a.detail LIKE ? OR a.action LIKE ?)'); binds.push(`%${q.search}%`, `%${q.search}%`); }
  const whereSql = where.length ? where.join(' AND ') : '1=1';
  const totalRow: any = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM activity_log a WHERE ${whereSql}`).bind(...binds).first();
  const rows = await c.env.DB.prepare(`SELECT a.*, u.name AS user_name, p.name AS project_name FROM activity_log a
    LEFT JOIN users u ON u.id=a.user_id LEFT JOIN projects p ON p.id=a.project_id
    WHERE ${whereSql} ORDER BY a.id DESC LIMIT ? OFFSET ?`).bind(...binds, limit, (page - 1) * limit).all();
  return c.json(paged(rows.results as any[], page, limit, totalRow.n));
});

app.get('/api/notifications', requireAuth, async (c) => {
  const u = c.get('user') as AuthUser;
  const q = c.req.query();
  const { page, limit } = pageParams(q, 20);
  const where: string[] = ['user_id=?']; const binds: any[] = [u.id];
  if (q.unread === '1') where.push('is_read=0');
  if (q.search) { where.push('(title LIKE ? OR body LIKE ?)'); binds.push(`%${q.search}%`, `%${q.search}%`); }
  const whereSql = where.join(' AND ');
  const totalRow: any = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM notifications WHERE ${whereSql}`).bind(...binds).first();
  const rows = await c.env.DB.prepare(`SELECT * FROM notifications WHERE ${whereSql} ORDER BY is_read ASC, id DESC LIMIT ? OFFSET ?`)
    .bind(...binds, limit, (page - 1) * limit).all();
  const unread: any = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM notifications WHERE user_id=? AND is_read=0').bind(u.id).first();
  return c.json({ ...paged(rows.results as any[], page, limit, totalRow.n), unread: unread.n });
});

app.patch('/api/notifications/:id/read', requireAuth, async (c) => {
  const u = c.get('user') as AuthUser;
  const res = await c.env.DB.prepare('UPDATE notifications SET is_read=1 WHERE id=? AND user_id=?').bind(+c.req.param('id'), u.id).run();
  if (!res.meta.changes) {
    const exists = await c.env.DB.prepare('SELECT id FROM notifications WHERE id=? AND user_id=?').bind(+c.req.param('id'), u.id).first();
    if (!exists) return c.json({ error: 'Notification not found.' }, 404);
  }
  return c.json({ ok: true, message: 'Notification marked as read.' });
});

app.post('/api/notifications/read-all', requireAuth, async (c) => {
  const u = c.get('user') as AuthUser;
  await c.env.DB.prepare('UPDATE notifications SET is_read=1 WHERE user_id=? AND is_read=0').bind(u.id).run();
  return c.json({ ok: true, message: 'All notifications marked as read.' });
});

app.delete('/api/notifications/:id', requireAuth, async (c) => {
  const u = c.get('user') as AuthUser;
  const res = await c.env.DB.prepare('DELETE FROM notifications WHERE id=? AND user_id=?').bind(+c.req.param('id'), u.id).run();
  if (!res.meta.changes) return c.json({ error: 'Notification not found.' }, 404);
  return c.json({ ok: true, message: 'Notification deleted.' });
});

/* ---------- admin ---------- */
app.get('/api/admin/stats', requireAdmin, async (c) => {
  const stats: any = await c.env.DB.prepare(`SELECT
    (SELECT COUNT(*) FROM users) AS users,
    (SELECT COUNT(*) FROM users WHERE is_active=1) AS active_users,
    (SELECT COUNT(*) FROM projects) AS projects,
    (SELECT COUNT(*) FROM projects WHERE status='active') AS active_projects,
    (SELECT COUNT(*) FROM tasks) AS tasks,
    (SELECT COUNT(*) FROM tasks WHERE status='done') AS tasks_done,
    (SELECT COUNT(*) FROM tasks WHERE status<>'done' AND due_date IS NOT NULL AND due_date < date('now')) AS tasks_overdue,
    (SELECT COUNT(*) FROM notifications WHERE is_read=0) AS unread_notifications,
    (SELECT COUNT(*) FROM task_comments) AS comments`).first();
  const recent = await c.env.DB.prepare(`SELECT a.*, u.name AS user_name, p.name AS project_name FROM activity_log a
    LEFT JOIN users u ON u.id=a.user_id LEFT JOIN projects p ON p.id=a.project_id ORDER BY a.id DESC LIMIT 12`).all();
  const byStatus = await c.env.DB.prepare('SELECT status, COUNT(*) AS n FROM projects GROUP BY status ORDER BY n DESC').all();
  const taskStatus = await c.env.DB.prepare('SELECT status, COUNT(*) AS n FROM tasks GROUP BY status').all();
  return c.json({ stats, recent: recent.results, by_status: byStatus.results, task_status: taskStatus.results });
});

app.get('/api/admin/users', requireAdmin, async (c) => {
  const q = c.req.query();
  const { page, limit } = pageParams(q, 10);
  const where: string[] = ['1=1']; const binds: any[] = [];
  if (q.search) { where.push('(name LIKE ? OR email LIKE ? OR job_title LIKE ?)'); const s = `%${q.search}%`; binds.push(s, s, s); }
  if (q.role && ['admin', 'user'].includes(q.role)) { where.push('role=?'); binds.push(q.role); }
  if (q.active === '1' || q.active === '0') { where.push('is_active=?'); binds.push(+q.active); }
  const whereSql = where.join(' AND ');
  const totalRow: any = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM users WHERE ${whereSql}`).bind(...binds).first();
  const rows = await c.env.DB.prepare(`SELECT id,name,email,role,job_title,is_active,created_at,
    (SELECT COUNT(*) FROM projects WHERE owner_id=users.id) AS projects_owned,
    (SELECT COUNT(*) FROM project_members WHERE user_id=users.id) AS memberships,
    (SELECT COUNT(*) FROM tasks WHERE assignee_id=users.id AND status<>'done') AS open_tasks
    FROM users WHERE ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`).bind(...binds, limit, (page - 1) * limit).all();
  return c.json(paged(rows.results as any[], page, limit, totalRow.n));
});

app.patch('/api/admin/users/:id', requireAdmin, async (c) => {
  const me = c.get('user') as AuthUser;
  const id = +c.req.param('id');
  const b = await body(c);
  if (id === me.id && ((b.role && b.role !== 'admin') || b.is_active === 0)) return c.json({ error: 'You cannot demote or deactivate your own admin account.' }, 400);
  if (b.role && !['admin', 'user'].includes(b.role)) return c.json({ error: 'Invalid role.' }, 400);
  const row: any = await c.env.DB.prepare('SELECT * FROM users WHERE id=?').bind(id).first();
  if (!row) return c.json({ error: 'User not found.' }, 404);
  await c.env.DB.prepare("UPDATE users SET role=?,is_active=?,updated_at=datetime('now') WHERE id=?")
    .bind(b.role ?? row.role, b.is_active === undefined ? row.is_active : (b.is_active ? 1 : 0), id).run();
  await log(c.env.DB, me.id, null, 'admin.user.update', 'user', id, `${me.name} updated user ${row.email}`);
  return c.json({ ok: true, message: 'User updated.' });
});

app.delete('/api/admin/users/:id', requireAdmin, async (c) => {
  const me = c.get('user') as AuthUser;
  const id = +c.req.param('id');
  if (id === me.id) return c.json({ error: 'You cannot delete your own account.' }, 400);
  const res = await c.env.DB.prepare('DELETE FROM users WHERE id=?').bind(id).run();
  if (!res.meta.changes) return c.json({ error: 'User not found.' }, 404);
  await log(c.env.DB, me.id, null, 'admin.user.delete', 'user', id, `${me.name} deleted a user account`);
  return c.json({ ok: true, message: 'User deleted.' });
});

app.get('/api/admin/projects', requireAdmin, async (c) => {
  const q = c.req.query();
  const { page, limit } = pageParams(q, 10);
  const where: string[] = ['1=1']; const binds: any[] = [];
  if (q.search) { where.push('(p.name LIKE ? OR p.description LIKE ?)'); binds.push(`%${q.search}%`, `%${q.search}%`); }
  if (q.status && PROJECT_STATUSES.includes(q.status)) { where.push('p.status=?'); binds.push(q.status); }
  const whereSql = where.join(' AND ');
  const totalRow: any = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM projects p WHERE ${whereSql}`).bind(...binds).first();
  const rows = await c.env.DB.prepare(`${PROJECT_SELECT} WHERE ${whereSql} ORDER BY p.updated_at DESC LIMIT ? OFFSET ?`)
    .bind(...binds, limit, (page - 1) * limit).all();
  return c.json(paged(withProgress(rows.results as any[]), page, limit, totalRow.n));
});

app.delete('/api/admin/projects/:id', requireAdmin, async (c) => {
  const me = c.get('user') as AuthUser;
  const id = +c.req.param('id');
  const res = await c.env.DB.prepare('DELETE FROM projects WHERE id=?').bind(id).run();
  if (!res.meta.changes) return c.json({ error: 'Project not found.' }, 404);
  await log(c.env.DB, me.id, null, 'admin.project.delete', 'project', id, `${me.name} deleted a project`);
  return c.json({ ok: true, message: 'Project deleted.' });
});

app.notFound((c) => c.json({ error: 'Not found.' }, 404));
app.onError((err, c) => { console.error(err); return c.json({ error: 'Internal server error.' }, 500); });

export default app;
