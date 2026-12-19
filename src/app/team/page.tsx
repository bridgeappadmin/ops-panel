'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AppShell } from '@/components/AppShell';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Avatar, Button, Card, Field, Pill, Skeleton, Table, Td, Th } from '@/components/ui';
import { api } from '@/lib/api';
import { ROLE_LABEL } from '@/lib/roles';
import { formatIstDateTime } from '@/lib/format';
import type { AdminAccount, AdminListResponse, AdminResponse, AdminRole, CreateAdminInput, StaffRole, ResetPasswordInput, UpdateAdminInput } from '@/lib/types';

type Notice = { tone: 'error' | 'success'; text: string };
const PASSWORD_ERROR = 'Password must be 12-200 characters';
const LEVELS: StaffRole[] = ['superadmin', 'ops', 'intern'];
const SELECT = 'h-11 w-full rounded-md border border-line-strong bg-white px-3.5 text-body text-ink outline-none focus:border-violet';
const SELECT_SMALL = 'h-10 rounded-sm border border-line-strong bg-white px-3 text-body text-ink outline-none focus:border-violet';
const validPassword = (p: string) => p.length >= 12 && p.length <= 200;

export default function TeamPage() {
  return (
    <AppShell title="Team" description="Staff accounts for this panel. Admin sees everything, Operations runs venue offers, Intern handles people and support.">
      <Team />
    </AppShell>
  );
}

function Team() {
  const [admins, setAdmins] = useState<AdminAccount[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);
  const [resetFor, setResetFor] = useState<AdminAccount | null>(null);
  // A level change or a disable signs that admin out, so it asks first (OPS-8). Enable goes straight through.
  const [pending, setPending] = useState<{ a: AdminAccount; body: UpdateAdminInput } | null>(null);

  const load = async () => {
    try {
      setAdmins((await api<AdminListResponse>('/admin/admins')).admins);
    } catch (e) { setLoadError((e as Error).message); }
  };
  useEffect(() => {
    api<AdminListResponse>('/admin/admins').then((r) => setAdmins(r.admins), (e: Error) => setLoadError(e.message));
  }, []);

  // Runs one change, then refetches the list. Answers the server's refusal ('' when it went through), for the
  // caller to show next to its control.
  async function act(run: () => Promise<unknown>, success?: string): Promise<string> {
    setNotice(null);
    setBusy(true);
    try {
      await run();
      await load();
      if (success) setNotice({ tone: 'success', text: success });
      return '';
    } catch (e) {
      return (e as Error).message;
    } finally { setBusy(false); }
  }
  // The row buttons' refusals show above the table.
  const patch = async (a: AdminAccount, body: UpdateAdminInput) => {
    const refused = await act(() => api(`/admin/admins/${a._id}`, { method: 'PATCH', body }));
    if (refused) setNotice({ tone: 'error', text: refused });
  };

  // A level without access gets the server's 403 message and nothing else: no table, no form.
  if (loadError) return <p role="alert" className="text-danger-ink">{loadError}</p>;
  if (admins === null) return <Skeleton className="h-40 w-full" />;

  return (
    <div className="space-y-6">
      {notice ? <p role={notice.tone === 'error' ? 'alert' : 'status'} className={notice.tone === 'success' ? 'text-success-ink' : 'text-danger-ink'}>{notice.text}</p> : null}
      <Card padded={false}>
        <Table>
          <thead><tr>{['Name', 'Email', 'Level', 'Status', 'Created', 'Actions'].map((h) => <Th key={h}>{h}</Th>)}</tr></thead>
          <tbody>
              {admins.map((a) => (
                <tr key={a._id}>
                  <Td><span className="flex items-center gap-3"><Avatar name={a.name} /><span className="font-semibold">{a.name}</span></span></Td>
                  <Td className="break-all text-ink-muted">{a.email}</Td>
                  <Td>
                    <select aria-label={`Level for ${a.name}`} value={a.role} disabled={busy} onChange={(e) => setPending({ a, body: { role: e.target.value as AdminRole } })} className={SELECT_SMALL}>
                      {LEVELS.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                    </select>
                  </Td>
                  <Td><Pill label={a.disabled ? 'Disabled' : 'Active'} tone={a.disabled ? 'neutral' : 'success'} /></Td>
                  <Td className="whitespace-nowrap text-ink-muted">{formatIstDateTime(a.createdAt)}</Td>
                  <Td>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="secondary" size="sm" disabled={busy} onClick={() => (a.disabled ? patch(a, { disabled: false }) : setPending({ a, body: { disabled: true } }))}>{a.disabled ? 'Enable' : 'Disable'}</Button>
                      <Button variant="secondary" size="sm" disabled={busy} onClick={() => setResetFor(a)}>Reset password</Button>
                    </div>
                  </Td>
                </tr>
              ))}
          </tbody>
        </Table>
      </Card>
      {pending ? (
        <ConfirmDialog
          open
          title={pending.body.role ? 'Change level' : `Disable ${pending.a.name}`}
          confirmLabel={pending.body.role ? `Make ${ROLE_LABEL[pending.body.role]}` : 'Disable'}
          danger={!pending.body.role}
          onConfirm={() => { setPending(null); void patch(pending.a, pending.body); }}
          onClose={() => setPending(null)}
        >
          <p className="text-body text-ink-muted">
            {pending.body.role
              ? `${pending.a.name} becomes ${ROLE_LABEL[pending.body.role]}. They are signed out and sign in again with the new level.`
              : `${pending.a.name} is signed out now and can't sign in until someone enables them.`}
          </p>
        </ConfirmDialog>
      ) : null}
      <AddAdmin onAdd={(input) => act(() => api<AdminResponse>('/admin/admins', { method: 'POST', body: input satisfies CreateAdminInput }), 'Admin added')} />
      {resetFor ? <ResetPassword
        admin={resetFor}
        onClose={() => setResetFor(null)}
        onReset={async (a, password) => {
          // A refusal goes back to the dialog (the page notice would sit behind the modal).
          try {
            await api(`/admin/admins/${a._id}/reset-password`, { method: 'POST', body: { password } satisfies ResetPasswordInput });
          } catch (e) { return { ok: false, message: (e as Error).message }; }
          setResetFor(null);
          setNotice({ tone: 'success', text: 'Password reset' });
          return { ok: true };
        }}
      /> : null}
    </div>
  );
}

/** `onAdd` answers the server's refusal, shown above this form's button, or '' when the admin was added. */
function AddAdmin({ onAdd }: { onAdd: (input: CreateAdminInput) => Promise<string> }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<AdminRole>('ops');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const sending = useRef(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (sending.current) return;
    const n = name.trim();
    if (n.length < 2 || n.length > 80) { setError('Name must be 2-80 characters'); return; }
    if (!validPassword(password)) { setError(PASSWORD_ERROR); return; }
    setError('');
    sending.current = true;
    try {
      const refused = await onAdd({ name: n, email: email.trim(), role, password });
      if (refused) setError(refused);
      else { setName(''); setEmail(''); setRole('ops'); setPassword(''); }
    } finally { sending.current = false; }
  }

  return (
    <Card>
      <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <h2 className="font-display text-h4">Add admin</h2>
          <p className="text-small text-ink-muted">They sign in with this email and the temporary password.</p>
        </div>
        <Field label="Name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        <Field label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <div>
          <label htmlFor="admin-role" className="mb-1.5 block text-caption-sb text-ink">Level</label>
          <select id="admin-role" value={role} onChange={(e) => setRole(e.target.value as AdminRole)} className={SELECT}>
            {LEVELS.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </select>
        </div>
        <Field label="Temporary password" type="password" autoComplete="new-password" value={password} maxLength={200} hint="12-200 characters" onChange={(e) => setPassword(e.target.value)} />
        <div className="sm:col-span-2">
          {error ? <p role="alert" className="mb-3 text-danger-ink">{error}</p> : null}
          <Button type="submit">Add admin</Button>
        </div>
      </form>
    </Card>
  );
}

function ResetPassword({ admin, onClose, onReset }: { admin: AdminAccount; onClose: () => void; onReset: (a: AdminAccount, password: string) => Promise<{ ok: true } | { ok: false; message: string }> }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);

  // Mounted only while open, so every open starts with an empty field.
  async function confirm() {
    if (sending.current) return;
    if (!validPassword(password)) { setError(PASSWORD_ERROR); return; }
    sending.current = true;
    setBusy(true);
    setError('');
    try {
      const res = await onReset(admin, password);
      if (!res.ok) setError(res.message);
    } finally { sending.current = false; setBusy(false); }
  }

  return (
    <ConfirmDialog open title="Reset password" confirmLabel="Reset password" loading={busy} onConfirm={confirm} onClose={() => { if (!sending.current) onClose(); }}>
      <Field label="New password" type="password" autoComplete="new-password" value={password} maxLength={200} error={error} hint={`For ${admin.email}: 12-200 characters`} onChange={(e) => setPassword(e.target.value)} />
    </ConfirmDialog>
  );
}
