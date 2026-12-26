'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { FieldShell } from '@/components/FieldShell';
import { Card, Icon, Pill, Skeleton, Tabs } from '@/components/ui';
import { api } from '@/lib/api';
import { formatDay } from '@/lib/format';
import { ACTION_LABEL, istDayOf, istToday, OUTCOME_LABEL, STATUS_LABEL, STATUS_TONE } from '@/lib/leads';
import type { Lead, LeadBucket, MyLeads } from '@/lib/types';

const LISTS: { value: LeadBucket; label: string }[] = [
  { value: 'todo', label: 'To do' },
  { value: 'follow_up', label: 'Follow-up' },
  { value: 'done', label: 'Done' },
];
const EMPTY: Record<LeadBucket, string> = {
  todo: 'Nothing to do. New leads show up here when they are assigned to you, or add one you found.',
  follow_up: 'No follow-ups. Pick "Follow up" when you log a visit or call to plan one.',
  done: 'Nothing finished yet.',
};

export default function FieldLeadsPage() {
  return <FieldShell title="Leads"><Leads /></FieldShell>;
}

function Leads() {
  const [list, setList] = useState<LeadBucket>('todo');
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [data, setData] = useState<MyLeads | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setSearch(typed.trim()), 300);
    return () => clearTimeout(t);
  }, [typed]);

  useEffect(() => {
    let current = true;
    const p = new URLSearchParams({ list });
    if (search) p.set('search', search);
    api<MyLeads>(`/scout/leads?${p}`).then((r) => { if (current) { setData(r); setError(''); } }, (e: Error) => { if (current) setError(e.message); });
    return () => { current = false; };
  }, [list, search]);

  const shown = data?.bucket === list ? data : null;
  return (
    <div className="space-y-4">
      <Link href="/field/leads/new" className="flex h-12 items-center justify-center gap-2 rounded-md bg-violet px-4.5 text-body-sb text-white shadow-violet outline-violet hover:bg-violet-pressed focus-visible:outline-2 focus-visible:outline-offset-2">
        <Icon name="plus" size={18} />Add lead
      </Link>
      <div className="border-b border-line">
        <Tabs label="Lists" value={list} onChange={setList}
          options={LISTS.map((l) => ({ value: l.value, label: data ? `${l.label} (${data.counts[l.value]})` : l.label }))} />
      </div>
      <label className="flex h-11 items-center gap-2.5 rounded-md border border-line-strong bg-white px-3 text-ink-muted focus-within:border-violet">
        <Icon name="search" size={16} />
        <input type="search" aria-label="Search your leads" placeholder="Search name, contact or area" value={typed} maxLength={100}
          onChange={(e) => setTyped(e.target.value)} className="min-w-0 flex-1 bg-transparent text-body text-ink outline-none placeholder:text-ink-muted" />
      </label>
      {error ? <p role="alert" className="text-danger-ink">{error}</p> : null}
      {!shown ? (error ? null : <div className="space-y-3"><Skeleton className="h-24 w-full" /><Skeleton className="h-24 w-full" /></div>) : shown.leads.length === 0 ? (
        <p className="py-10 text-center text-ink-muted">{search ? 'No leads match.' : EMPTY[list]}</p>
      ) : (
        <ul className="space-y-3">{shown.leads.map((l) => <li key={l._id}><LeadCard l={l} /></li>)}</ul>
      )}
    </div>
  );
}

function LeadCard({ l }: { l: Lead }) {
  const today = istToday();
  const followUp = l.status === 'follow_up' && l.followUpAt ? istDayOf(l.followUpAt) : null;
  const due = l.dueDate ? istDayOf(l.dueDate) : null;
  return (
    <Link href={`/field/leads/${l._id}`} className="block">
      <Card padded={false} className="space-y-2 p-4 transition-colors hover:border-violet">
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 text-body-sb">{l.name}</p>
          <Pill label={ACTION_LABEL[l.action]} tone={l.action === 'visit' ? 'violet' : 'neutral'} />
        </div>
        {[l.area, l.city].some(Boolean) ? <p className="text-small text-ink-muted">{[l.area, l.city].filter(Boolean).join(', ')}</p> : null}
        <div className="flex flex-wrap items-center gap-2">
          {l.priority === 'high' ? <Pill label="High priority" tone="danger" /> : null}
          {l.status !== 'new' ? <Pill label={STATUS_LABEL[l.status]} tone={STATUS_TONE[l.status]} /> : null}
          {followUp ? <span className={`text-small-sb ${followUp <= today ? 'text-danger-ink' : 'text-ink-muted'}`}>{followUp < today ? 'Overdue: ' : followUp === today ? 'Today: ' : ''}follow up {formatDay(followUp)}</span> : null}
          {!followUp && due && l.status !== 'converted' && l.status !== 'not_interested' ? <span className={`text-small-sb ${due < today ? 'text-danger-ink' : 'text-ink-muted'}`}>Do by {formatDay(due)}</span> : null}
          {l.lastOutcome && l.status !== 'follow_up' ? <span className="text-small text-ink-muted">Last: {OUTCOME_LABEL[l.lastOutcome]}</span> : null}
        </div>
      </Card>
    </Link>
  );
}
