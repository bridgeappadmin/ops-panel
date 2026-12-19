'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { FieldShell } from '@/components/FieldShell';
import { ScoutCode } from '@/components/ScoutCode';
import { Button, Card, Field, Icon, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import type { FieldMe } from '@/lib/types';

export default function FieldProfilePage() {
  return <FieldShell title="Profile"><Profile /></FieldShell>;
}

function Profile() {
  const [me, setMe] = useState<FieldMe['scout'] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    api<FieldMe>('/scout/me').then((r) => { if (current) setMe(r.scout); }, (e: Error) => { if (current) setError(e.message); });
    return () => { current = false; };
  }, []);

  if (!me) return error ? <p role="alert" className="text-danger-ink">{error}</p> : <Skeleton className="h-40 w-full" />;
  return (
    <div className="space-y-4">
      <Card>
        <h2 className="font-display text-h4">{me.name}</h2>
        <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-small text-ink-muted">
          <span className="inline-flex items-center gap-1.5"><Icon name="phone" size={14} />{me.phone}</span>
          {me.city ? <span className="inline-flex items-center gap-1.5"><Icon name="mapPin" size={14} />{me.city}</span> : null}
        </p>
        <p className="mt-4 text-small text-ink-muted">Your code. Brands enter it when they sign up, or open your link.</p>
        <div className="mt-2"><ScoutCode code={me.code} /></div>
      </Card>
      <ChangePassword />
    </div>
  );
}

function ChangePassword() {
  const [form, setForm] = useState({ currentPassword: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setDone('');
    if (form.password !== form.confirm) return setError('The new passwords don\'t match');
    setBusy(true);
    try {
      await api('/scout/password', { method: 'POST', body: { currentPassword: form.currentPassword, password: form.password } });
      setForm({ currentPassword: '', password: '', confirm: '' });
      setDone('Password changed');
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }

  return (
    <Card>
      <h2 className="font-display text-h4">Change password</h2>
      <form onSubmit={submit} className="mt-4 space-y-4">
        <Field label="Current password" type="password" required autoComplete="current-password" value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} />
        <Field label="New password" type="password" required minLength={12} maxLength={200} autoComplete="new-password" hint="At least 12 characters."
          value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        <Field label="New password again" type="password" required autoComplete="new-password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} />
        {error ? <p role="alert" className="text-danger-ink">{error}</p> : null}
        {done ? <p role="status" className="text-success-ink">{done}</p> : null}
        <Button type="submit" block loading={busy}>Change password</Button>
      </form>
    </Card>
  );
}
