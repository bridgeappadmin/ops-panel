'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AppShell } from '@/components/AppShell';
import { ScoutCode } from '@/components/ScoutCode';
import { Button, Card, Dialog, Field, Icon, Pill, Skeleton, Table, Tabs, Td, Th } from '@/components/ui';
import { api, apiBlob } from '@/lib/api';
import { saveBlob } from '@/lib/download';
import { currentIstMonth, formatNumber } from '@/lib/format';
import { useSession } from '@/lib/session';
import type { CreateScoutInput, ScoutListResponse, ScoutResponse, ScoutStatus, ScoutWithCounts } from '@/lib/types';

const FILTERS: { label: string; value: '' | ScoutStatus }[] = [
  { label: 'All', value: '' },
  { label: 'Active', value: 'active' },
  { label: 'Disabled', value: 'disabled' },
];

export default function ScoutsPage() {
  return (
    <AppShell title="Scouts" description="The field team that onboards brands. Each scout has a code that brands enter when they sign up.">
      <Scouts />
    </AppShell>
  );
}

function Scouts() {
  const isAdmin = useSession()?.role === 'superadmin';
  const [typed, setTyped] = useState('');
  const [query, setQuery] = useState({ search: '', status: '' as '' | ScoutStatus, month: '' });
  const [data, setData] = useState<ScoutListResponse | null>(null);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState<ScoutWithCounts | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setQuery((q) => (q.search === typed.trim() ? q : { ...q, search: typed.trim() })), 300);
    return () => clearTimeout(t);
  }, [typed]);

  const load = useCallback(() => {
    const params = new URLSearchParams();
    if (query.search) params.set('search', query.search);
    if (query.status) params.set('status', query.status);
    if (query.month) params.set('month', query.month);
    return api<ScoutListResponse>(`/admin/scouts?${params}`);
  }, [query]);

  useEffect(() => {
    let current = true;
    load().then((r) => { if (current) { setData(r); setError(''); } }, (e: Error) => { if (current) setError(e.message); });
    return () => { current = false; };
  }, [load]);

  async function download() {
    const month = query.month || currentIstMonth();
    setDownloading(true);
    setError('');
    try {
      saveBlob(await apiBlob(`/admin/scouts/report?month=${month}&format=csv`), `scouts-${month}.csv`);
    } catch (e) { setError((e as Error).message); } finally { setDownloading(false); }
  }

  const totals = (data?.scouts ?? []).reduce((t, s) => ({ signedUp: t.signedUp + s.counts.signedUp, onboarded: t.onboarded + s.counts.onboarded }), { signedUp: 0, onboarded: 0 });

  return (
    <div className="space-y-6">
      <Card className="flex flex-wrap items-end justify-between gap-3">
        <Field label="Month" type="month" value={query.month} hint="Brands linked in this month. Leave empty for all time." className="w-full sm:w-60"
          onChange={(e) => setQuery({ ...query, month: e.target.value })} />
        <div className="flex flex-wrap gap-2.5">
          {isAdmin ? (
            <>
              <Button variant="secondary" loading={downloading} onClick={download}>
                <Icon name="download" size={16} />Download {query.month ? '' : 'this month\'s '}CSV
              </Button>
              <Button onClick={() => setAdding(true)}><Icon name="plus" size={16} />Add scout</Button>
            </>
          ) : null}
        </div>
      </Card>

      {data && data.scouts.length ? (
        <p className="text-small text-ink-muted">
          {formatNumber(data.scouts.length)} scouts · {formatNumber(totals.signedUp)} brands signed up · {formatNumber(totals.onboarded)} onboarded
          {query.month ? ' this month' : ''}
        </p>
      ) : null}

      <Card padded={false}>
        <div className="flex flex-wrap items-center justify-between gap-x-6 border-b border-line px-5">
          <Tabs label="Filter by status" options={FILTERS} value={query.status} onChange={(status) => setQuery({ ...query, status })} />
          <label className="my-2.5 flex h-10 w-full items-center gap-2.5 rounded-md border border-line-strong bg-white px-3 text-ink-muted transition-colors focus-within:border-violet sm:w-80">
            <Icon name="search" size={16} />
            <input type="search" aria-label="Search name, phone or code" placeholder="Search name, phone or code" value={typed} maxLength={100}
              onChange={(e) => setTyped(e.target.value)} className="min-w-0 flex-1 bg-transparent text-small text-ink outline-none placeholder:text-ink-muted" />
          </label>
        </div>
        {error ? <p role="alert" className="px-5 pt-4 text-danger-ink">{error}</p> : null}
        {data === null ? (error ? null : <div className="space-y-3 p-5"><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-2/3" /></div>) : data.scouts.length === 0 ? (
          <p className="px-5 py-14 text-center text-ink-muted">{query.search || query.status ? 'No scouts match.' : 'No scouts yet.'}</p>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Scout</Th><Th>Code</Th><Th>City</Th><Th>Status</Th>
                <Th className="text-right">Signed up</Th><Th className="text-right">Onboarded</Th>
                <Th className="text-right">First campaign</Th><Th className="text-right">First hire</Th>
              </tr>
            </thead>
            <tbody>
              {data.scouts.map((s) => (
                <tr key={s._id}>
                  <Td>
                    <Link href={`/scouts/${s._id}`} className="block text-ink hover:text-violet-pressed">
                      <span className="block font-semibold">{s.name}</span>
                      <span className="block text-small text-ink-muted">{s.phone}</span>
                    </Link>
                  </Td>
                  <Td><code className="font-mono text-small-sb tracking-wider">{s.code}</code></Td>
                  <Td>{s.city ?? ''}</Td>
                  <Td><Pill label={s.status} tone={s.status === 'active' ? 'success' : 'neutral'} /></Td>
                  <Td className="text-right">{formatNumber(s.counts.signedUp)}</Td>
                  <Td className="text-right">{formatNumber(s.counts.onboarded)}</Td>
                  <Td className="text-right">{formatNumber(s.counts.firstCampaign)}</Td>
                  <Td className="text-right">{formatNumber(s.counts.firstJob)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <AddScoutDialog
        open={adding}
        onClose={() => setAdding(false)}
        onAdded={(scout) => {
          setAdding(false);
          setAdded(scout);
          load().then(setData, () => undefined);
        }}
      />
      <Dialog
        open={added !== null}
        onClose={() => setAdded(null)}
        title="Scout added"
        actions={<Button size="sm" onClick={() => setAdded(null)}>Done</Button>}
      >
        {added ? (
          <div className="space-y-3">
            <p className="text-ink-muted">Share this code with <span className="text-ink">{added.name}</span>. Brands they onboard enter it when signing up.</p>
            <ScoutCode code={added.code} size="lg" />
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}

const EMPTY = { name: '', phone: '', email: '', city: '' };

function AddScoutDialog({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: (s: ScoutWithCounts) => void }) {
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const body: CreateScoutInput = { name: form.name.trim(), phone: form.phone.trim() };
    if (form.email.trim()) body.email = form.email.trim();
    if (form.city.trim()) body.city = form.city.trim();
    try {
      const { scout } = await api<ScoutResponse>('/admin/scouts', { method: 'POST', body });
      setForm(EMPTY);
      onAdded(scout);
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }

  const close = () => { if (!busy) { setError(''); onClose(); } };
  return (
    <Dialog open={open} onClose={close} title="Add scout">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Name" required minLength={2} maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <Field label="Phone" required type="tel" placeholder="+91 98765 43210" maxLength={16} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        <Field label="Email (optional)" type="email" maxLength={120} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <Field label="City (optional)" maxLength={60} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
        {error ? <p role="alert" className="text-danger-ink">{error}</p> : null}
        <p className="text-caption text-ink-muted">A unique code is created for them when you save.</p>
        <div className="flex justify-end gap-2.5 pt-2">
          <Button variant="secondary" size="sm" disabled={busy} onClick={close}>Cancel</Button>
          <Button type="submit" size="sm" loading={busy}>Add scout</Button>
        </div>
      </form>
    </Dialog>
  );
}
