'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Button, Card, Dialog, Field, Icon } from '@/components/ui';
import { api } from '@/lib/api';
import { formatIstDateTime } from '@/lib/format';
import { SOURCE_LABEL } from '@/lib/scouts';
import { useSession } from '@/lib/session';
import type { BrandScoutResponse, ScoutListResponse, ScoutWithCounts } from '@/lib/types';

/**
 * The brand page's Scout card: which field-team scout onboarded the brand, and
 * the history of changes. Admins can set, change or remove it, with a reason.
 */
export function BrandScoutCard({ brandId }: { brandId: string }) {
  const isAdmin = useSession()?.role === 'superadmin';
  const [data, setData] = useState<BrandScoutResponse | null>(null);
  const [error, setError] = useState('');
  const [changing, setChanging] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(() => api<BrandScoutResponse>(`/admin/brands/${brandId}/scout`).then(
    (r) => { setData(r); setError(''); }, (e: Error) => setError(e.message)), [brandId]);
  useEffect(() => { void load(); }, [load]);

  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-h4">Scout</h2>
        {isAdmin && data ? <Button variant="ghost" size="sm" onClick={() => { setNotice(''); setChanging(true); }}>{data.scout ? 'Change' : 'Set scout'}</Button> : null}
      </div>
      {error ? <p role="alert" className="mt-3 text-danger-ink">{error}</p> : null}
      {notice ? <p role="status" className="mt-3 text-small text-success-ink">{notice}</p> : null}
      {data === null ? (error ? null : <p className="mt-3 text-ink-muted">Loading…</p>) : data.scout && data.attribution ? (
        <div className="mt-3 space-y-1">
          <Link href={`/scouts/${data.scout._id}`} className="inline-flex items-center gap-2 text-body-sb text-ink hover:text-violet-pressed">
            <Icon name="compass" size={16} />{data.scout.name}
          </Link>
          <p className="text-small text-ink-muted">
            <code className="font-mono">{data.attribution.code}</code> · {SOURCE_LABEL[data.attribution.source]} · {formatIstDateTime(data.attribution.attributedAt)}
          </p>
          {data.scout.status === 'disabled' ? <p className="text-caption text-ink-muted">This scout is disabled.</p> : null}
        </div>
      ) : (
        <p className="mt-3 text-ink-muted">No scout. The brand signed up without a code.</p>
      )}

      {data?.history.length ? (
        <details className="mt-4 text-small">
          <summary className="cursor-pointer text-ink-muted hover:text-ink">Changes by Ops ({data.history.length})</summary>
          <ul className="mt-2 divide-y divide-line">
            {data.history.map((h) => (
              <li key={h._id} className="py-2">
                <p>
                  {h.fromScoutId?.name ?? 'No scout'} → <span className="font-semibold">{h.toScoutId?.name ?? 'No scout'}</span>
                </p>
                <p className="text-caption text-ink-muted">
                  {h.adminId?.name ?? 'An admin'} · {formatIstDateTime(h.createdAt)}{h.reason ? ` · “${h.reason}”` : ''}
                </p>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {/* Mounted only while open, so each opening starts from the current scout. */}
      {isAdmin && data && changing ? (
        <ChangeScoutDialog
          currentId={data.scout?._id ?? null}
          brandId={brandId}
          onClose={() => setChanging(false)}
          onChanged={async (msg) => { setChanging(false); setNotice(msg); await load(); }}
        />
      ) : null}
    </Card>
  );
}

function ChangeScoutDialog({ currentId, brandId, onClose, onChanged }: {
  currentId: string | null; brandId: string; onClose: () => void; onChanged: (msg: string) => void;
}) {
  const [typed, setTyped] = useState('');
  const [scouts, setScouts] = useState<ScoutWithCounts[] | null>(null);
  const [picked, setPicked] = useState<string | null>(currentId);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    const t = setTimeout(() => {
      const params = new URLSearchParams({ status: 'active' });
      if (typed.trim()) params.set('search', typed.trim());
      api<ScoutListResponse>(`/admin/scouts?${params}`).then((r) => { if (current) setScouts(r.scouts); }, (e: Error) => { if (current) setError(e.message); });
    }, 250);
    return () => { current = false; clearTimeout(t); };
  }, [typed]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (picked === currentId) return onClose();
    setBusy(true);
    setError('');
    try {
      const { msg } = await api<{ msg: string }>(`/admin/brands/${brandId}/scout`, { method: 'PATCH', body: { scoutId: picked, ...(reason.trim() && { reason: reason.trim() }) } });
      onChanged(msg);
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }

  const close = () => { if (!busy) onClose(); };
  return (
    <Dialog open onClose={close} title="Change scout">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Find a scout" type="search" placeholder="Name, phone or code" value={typed} onChange={(e) => setTyped(e.target.value)} />
        <fieldset className="max-h-64 space-y-1 overflow-y-auto rounded-md border border-line p-1.5">
          <legend className="sr-only">Scout</legend>
          {scouts === null ? <p className="p-2 text-small text-ink-muted">Loading…</p> : (
            <>
              {scouts.map((s) => (
                <label key={s._id} className={`flex cursor-pointer items-center gap-3 rounded-sm px-2.5 py-2 ${picked === s._id ? 'bg-violet-tint' : 'hover:bg-cloud'}`}>
                  <input type="radio" name="scout" className="accent-violet" checked={picked === s._id} onChange={() => setPicked(s._id)} />
                  <span className="min-w-0">
                    <span className="block text-body-sb">{s.name}</span>
                    <span className="block text-caption text-ink-muted">{s.code}{s.city ? ` · ${s.city}` : ''}</span>
                  </span>
                </label>
              ))}
              {scouts.length === 0 ? <p className="p-2 text-small text-ink-muted">No active scouts match.</p> : null}
              {currentId ? (
                <label className={`flex cursor-pointer items-center gap-3 rounded-sm px-2.5 py-2 ${picked === null ? 'bg-danger-tint' : 'hover:bg-cloud'}`}>
                  <input type="radio" name="scout" className="accent-violet" checked={picked === null} onChange={() => setPicked(null)} />
                  <span className="text-body-sb text-danger-ink">Remove the scout from this brand</span>
                </label>
              ) : null}
            </>
          )}
        </fieldset>
        <Field label="Reason (optional)" placeholder="e.g. Brand typed the wrong code" minLength={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        {error ? <p role="alert" className="text-danger-ink">{error}</p> : null}
        <p className="text-caption text-ink-muted">The change is recorded with your name.</p>
        <div className="flex justify-end gap-2.5 pt-2">
          <Button variant="secondary" size="sm" disabled={busy} onClick={close}>Cancel</Button>
          <Button type="submit" size="sm" loading={busy} disabled={picked === currentId}>Save</Button>
        </div>
      </form>
    </Dialog>
  );
}
