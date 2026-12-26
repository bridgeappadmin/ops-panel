'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AppShell } from '@/components/AppShell';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ScoutCode } from '@/components/ScoutCode';
import { ScoutAttendanceCard } from '@/components/ScoutAttendanceCard';
import { ScoutSignInCard } from '@/components/ScoutSignInCard';
import { ScoutLeadsCard } from '@/components/ScoutLeadsCard';
import { Button, Card, Dialog, Field, Icon, Pager, Pill, Skeleton, Stats, Table, Td, Th } from '@/components/ui';
import { api } from '@/lib/api';
import { formatIstDateTime } from '@/lib/format';
import { funnel, SOURCE_LABEL } from '@/lib/scouts';
import { useSession } from '@/lib/session';
import type { ScoutBrandRow, ScoutBrandsPage, ScoutResponse, ScoutWithCounts, UpdateScoutInput } from '@/lib/types';

const PAGE_SIZE = 50;

export default function ScoutPage() {
  return <AppShell title="Scout" hideTitle><ScoutDetail /></AppShell>;
}

function ScoutDetail() {
  const { id } = useParams<{ id: string }>();
  const isAdmin = useSession()?.role === 'superadmin';
  const [month, setMonth] = useState('');
  const [page, setPage] = useState(1);
  const [scout, setScout] = useState<ScoutWithCounts | null>(null);
  const [brands, setBrands] = useState<ScoutBrandsPage | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<'toggle' | 'regenerate' | null>(null);
  const [busy, setBusy] = useState(false);

  const q = month ? `month=${month}` : '';
  const loadScout = useCallback(() => api<ScoutResponse>(`/admin/scouts/${id}?${q}`).then((r) => setScout(r.scout)), [id, q]);

  useEffect(() => {
    let current = true;
    api<ScoutResponse>(`/admin/scouts/${id}?${q}`).then(
      (r) => { if (current) { setScout(r.scout); setError(''); } },
      (e: Error) => { if (current) setError(e.message); },
    );
    return () => { current = false; };
  }, [id, q]);

  useEffect(() => {
    let current = true;
    api<ScoutBrandsPage>(`/admin/scouts/${id}/brands?page=${page}&limit=${PAGE_SIZE}${q ? `&${q}` : ''}`).then(
      (r) => { if (current) setBrands(r); },
      (e: Error) => { if (current) setError(e.message); },
    );
    return () => { current = false; };
  }, [id, page, q]);

  async function act(body: UpdateScoutInput | 'regenerate', done: string) {
    setBusy(true);
    setError('');
    try {
      if (body === 'regenerate') await api(`/admin/scouts/${id}/regenerate-code`, { method: 'POST' });
      else await api(`/admin/scouts/${id}`, { method: 'PATCH', body });
      await loadScout();
      setNotice(done);
      setConfirm(null);
      setEditing(false);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  if (error && !scout) return <p role="alert" className="text-danger-ink">{error}</p>;
  if (!scout) return <Skeleton className="h-40 w-full" />;
  const active = scout.status === 'active';

  return (
    <div className="space-y-6">
      {error && !editing ? <p role="alert" className="text-danger-ink">{error}</p> : null}
      {notice ? <p role="status" className="text-success-ink">{notice}</p> : null}

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-display text-h2">{scout.name}</h1>
              <Pill label={scout.status} tone={active ? 'success' : 'neutral'} />
            </div>
            <p className="flex flex-wrap gap-x-5 gap-y-1 text-small text-ink-muted">
              <span className="inline-flex items-center gap-1.5"><Icon name="phone" size={14} />{scout.phone}</span>
              {scout.email ? <span className="inline-flex items-center gap-1.5"><Icon name="mail" size={14} />{scout.email}</span> : null}
              {scout.city ? <span className="inline-flex items-center gap-1.5"><Icon name="mapPin" size={14} />{scout.city}</span> : null}
              <span className="inline-flex items-center gap-1.5"><Icon name="calendar" size={14} />Added {formatIstDateTime(scout.createdAt)}</span>
            </p>
            <div className="pt-1"><ScoutCode code={scout.code} /></div>
            {!active ? <p className="text-caption text-ink-muted">This code is turned off: new brands can&apos;t use it. Brands already linked stay linked.</p> : null}
          </div>
          {isAdmin ? (
            <div className="flex flex-wrap gap-2.5">
              <Button variant="secondary" size="sm" onClick={() => { setNotice(''); setEditing(true); }}>Edit</Button>
              <Button variant="secondary" size="sm" onClick={() => { setNotice(''); setConfirm('regenerate'); }}>New code</Button>
              <Button variant={active ? 'danger' : 'tint'} size="sm" onClick={() => { setNotice(''); setConfirm('toggle'); }}>{active ? 'Disable' : 'Enable'}</Button>
            </div>
          ) : null}
        </div>
      </Card>

      {isAdmin ? <ScoutSignInCard scoutId={scout._id} scoutEmail={scout.email} scoutActive={active} /> : null}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="font-display text-h4">{month ? 'Brands linked this month' : 'All brands so far'}</h2>
        <Field label="Month" type="month" value={month} className="w-full sm:w-60" onChange={(e) => { setBrands(null); setPage(1); setMonth(e.target.value); }} />
      </div>
      <Stats items={funnel(scout.counts)} />
      {scout.counts.deleted ? <p className="-mt-3 text-caption text-ink-muted">{scout.counts.deleted} linked brand{scout.counts.deleted === 1 ? ' has' : 's have'} since deleted their account (not counted above).</p> : null}

      <Card padded={false}>
        {brands === null ? <div className="space-y-3 p-5"><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-2/3" /></div> : brands.brands.length === 0 ? (
          <p className="px-5 py-14 text-center text-ink-muted">No brands {month ? 'this month' : 'yet'}.</p>
        ) : (
          <>
            <Table>
              <thead><tr><Th>Brand</Th><Th>City</Th><Th>Linked</Th><Th>How</Th><Th>Progress</Th></tr></thead>
              <tbody>{brands.brands.map((b) => <BrandRow key={b._id} b={b} />)}</tbody>
            </Table>
            <Pager page={brands.page} totalPages={Math.max(1, Math.ceil(brands.total / brands.limit))} onPage={(p) => { setBrands(null); setPage(p); }} />
          </>
        )}
      </Card>

      {isAdmin ? <ScoutLeadsCard scoutId={scout._id} /> : null}
      {isAdmin ? <ScoutAttendanceCard scoutId={scout._id} /> : null}

      {/* Mounted only while open, so each opening starts from the scout's current details. */}
      {editing ? (
        <EditScoutDialog scout={scout} busy={busy} error={error} onClose={() => { if (!busy) { setEditing(false); setError(''); } }}
          onSave={(body) => act(body, 'Scout updated')} />
      ) : null}
      <ConfirmDialog
        open={confirm === 'toggle'}
        title={active ? 'Disable this scout?' : 'Enable this scout?'}
        confirmLabel={active ? 'Disable' : 'Enable'}
        danger={active}
        loading={busy}
        onClose={() => setConfirm(null)}
        onConfirm={() => act({ status: active ? 'disabled' : 'active' }, active ? 'Scout disabled' : 'Scout enabled')}
      >
        <p className="text-ink-muted">
          {active
            ? `New brands won't be able to use ${scout.code}. The ${scout.counts.signedUp} brands already linked stay linked.`
            : `${scout.code} will work again for new brands.`}
        </p>
      </ConfirmDialog>
      <ConfirmDialog
        open={confirm === 'regenerate'}
        title="Issue a new code?"
        confirmLabel="Issue new code"
        danger
        loading={busy}
        onClose={() => setConfirm(null)}
        onConfirm={() => act('regenerate', 'New code issued. Share it with the scout.')}
      >
        <p className="text-ink-muted">{scout.code} stops working straight away. Use this if the code has leaked. Brands already linked stay linked.</p>
      </ConfirmDialog>
    </div>
  );
}

function BrandRow({ b }: { b: ScoutBrandRow }) {
  const stage = b.deletedAccount
    ? <Pill label="Deleted" tone="danger" />
    : b.hasJob ? <Pill label="Hired a creator" tone="success" />
      : b.hasCampaign ? <Pill label="Posted a campaign" tone="violet" />
        : b.onboardingComplete ? <Pill label="Onboarded" tone="violet" />
          : <Pill label="Signed up" tone="warning" />;
  return (
    <tr>
      <Td>
        <Link href={`/brands/${b._id}`} className="block text-ink hover:text-violet-pressed">
          <span className="block font-semibold">{b.name || 'Unnamed brand'}</span>
          {b.username ? <span className="block text-small text-ink-muted">@{b.username}</span> : null}
        </Link>
      </Td>
      <Td>{b.city ?? ''}</Td>
      <Td className="whitespace-nowrap">{formatIstDateTime(b.attributedAt)}</Td>
      <Td className="text-small text-ink-muted">{SOURCE_LABEL[b.source]}</Td>
      <Td>{stage}</Td>
    </tr>
  );
}

function EditScoutDialog({ scout, busy, error, onClose, onSave }: {
  scout: ScoutWithCounts; busy: boolean; error: string; onClose: () => void; onSave: (body: UpdateScoutInput) => void;
}) {
  const [form, setForm] = useState({ name: scout.name, phone: scout.phone, email: scout.email ?? '', city: scout.city ?? '' });

  function submit(e: FormEvent) {
    e.preventDefault();
    // Cleared optional fields are sent as null, which removes them.
    onSave({ name: form.name.trim(), phone: form.phone.trim(), email: form.email.trim() || null, city: form.city.trim() || null });
  }
  return (
    <Dialog open onClose={onClose} title="Edit scout">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Name" required minLength={2} maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <Field label="Phone" required type="tel" maxLength={16} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        <Field label="Email (optional)" type="email" maxLength={120} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <Field label="City (optional)" maxLength={60} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
        {error ? <p role="alert" className="text-danger-ink">{error}</p> : null}
        <div className="flex justify-end gap-2.5 pt-2">
          <Button variant="secondary" size="sm" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" loading={busy}>Save</Button>
        </div>
      </form>
    </Dialog>
  );
}
