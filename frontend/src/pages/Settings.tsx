import { useState, type FormEvent } from 'react';
import { api, fmtDate, type User } from '../lib/api';
import { PageHead } from '../components/layout';
import { Avatar } from '../components/ui';
import { useApp } from '../context/AppContext';

export default function Settings() {
  const { user, setUser, toast } = useApp();
  const [profile, setProfile] = useState({ name: user?.name || '', job_title: user?.job_title || '' });
  const [pw, setPw] = useState({ current_password: '', new_password: '', confirm: '' });
  const [busy, setBusy] = useState(false);

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      const r = await api<{ user: User; message: string }>('/api/auth/me', { method: 'PATCH', body: JSON.stringify(profile) });
      setUser(r.user); toast(r.message);
    } catch (err: any) { toast(err.message, 'error'); } finally { setBusy(false); }
  };
  const changePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (pw.new_password.length < 8) { toast('New password must be at least 8 characters.', 'error'); return; }
    if (pw.new_password !== pw.confirm) { toast('New passwords do not match.', 'error'); return; }
    setBusy(true);
    try {
      const r = await api<{ message: string }>('/api/auth/change-password', {
        method: 'POST', body: JSON.stringify({ current_password: pw.current_password, new_password: pw.new_password }),
      });
      toast(r.message); setPw({ current_password: '', new_password: '', confirm: '' });
    } catch (err: any) { toast(err.message, 'error'); } finally { setBusy(false); }
  };

  return (
    <div>
      <PageHead title="Settings" sub="Your profile and account security." />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-6">
          <div className="flex items-center gap-4">
            <Avatar name={user?.name} size="h-14 w-14 text-base" />
            <div>
              <h2 className="font-display text-xl font-bold">{user?.name}</h2>
              <p className="text-sm text-slate-500">{user?.email}</p>
              <p className="mt-1 flex gap-2">
                <span className="badge bg-violet-100 text-violet-800">{user?.role === 'admin' ? 'Platform admin' : 'Team member'}</span>
                {user?.created_at && <span className="badge bg-slate-100 text-slate-600">Joined {fmtDate(user.created_at)}</span>}
              </p>
            </div>
          </div>
          <form onSubmit={saveProfile} className="mt-6 space-y-4">
            <div><label className="label" htmlFor="s-name">Full name</label>
              <input id="s-name" className="input" value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} required minLength={2} maxLength={80} /></div>
            <div><label className="label" htmlFor="s-job">Job title</label>
              <input id="s-job" className="input" value={profile.job_title} onChange={(e) => setProfile({ ...profile, job_title: e.target.value })} maxLength={80} placeholder="e.g. Product Manager" /></div>
            <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button>
          </form>
        </section>

        <section className="card h-fit p-6">
          <h2 className="font-display text-xl font-bold">Change password</h2>
          <p className="mt-1 text-sm text-slate-500">Passwords are hashed with PBKDF2-SHA256 and never stored in plain text.</p>
          <form onSubmit={changePassword} className="mt-5 space-y-4">
            <div><label className="label" htmlFor="s-current">Current password</label>
              <input id="s-current" type="password" className="input" value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} required autoComplete="current-password" /></div>
            <div><label className="label" htmlFor="s-new">New password</label>
              <input id="s-new" type="password" className="input" value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} required minLength={8} autoComplete="new-password" /></div>
            <div><label className="label" htmlFor="s-confirm">Confirm new password</label>
              <input id="s-confirm" type="password" className="input" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} required autoComplete="new-password" /></div>
            <button type="submit" className="btn-dark" disabled={busy}>{busy ? 'Updating…' : 'Update password'}</button>
          </form>
        </section>
      </div>
    </div>
  );
}
