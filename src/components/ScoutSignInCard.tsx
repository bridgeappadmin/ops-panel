'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Button, Card, Dialog, Field, Icon, Pill } from '@/components/ui';
import { api } from '@/lib/api';
import { formatIstDateTime } from '@/lib/format';
import { copyText } from '@/lib/scouts';
import type { ScoutAccount, ScoutAccountResponse } from '@/lib/types';

/**
 * Admin only: the scout's own sign-in to the field view (Start day / End day). Create it with the scout's email (asked
 * for only when their details have none) and a first password to pass on, reset the password, or turn
 * it off. Disabling the scout turns it off too.
 */
export function ScoutSignInCard({ scoutId, scoutEmail, scoutActive }: { scoutId: string; scoutEmail: string | null; scoutActive: boolean }) {
  const [account, setAccount] = useState<ScoutAccount | null | undefined>(undefined);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState<'create' | 'reset' | 'toggle' | null>(null);
  const [busy, setBusy] = useState(false);
  // The password just set, kept only to copy and pass on: the server stores a hash, so it can't be shown again.
  const [newPassword, setNewPassword] = useState('');

  const load = useCallback(() => api<ScoutAccountResponse>(`/admin/scouts/${scoutId}/account`).then((r) => setAccount(r.account)), [scoutId]);
  useEffect(() => {
    let current = true;
    api<ScoutAccountResponse>(`/admin/scouts/${scoutId}/account`).then((r) => { if (current) setAccount(r.account); }, (e: Error) => { if (current) setError(e.message); });
    return () => { current = false; };
  }, [scoutId, scoutActive]);

  async function run(call: () => Promise<unknown>, done: string) {
    setBusy(true);
    setError('');
    try {
      await call();
      await load();
      setNotice(done);
      setDialog(null);
      return true;
    } catch (e) { setError((e as Error).message); return false; } finally { setBusy(false); }
  }

  const open = (d: typeof dialog) => { setNotice(''); setNewPassword(''); setError(''); setDialog(d); };

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-h4">Sign-in</h2>
        {account ? (
          <div className="flex flex-wrap gap-2.5">
            <Button variant="secondary" size="sm" onClick={() => open('reset')}>Reset password</Button>
            <Button variant={account.disabled ? 'tint' : 'danger'} size="sm" disabled={account.disabled && !scoutActive} onClick={() => open('toggle')}>
              {account.disabled ? 'Turn on' : 'Turn off'}
            </Button>
          </div>
        ) : account === null && scoutActive ? <Button size="sm" onClick={() => open('create')}>Create sign-in</Button> : null}
      </div>
      {error && !dialog ? <p role="alert" className="mt-3 text-danger-ink">{error}</p> : null}
      {notice ? <p role="status" className="mt-3 text-small text-success-ink">{notice}</p> : null}
      {account === undefined ? (error ? null : <p className="mt-3 text-ink-muted">Loading…</p>) : account ? (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-body-md">
          <span className="font-semibold">{account.email}</span>
          <Pill label={account.disabled ? 'Off' : 'Can sign in'} tone={account.disabled ? 'neutral' : 'success'} />
          <span className="text-small text-ink-muted">Created {formatIstDateTime(account.createdAt)}</span>
        </div>
      ) : (
        <p className="mt-3 text-ink-muted">
          {scoutActive ? 'No sign-in yet. Create one so the scout can start and end their day from their phone.' : 'Enable the scout to give them a sign-in.'}
        </p>
      )}

      {account && newPassword ? <ShareSignIn email={account.email} password={newPassword} onDone={() => { setNewPassword(''); setNotice(''); }} /> : null}

      {dialog === 'create' || dialog === 'reset' ? (
        <PasswordDialog
          mode={dialog}
          scoutEmail={scoutEmail}
          busy={busy}
          error={error}
          onClose={() => { if (!busy) setDialog(null); }}
          onSubmit={async (email, password) => {
            const saved = await run(
              () => api(`/admin/scouts/${scoutId}/account${dialog === 'reset' ? '/reset-password' : ''}`, { method: 'POST', body: dialog === 'reset' ? { password } : { email, password } }),
              dialog === 'reset' ? 'Password reset. The scout is signed out; pass on the new password.' : 'Sign-in created. Pass the email and password on to the scout.',
            );
            if (saved) setNewPassword(password);
            return saved;
          }}
        />
      ) : null}
      {account ? (
        <ConfirmDialog
          open={dialog === 'toggle'}
          title={account.disabled ? 'Turn the sign-in on?' : 'Turn the sign-in off?'}
          confirmLabel={account.disabled ? 'Turn on' : 'Turn off'}
          danger={!account.disabled}
          loading={busy}
          onClose={() => setDialog(null)}
          onConfirm={() => run(() => api(`/admin/scouts/${scoutId}/account`, { method: 'PATCH', body: { disabled: !account.disabled } }),
            account.disabled ? 'Sign-in turned on' : 'Sign-in turned off')}
        >
          <p className="text-ink-muted">{account.disabled ? 'The scout can sign in again.' : 'The scout is signed out now and can\'t sign in. Their code keeps working.'}</p>
          {error ? <p role="alert" className="mt-3 text-danger-ink">{error}</p> : null}
        </ConfirmDialog>
      ) : null}
    </Card>
  );
}

/** The email and new password, with one button that copies both as text to paste into a message. */
function ShareSignIn({ email, password, onDone }: { email: string; password: string; onDone: () => void }) {
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null);
  async function copy() {
    setCopied((await copyText(`Email: ${email}\nPassword: ${password}`)) ? 'yes' : 'failed');
    setTimeout(() => setCopied(null), 1600);
  }
  return (
    <div role="group" aria-label="Sign-in details to share" className="mt-4 space-y-3 rounded-md bg-violet-tint px-4 py-3">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-body-md">
        <dt className="text-ink-muted">Email</dt><dd className="break-all font-semibold">{email}</dd>
        <dt className="text-ink-muted">Password</dt><dd className="break-all font-mono">{password}</dd>
      </dl>
      <p className="text-small text-ink-muted">Copy it now: the password can&apos;t be shown again after you leave this page.</p>
      <div className="flex flex-wrap items-center gap-2.5">
        <Button size="sm" onClick={copy}><Icon name="copy" size={14} />{copied === 'yes' ? 'Copied' : 'Copy email and password'}</Button>
        <Button variant="secondary" size="sm" onClick={onDone}>Done</Button>
        {copied === 'failed' ? <span role="alert" className="text-small text-danger-ink">Copy blocked by the browser. Select the text instead.</span> : null}
      </div>
    </div>
  );
}

function PasswordDialog({ mode, scoutEmail, busy, error, onClose, onSubmit }: {
  mode: 'create' | 'reset'; scoutEmail: string | null; busy: boolean; error: string; onClose: () => void; onSubmit: (email: string, password: string) => Promise<boolean>;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  function submit(e: FormEvent) {
    e.preventDefault();
    void onSubmit(scoutEmail || email.trim(), password);
  }
  return (
    <Dialog open onClose={onClose} title={mode === 'create' ? 'Create sign-in' : 'Reset password'}>
      <form onSubmit={submit} className="space-y-4">
        {mode !== 'create' ? null : scoutEmail ? (
          <p className="text-body-md text-ink-muted">The scout signs in with <span className="font-semibold text-ink">{scoutEmail}</span>, the email in their details.</p>
        ) : <Field label="Email" type="email" required autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />}
        <Field label={mode === 'create' ? 'Password' : 'New password'} type="text" required minLength={12} maxLength={200} autoComplete="off"
          hint="At least 12 characters. Shown here so you can pass it on; the scout can change it in their Profile."
          value={password} onChange={(e) => setPassword(e.target.value)} />
        {error ? <p role="alert" className="text-danger-ink">{error}</p> : null}
        <div className="flex justify-end gap-2.5 pt-2">
          <Button variant="secondary" size="sm" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" loading={busy}>{mode === 'create' ? 'Create sign-in' : 'Reset password'}</Button>
        </div>
      </form>
    </Dialog>
  );
}
