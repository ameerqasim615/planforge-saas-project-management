// PlanForge API tests — run against a local (or deployed) Worker.
// Usage: node tests/api.test.mjs [baseUrl]   (default http://127.0.0.1:8787)
const BASE = process.argv[2] || process.env.API_URL || 'http://127.0.0.1:8787';
let passed = 0, failed = 0;
const failures = [];
function check(name, cond, extra = '') {
  if (cond) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; failures.push(name); console.log(`  ✗ ${name} ${extra}`); }
}
async function req(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

const stamp = Date.now();
const email = `tester-${stamp}@planforge.demo`;

console.log(`Testing ${BASE}`);

// health + meta
let r = await req('/api/health');
check('health ok', r.status === 200 && r.data.ok === true);
r = await req('/api/meta');
check('meta stats from DB', r.status === 200 && r.data.stats.projects >= 5 && r.data.stats.tasks >= 20);

// protected route without token -> 401
r = await req('/api/projects');
check('protected projects 401 without token', r.status === 401);
r = await req('/api/dashboard');
check('protected dashboard 401 without token', r.status === 401);
r = await req('/api/admin/stats');
check('admin stats 401 without token', r.status === 401);

// validation
r = await req('/api/auth/register', { method: 'POST', body: { name: 'X', email: 'bad', password: 'short' } });
check('register validation 400', r.status === 400);
r = await req('/api/auth/login', { method: 'POST', body: { email: 'demo@planforge.demo', password: 'wrong-password' } });
check('login wrong password 401', r.status === 401);

// register + duplicate
r = await req('/api/auth/register', { method: 'POST', body: { name: 'Test User', email, password: 'Test@1234', job_title: 'QA' } });
check('register creates user 201 + token', r.status === 201 && !!r.data.token && r.data.user.role === 'user');
const userToken = r.data.token;
r = await req('/api/auth/register', { method: 'POST', body: { name: 'Test User', email, password: 'Test@1234' } });
check('duplicate email 409', r.status === 409);

// login demo + admin
r = await req('/api/auth/login', { method: 'POST', body: { email: 'demo@planforge.demo', password: 'Demo@123' } });
check('demo login', r.status === 200 && r.data.user.email === 'demo@planforge.demo');
const demoToken = r.data.token;
r = await req('/api/auth/login', { method: 'POST', body: { email: 'admin@planforge.demo', password: 'Admin@123' } });
check('admin login', r.status === 200 && r.data.user.role === 'admin');
const adminToken = r.data.token;

r = await req('/api/auth/me', { token: demoToken });
check('auth/me returns user + unread count', r.status === 200 && r.data.user.email === 'demo@planforge.demo' && typeof r.data.unread_notifications === 'number');

// non-admin 403
r = await req('/api/admin/stats', { token: demoToken });
check('non-admin admin stats 403', r.status === 403);
r = await req('/api/admin/users', { token: userToken });
check('non-admin admin users 403', r.status === 403);

// dashboard + seeded projects
r = await req('/api/dashboard', { token: demoToken });
check('dashboard stats + projects + my tasks', r.status === 200 && r.data.stats.projects >= 4 && Array.isArray(r.data.my_tasks) && Array.isArray(r.data.activity));
r = await req('/api/projects?limit=20', { token: demoToken });
check('projects list with progress', r.status === 200 && r.data.total >= 4 && r.data.data.every((p) => typeof p.progress === 'number'));
const seeded = r.data.data.find((p) => p.name === 'Website Relaunch');
check('seeded Website Relaunch progress = done/total', !!seeded && seeded.task_total === 8 && seeded.task_done === 2 && seeded.progress === 25, JSON.stringify(seeded));
r = await req('/api/projects?search=Mobile', { token: demoToken });
check('project search filter', r.status === 200 && r.data.data.some((p) => p.name.includes('Mobile')));
r = await req('/api/projects?status=planning', { token: demoToken });
check('project status filter', r.status === 200 && r.data.data.every((p) => p.status === 'planning'));

// project CRUD (as new user)
r = await req('/api/projects', { method: 'POST', token: userToken, body: { name: 'QA Test Project', description: 'Created by automated tests', status: 'active', color: 'violet', due_date: '2027-01-31' } });
check('project create 201', r.status === 201 && r.data.data.name === 'QA Test Project');
const pid = r.data.data.id;
r = await req(`/api/projects/${pid}`, { token: userToken });
check('project detail + owner member', r.status === 200 && r.data.data.my_role === 'owner' && r.data.members.length === 1);
r = await req(`/api/projects/${pid}`, { method: 'PUT', token: userToken, body: { name: 'QA Test Project v2', status: 'active' } });
check('project update', r.status === 200 && r.data.data.name === 'QA Test Project v2');
r = await req('/api/projects', { method: 'POST', token: userToken, body: { name: 'No', due_date: 'not-a-date' } });
check('project validation 400', r.status === 400);
// outsider cannot see it
r = await req(`/api/projects/${pid}`, { token: demoToken });
check('non-member project access 404', r.status === 404);

// team add by email (seeded user), duplicate, unknown email
r = await req(`/api/projects/${pid}/members`, { method: 'POST', token: userToken, body: { email: 'sara@planforge.demo', role: 'member' } });
check('team add member by email 201', r.status === 201 && r.data.data.length === 2);
const sara = r.data.data.find((m) => m.email === 'sara@planforge.demo');
r = await req(`/api/projects/${pid}/members`, { method: 'POST', token: userToken, body: { email: 'sara@planforge.demo', role: 'member' } });
check('team add duplicate 409', r.status === 409);
r = await req(`/api/projects/${pid}/members`, { method: 'POST', token: userToken, body: { email: 'nobody@planforge.demo', role: 'member' } });
check('team add unknown email 404', r.status === 404);
r = await req(`/api/users/search?q=sara`, { token: userToken });
check('user directory search', r.status === 200 && r.data.data.some((u) => u.email === 'sara@planforge.demo'));

// tasks: create + assign, validation, assignee must be member
r = await req(`/api/projects/${pid}/tasks`, { method: 'POST', token: userToken, body: { title: 'First QA task', priority: 'high', assignee_id: sara.user_id, due_date: '2027-01-10' } });
check('task create + assign 201', r.status === 201 && r.data.data.assignee_name === 'Sara Khan' && r.data.data.status === 'todo');
const task1 = r.data.data.id;
r = await req(`/api/projects/${pid}/tasks`, { method: 'POST', token: userToken, body: { title: 'Second QA task', priority: 'low' } });
const task2 = r.data.data.id;
check('second task create', r.status === 201);
r = await req(`/api/projects/${pid}/tasks`, { method: 'POST', token: userToken, body: { title: 'Bad assignee task', assignee_id: 99999 } });
check('task assignee must be member 400', r.status === 400);
r = await req(`/api/projects/${pid}/tasks`, { method: 'POST', token: userToken, body: { title: 'x', priority: 'mega' } });
check('task validation 400', r.status === 400);

// progress calc: 0% -> move one to done -> 50%
r = await req(`/api/projects/${pid}`, { token: userToken });
check('progress 0% before completion', r.data.data.progress === 0 && r.data.data.task_total === 2);
r = await req(`/api/tasks/${task1}/status`, { method: 'PATCH', token: userToken, body: { status: 'in_progress' } });
check('task move to in_progress persists', r.status === 200 && r.data.data.status === 'in_progress');
r = await req(`/api/tasks/${task1}/status`, { method: 'PATCH', token: userToken, body: { status: 'done' } });
check('task move to done + progress 50%', r.status === 200 && r.data.data.status === 'done' && r.data.project.progress === 50, JSON.stringify(r.data.project));
r = await req(`/api/tasks/${task1}/status`, { method: 'PATCH', token: userToken, body: { status: 'bogus' } });
check('task invalid status 400', r.status === 400);

// task update (reassign + priority + deadline)
r = await req(`/api/tasks/${task2}`, { method: 'PUT', token: userToken, body: { title: 'Second QA task (updated)', priority: 'urgent', assignee_id: sara.user_id, due_date: '2027-01-05', status: 'review' } });
check('task update assign/priority/deadline', r.status === 200 && r.data.data.priority === 'urgent' && r.data.data.assignee_id === sara.user_id);

// comments
r = await req(`/api/tasks/${task2}/comments`, { method: 'POST', token: userToken, body: { body: 'Please review this today.' } });
check('task comment create 201', r.status === 201);
r = await req(`/api/tasks/${task2}`, { token: userToken });
check('task detail includes comments', r.status === 200 && r.data.comments.length === 1);

// task list filters
r = await req(`/api/projects/${pid}/tasks?status=done`, { token: userToken });
check('project tasks status filter', r.status === 200 && r.data.total === 1 && r.data.data[0].id === task1);
r = await req('/api/tasks?assignee=me&limit=50', { token: demoToken });
check('my tasks list', r.status === 200 && r.data.data.length > 0 && r.data.data.every((t) => t.assignee_name === 'Demo Lead'));
r = await req('/api/tasks?priority=urgent&scope=all&limit=50', { token: demoToken });
check('tasks priority filter', r.status === 200 && r.data.data.every((t) => t.priority === 'urgent'));

// viewer cannot edit tasks: demote sara to viewer, login as sara
r = await req(`/api/projects/${pid}/members/${sara.user_id}`, { method: 'PATCH', token: userToken, body: { role: 'viewer' } });
check('member role change to viewer', r.status === 200);
r = await req('/api/auth/login', { method: 'POST', body: { email: 'sara@planforge.demo', password: 'Sara@123' } });
const saraToken = r.data.token;
r = await req(`/api/tasks/${task2}/status`, { method: 'PATCH', token: saraToken, body: { status: 'done' } });
check('viewer cannot move task 403', r.status === 403);
r = await req(`/api/projects/${pid}/tasks`, { method: 'POST', token: saraToken, body: { title: 'Viewer task attempt' } });
check('viewer cannot create task 403', r.status === 403);
// restore member role + remove member flow on a fresh add
r = await req(`/api/projects/${pid}/members/${sara.user_id}`, { method: 'PATCH', token: userToken, body: { role: 'member' } });
check('member role restored', r.status === 200);

// notifications: sara was notified about assignment + team add
r = await req('/api/notifications?limit=50', { token: saraToken });
check('notifications list for assignee', r.status === 200 && r.data.data.length > 0 && typeof r.data.unread === 'number');
const unreadBefore = r.data.unread;
const firstUnread = r.data.data.find((n) => !n.is_read);
if (firstUnread) {
  r = await req(`/api/notifications/${firstUnread.id}/read`, { method: 'PATCH', token: saraToken });
  check('notification mark read', r.status === 200);
  r = await req('/api/notifications?limit=1', { token: saraToken });
  check('unread count decreased', r.data.unread === unreadBefore - 1, `${unreadBefore} -> ${r.data.unread}`);
} else {
  check('notification mark read', false, 'no unread notification found');
}
r = await req('/api/notifications/read-all', { method: 'POST', token: saraToken });
check('notifications read-all', r.status === 200);
r = await req('/api/notifications?unread=1', { token: saraToken });
check('no unread after read-all', r.status === 200 && r.data.unread === 0);

// activity log for project
r = await req(`/api/activity?project_id=${pid}&limit=50`, { token: userToken });
check('project activity log recorded', r.status === 200 && r.data.data.length >= 4);

// task delete + project delete (cleanup)
r = await req(`/api/tasks/${task2}`, { method: 'DELETE', token: userToken });
check('task delete', r.status === 200);
r = await req(`/api/tasks/${task2}`, { token: userToken });
check('deleted task 404', r.status === 404);

// admin stats/users/projects
r = await req('/api/admin/stats', { token: adminToken });
check('admin stats', r.status === 200 && r.data.stats.users >= 7 && r.data.stats.projects >= 5 && Array.isArray(r.data.recent));
r = await req('/api/admin/users?search=sara', { token: adminToken });
check('admin users search', r.status === 200 && r.data.data.some((u) => u.email === 'sara@planforge.demo'));
r = await req('/api/admin/users?role=admin', { token: adminToken });
check('admin users role filter', r.status === 200 && r.data.data.every((u) => u.role === 'admin'));
r = await req('/api/admin/projects?limit=20', { token: adminToken });
check('admin all projects with progress', r.status === 200 && r.data.total >= 5 && r.data.data.every((p) => typeof p.progress === 'number'));

// cleanup test project via owner delete
r = await req(`/api/projects/${pid}`, { method: 'DELETE', token: userToken });
check('project delete by owner', r.status === 200);
r = await req(`/api/projects/${pid}`, { token: userToken });
check('deleted project 404', r.status === 404);

// logout
r = await req('/api/auth/logout', { method: 'POST', token: demoToken });
check('logout ok', r.status === 200);

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) { console.log('Failures:', failures.join('; ')); process.exit(1); }
