'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { SELECT, useActiveScouts } from '@/components/LeadForm';
import { Button, Card, Icon, Pager, Pill, Skeleton, Table, Tabs, Td, Th } from '@/components/ui';
import { api } from '@/lib/api';
import { formatDay, formatIstDateTime, formatNumber } from '@/lib/format';
import { ACTION_LABEL, istDayOf, OUTCOME_LABEL, STATUS_LABEL, STATUS_TONE } from '@/lib/leads';
import type { Lead, LeadAction, LeadListResponse, LeadStatus } from '@/lib/types';

const PAGE_SIZE = 50;
const TABS: ('' | LeadStatus)[] = ['', 'new', 'in_progress', 'follow_up', 'converted', 'not_interested', 'dropped'];
const SELECT_SMALL = 'h-10 rounded-sm border border-line-strong bg-white px-3 text-body text-ink outline-none focus:border-violet';

export default function LeadsPage() {
  return (
    <AppShell title="Leads" description="Brands and places for the field team to visit or call. Assign them to scouts and follow how each one goes.">
      {/* useSearchParams needs a Suspense boundary to prerender. */}
      <Suspense><Leads /></Suspense>
    </AppShell>
  );
}

function Leads() {
  const params = useSearchParams();
  const linkedScout = params.get('scout') ?? '';
  const linkedImport = params.get('import') ?? '';
  const scouts = useActiveScouts();
  const [typed, setTyped] = useState('');
  const [query, setQuery] = useState({ search: '', status: '' as '' | LeadStatus, scout: linkedScout, action: '' as '' | LeadAction, source: '' as '' | Lead['source'], import: linkedImport, page: 1 });
  const [data, setData] = useState<LeadListResponse | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [target, setTarget] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setQuery((q) => (q.search === typed.trim() ? q : { ...q, search: typed.trim(), page: 1 })), 300);
    return () => clearTimeout(t);
  }, [typed]);

  const load = useCallback(() => {
    const p = new URLSearchParams({ page: String(query.page), limit: String(PAGE_SIZE) });
    for (const k of ['search', 'status', 'scout', 'action', 'source', 'import'] as const) if (query[k]) p.set(k, query[k]);
    return api<LeadListResponse>(`/admin/scout-leads?${p}`);
  }, [query]);

  useEffect(() => {
    let current = true;
    load().then((r) => { if (current) { setData(r); setError(''); } }, (e: Error) => { if (current) setError(e.message); });
    return () => { current = false; };
  }, [load]);

  const change = (q: Partial<typeof query>) => { setPicked(new Set()); setNotice(''); setQuery((x) => ({ ...x, page: 1, ...q })); };

  async function assign(scoutId: string | null) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const r = await api<{ msg: string }>('/admin/scout-leads/assign', { method: 'POST', body: { leadIds: [...picked], scoutId } });
      setNotice(r.msg);
      setPicked(new Set());
      setTarget('');
      setData(await load());
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  const rows = data?.leads ?? [];
  const allPicked = rows.length > 0 && rows.every((l) => picked.has(l._id));
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const counts = data?.counts ?? {};
  const active = (Object.entries(counts) as [LeadStatus, number][]).filter(([s]) => s !== 'dropped').reduce((n, [, c]) => n + c, 0);
  const tabLabel = (s: '' | LeadStatus) => `${s ? STATUS_LABEL[s] : 'All'}${data ? ` (${formatNumber(s ? counts[s] ?? 0 : active)})` : ''}`;

  return (
    <div className="space-y-6">
      <Card className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap gap-3">
          <div>
            <label htmlFor="lead-filter-scout" className="mb-1.5 block text-small-sb text-ink">Scout</label>
            <select id="lead-filter-scout" value={query.scout} onChange={(e) => change({ scout: e.target.value })} className={`${SELECT} sm:w-64`}>
              <option value="">Everyone</option>
              <option value="unassigned">Not assigned</option>
              {(scouts ?? []).map((s) => <option key={s._id} value={s._id}>{s.name} ({s.code})</option>)}
              {/* A linked scout who is disabled is not in the active list; keep the filter visible. */}
              {query.scout && query.scout !== 'unassigned' && scouts && !scouts.some((s) => s._id === query.scout) ? <option value={query.scout}>This scout</option> : null}
            </select>
          </div>
          <div>
            <label htmlFor="lead-filter-action" className="mb-1.5 block text-small-sb text-ink">What to do</label>
            <select id="lead-filter-action" value={query.action} onChange={(e) => change({ action: e.target.value as '' | LeadAction })} className={`${SELECT} sm:w-40`}>
              <option value="">Visit or call</option>
              <option value="visit">Visit</option>
              <option value="call">Call</option>
            </select>
          </div>
          <div>
            <label htmlFor="lead-filter-source" className="mb-1.5 block text-small-sb text-ink">Added by</label>
            <select id="lead-filter-source" value={query.source} onChange={(e) => change({ source: e.target.value as '' | Lead['source'] })} className={`${SELECT} sm:w-40`}>
              <option value="">Anyone</option>
              <option value="scout">Scouts</option>
              <option value="manual">Admins</option>
              <option value="import">Excel import</option>
            </select>
          </div>
        </div>
        <div className="flex flex-wrap gap-2.5">
        <Link href="/leads/import" className="inline-flex h-11 items-center gap-2 rounded-md border border-line-strong bg-white px-4.5 text-body-sb text-ink outline-violet hover:bg-cloud focus-visible:outline-2 focus-visible:outline-offset-2">
          <Icon name="upload" size={16} />Import from Excel
        </Link>
        <Link href="/leads/new" className="inline-flex h-11 items-center gap-2 rounded-md bg-violet px-4.5 text-body-sb text-white shadow-violet outline-violet hover:bg-violet-pressed focus-visible:outline-2 focus-visible:outline-offset-2">
          <Icon name="plus" size={16} />Add lead
        </Link>
        </div>
      </Card>

      {query.import ? (
        <p className="flex flex-wrap items-center gap-3 text-small">
          <Pill label="From one import" tone="violet" />
          <button type="button" className="text-small-sb text-violet-pressed hover:underline" onClick={() => change({ import: '' })}>Show all leads</button>
        </p>
      ) : null}
      {error ? <p role="alert" className="text-danger-ink">{error}</p> : null}
      {notice ? <p role="status" className="text-success-ink">{notice}</p> : null}

      <Card padded={false}>
        <div className="flex flex-wrap items-center justify-between gap-x-6 border-b border-line px-5">
          <Tabs label="Filter by status" options={TABS.map((s) => ({ value: s, label: tabLabel(s) }))} value={query.status} onChange={(status) => change({ status })} />
          <label className="my-2.5 flex h-10 w-full items-center gap-2.5 rounded-md border border-line-strong bg-white px-3 text-ink-muted transition-colors focus-within:border-violet sm:w-80">
            <Icon name="search" size={16} />
            <input type="search" aria-label="Search name, contact, phone or area" placeholder="Search name, contact, phone or area" value={typed} maxLength={100}
              onChange={(e) => setTyped(e.target.value)} className="min-w-0 flex-1 bg-transparent text-small text-ink outline-none placeholder:text-ink-muted" />
          </label>
        </div>

        {picked.size ? (
          <div className="flex flex-wrap items-center gap-3 border-b border-line bg-violet-tint/50 px-5 py-3">
            <span className="text-small-sb">{picked.size} selected</span>
            <select aria-label="Assign to" value={target} onChange={(e) => setTarget(e.target.value)} className={SELECT_SMALL}>
              <option value="">Assign to…</option>
              {(scouts ?? []).map((s) => <option key={s._id} value={s._id}>{s.name} ({s.code})</option>)}
            </select>
            <Button size="sm" disabled={!target} loading={busy} onClick={() => assign(target)}>Assign</Button>
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => assign(null)}>Unassign</Button>
            <button type="button" className="text-small-sb text-ink-muted hover:text-ink" onClick={() => setPicked(new Set())}>Clear</button>
          </div>
        ) : null}

        {data === null ? (error ? null : <div className="space-y-3 p-5"><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-2/3" /></div>) : rows.length === 0 ? (
          <p className="px-5 py-14 text-center text-ink-muted">{query.search || query.status || query.scout || query.action || query.source || query.import ? 'No leads match.' : 'No leads yet. Add the first one.'}</p>
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th className="w-10">
                    <input type="checkbox" aria-label="Select all on this page" checked={allPicked} className="h-4 w-4 accent-violet"
                      onChange={() => setPicked(allPicked ? new Set() : new Set(rows.map((l) => l._id)))} />
                  </Th>
                  <Th>Lead</Th><Th>To do</Th><Th>Status</Th><Th>Scout</Th><Th>Last update</Th><Th>Due</Th>
                </tr>
              </thead>
              <tbody>{rows.map((l) => <LeadRow key={l._id} l={l} picked={picked.has(l._id)} onPick={() => toggle(l._id)} />)}</tbody>
            </Table>
            <Pager page={data.page} totalPages={Math.max(1, Math.ceil(data.total / data.limit))} onPage={(page) => { setPicked(new Set()); setQuery((q) => ({ ...q, page })); }} />
          </>
        )}
      </Card>
    </div>
  );
}

function LeadRow({ l, picked, onPick }: { l: Lead; picked: boolean; onPick: () => void }) {
  const where = [l.area, l.city].filter(Boolean).join(', ');
  const due = l.status === 'follow_up' && l.followUpAt ? l.followUpAt : l.dueDate;
  return (
    <tr>
      <Td><input type="checkbox" aria-label={`Select ${l.name}`} checked={picked} onChange={onPick} className="h-4 w-4 accent-violet" /></Td>
      <Td>
        <Link href={`/leads/${l._id}`} className="block text-ink hover:text-violet-pressed">
          <span className="flex items-center gap-2 font-semibold">{l.name}{l.priority === 'high' ? <Pill label="High" tone="danger" /> : null}</span>
          <span className="block text-small text-ink-muted">{[l.kind === 'location' ? 'Place' : 'Brand', where].filter(Boolean).join(' · ')}</span>
          {l.source === 'scout' ? <span className="block text-small text-ink-muted">Added by {l.addedBy?.name ?? 'a scout'}</span> : null}
        </Link>
      </Td>
      <Td>{ACTION_LABEL[l.action]}</Td>
      <Td><Pill label={STATUS_LABEL[l.status]} tone={STATUS_TONE[l.status]} /></Td>
      <Td>{l.assignedTo ? <Link href={`/scouts/${l.assignedTo._id}`} className="hover:text-violet-pressed">{l.assignedTo.name}</Link> : <span className="text-ink-muted">Not assigned</span>}</Td>
      <Td>
        {l.lastActivityAt ? (
          <>
            <span className="block">{l.lastOutcome ? OUTCOME_LABEL[l.lastOutcome] : ''}</span>
            <span className="block text-small text-ink-muted">{formatIstDateTime(l.lastActivityAt)} · {l.activityCount}×</span>
          </>
        ) : <span className="text-ink-muted">Nothing yet</span>}
      </Td>
      <Td>{due ? `${l.status === 'follow_up' ? 'Follow up ' : ''}${formatDay(istDayOf(due))}` : ''}</Td>
    </tr>
  );
}
