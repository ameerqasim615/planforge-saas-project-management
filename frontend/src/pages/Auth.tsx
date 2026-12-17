import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, KanbanSquare, ShieldCheck, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Logo } from '../components/ui';

function AuthShell({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-night p-12 text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute -left-32 -top-32 h-80 w-80 rounded-full bg-indigo-600/40 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-24 -right-16 h-80 w-80 rounded-full bg-fuchsia-600/30 blur-3xl" aria-hidden />
        <Link to="/" className="relative"><Logo light /></Link>
        <div className="relative my-auto">
          <h2 className="font-display text-4xl font-extrabold leading-tight">Plan the work.<br /><span className="grad-text">Forge it done.</span></h2>
          <ul className="mt-8 space-y-4 text-sm text-indigo-100/85">
            <li className="flex gap-3"><KanbanSquare className="h-5 w-5 shrink-0 text-indigo-300" /> Kanban boards with drag-and-drop that saves instantly</li>
            <li className="flex gap-3"><Users className="h-5 w-5 shrink-0 text-indigo-300" /> Team roles enforced on the server for every project</li>
            <li className="flex gap-3"><ShieldCheck className="h-5 w-5 shrink-0 text-indigo-300" /> Hashed passwords and signed sessions, production-style</li>
          </ul>
        </div>
        <p className="relative text-xs text-indigo-100/50">PlanForge demo workspace · Free Cloudflare tiers</p>
      </div>
      <div className="flex items-center justify-center bg-mist px-4 py-12">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden"><Link to="/"><Logo /></Link></div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight">{title}</h1>
          <p className="mt-2 text-sm text-slate-500">{sub}</p>
          <div className="card mt-7 p-6 sm:p-7">{children}</div>
        </div>
      </div>
    </div>
  );
}

export function Login() {
  const { login, toast } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      const user = await login(email.trim(), password);
      toast(`Welcome back, ${user.name}.`);
      const from = (location.state as any)?.from as string | undefined;
      navigate(from && from !== '/login' ? from : user.role === 'admin' ? '/admin' : '/dashboard');
    } catch (err: any) { toast(err.message, 'error'); } finally { setBusy(false); }
  };

  return (
    <AuthShell title="Welcome back" sub="Log in to your PlanForge workspace.">
      <form onSubmit={submit} className="space-y-4">
        <div><label className="label" htmlFor="email">Email</label>
          <input id="email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" required autoComplete="email" /></div>
        <div><label className="label" htmlFor="password">Password</label>
          <div className="relative">
            <input id="password" type={show ? 'text' : 'password'} className="input pr-11" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Your password" required autoComplete="current-password" />
            <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>
              {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            </button>
          </div></div>
        <button type="submit" className="btn-primary w-full !py-3" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-500">New to PlanForge? <Link to="/register" className="font-bold text-branddark hover:underline">Create a free account</Link></p>
    </AuthShell>
  );
}

export function Register() {
  const { register, toast } = useApp();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', job_title: '' });
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (form.password.length < 8) { toast('Password must be at least 8 characters.', 'error'); return; }
    setBusy(true);
    try {
      const user = await register(form.name.trim(), form.email.trim(), form.password, form.job_title.trim());
      toast(`Welcome to PlanForge, ${user.name}.`);
      navigate('/dashboard');
    } catch (err: any) { toast(err.message, 'error'); } finally { setBusy(false); }
  };

  return (
    <AuthShell title="Create your workspace" sub="Free forever for small teams. No credit card required.">
      <form onSubmit={submit} className="space-y-4">
        <div><label className="label" htmlFor="name">Full name *</label>
          <input id="name" className="input" value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Your name" required minLength={2} maxLength={80} autoComplete="name" /></div>
        <div><label className="label" htmlFor="email">Email *</label>
          <input id="email" type="email" className="input" value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="you@company.com" required autoComplete="email" /></div>
        <div><label className="label" htmlFor="job">Job title</label>
          <input id="job" className="input" value={form.job_title} onChange={(e) => set('job_title', e.target.value)} placeholder="e.g. Product Manager" maxLength={80} /></div>
        <div><label className="label" htmlFor="password">Password *</label>
          <input id="password" type="password" className="input" value={form.password} onChange={(e) => set('password', e.target.value)} placeholder="At least 8 characters" required minLength={8} autoComplete="new-password" /></div>
        <button type="submit" className="btn-primary w-full !py-3" disabled={busy}>{busy ? 'Creating account…' : 'Create free account'}</button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-500">Already have an account? <Link to="/login" className="font-bold text-branddark hover:underline">Log in</Link></p>
    </AuthShell>
  );
}
