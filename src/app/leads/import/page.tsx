'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { SELECT, useActiveScouts } from '@/components/LeadForm';
import { Button, Card, Icon, Pill, Skeleton, Stats, Table, Tabs, Td, Th } from '@/components/ui';
import { api } from '@/lib/api';
import { saveBlob } from '@/lib/download';
import { formatIstDateTime, formatNumber } from '@/lib/format';
import { leadTemplate, readLeadFile, type ParsedSheet } from '@/lib/leadImport';
import { ACTION_LABEL, STATUS_LABEL } from '@/lib/leads';
import type { CheckedImportRow, ImportPreview, LeadImport } from '@/lib/types';

type Show = 'all' | 'problems' | 'duplicates' | 'ready';

export default function ImportLeadsPage() {
  return (
    <AppShell title="Import leads" description="Add many leads at once from an Excel or CSV file. You see every row before anything is saved.">
      <ImportLeads />
    </AppShell>
  );
}

function ImportLeads() {
  const scouts = useActiveScouts();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [sheet, setSheet] = useState<ParsedSheet | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [reading, setReading] = useState(false);
  const [show, setShow] = useState<Show>('all');
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [assignTo, setAssignTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<{ imp: LeadImport; msg: string } | null>(null);
  const [history, setHistory] = useState<LeadImport[] | null>(null);
  const [undoing, setUndoing] = useState<LeadImport | null>(null);
  const [notice, setNotice] = useState('');

  const loadHistory = () => api<{ imports: LeadImport[] }>('/admin/scout-leads/imports').then((r) => setHistory(r.imports));
  useEffect(() => {
    let current = true;
    api<{ imports: LeadImport[] }>('/admin/scout-leads/imports').then((r) => { if (current) setHistory(r.imports); }, () => { if (current) setHistory([]); });
    return () => { current = false; };
  }, []);

  function reset() {
    setSheet(null); setPreview(null); setFileName(''); setShow('all'); setError('');
    if (fileRef.current) fileRef.current.value = '';
  }

  async function choose(file: File | undefined) {
    if (!file) return;
    reset();
    setDone(null);
    setNotice('');
    setFileName(file.name);
    setReading(true);
    try {
      const parsed = await readLeadFile(file);
      setSheet(parsed);
      if (!parsed.problems.length) setPreview(await api<ImportPreview>('/admin/scout-leads/import/preview', { method: 'POST', body: { rows: parsed.rows } }));
    } catch (e) { setError((e as Error).message); } finally { setReading(false); }
  }

  async function importNow() {
    if (!sheet) return;
    setBusy(true);
    setError('');
    try {
      const r = await api<{ import: LeadImport; msg: string }>('/admin/scout-leads/import', {
        method: 'POST', body: { rows: sheet.rows, fileName, skipDuplicates, ...(assignTo && { assignTo }) },
      });
      reset();
      setDone({ imp: r.import, msg: r.msg });
      await loadHistory().catch(() => undefined);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  async function undo(imp: LeadImport) {
    setBusy(true);
    setError('');
    try {
      const r = await api<{ msg: string }>(`/admin/scout-leads/imports/${imp._id}/undo`, { method: 'POST' });
      setNotice(r.msg);
      if (done?.imp._id === imp._id) setDone(null);
      setUndoing(null);
      await loadHistory().catch(() => undefined);
    } catch (e) { setError((e as Error).message); setUndoing(null); } finally { setBusy(false); }
  }

  const counts = preview?.counts;
  const toImport = counts ? counts.ready + (skipDuplicates ? 0 : counts.duplicates) : 0;
  const unassigned = preview?.rows.filter((r) => r.lead && !r.lead.scout && (!r.duplicate || !skipDuplicates)).length ?? 0;

  return (
    <div className="space-y-6">
      {notice ? <p role="status" className="text-success-ink">{notice}</p> : null}

      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-xl">
          <h2 className="font-display text-h4">1. Fill in the template</h2>
          <p className="mt-1 text-small text-ink-muted">
            One row per lead. Only Name and What to do (Visit or Call) are required. The second sheet explains each column and lists your scouts&apos; codes.
            Your own sheet works too if its columns have these names.
          </p>
        </div>
        <Button variant="secondary" onClick={() => saveBlob(new Blob([leadTemplate(scouts ?? []) as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'tazmify-leads-template.xlsx')}>
          <Icon name="download" size={16} />Download template
        </Button>
      </Card>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-h4">2. Choose the file</h2>
            <p className="mt-1 text-small text-ink-muted">Excel (.xlsx) or CSV, up to 1,000 rows. Nothing is saved until you press Import.</p>
          </div>
          <div className="flex items-center gap-3">
            {fileName ? <span className="text-small-sb">{fileName}</span> : null}
            <input ref={fileRef} type="file" accept=".xlsx,.csv" className="sr-only" aria-label="Lead file" onChange={(e) => choose(e.target.files?.[0])} />
            <Button loading={reading} onClick={() => fileRef.current?.click()}>{fileName ? 'Choose another file' : 'Choose file'}</Button>
          </div>
        </div>
        {sheet?.problems.length ? (
          <ul role="alert" className="list-disc space-y-1 rounded-md bg-danger-tint px-8 py-3 text-danger-ink">
            {sheet.problems.map((p) => <li key={p}>{p}</li>)}
          </ul>
        ) : null}
        {sheet?.ignored.length && !sheet.problems.length ? (
          <p className="text-small text-ink-muted">Left out, as the template has no such column: {sheet.ignored.map((h) => `"${h}"`).join(', ')}.</p>
        ) : null}
        {error ? <p role="alert" className="text-danger-ink">{error}</p> : null}
        {done ? (
          <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-success-tint px-4 py-3 text-success-ink">
            <span className="text-body-sb">
              {done.msg}{done.imp.skippedErrors || done.imp.skippedDuplicates ? ` (${[done.imp.skippedErrors && `${done.imp.skippedErrors} with problems`, done.imp.skippedDuplicates && `${done.imp.skippedDuplicates} duplicates`].filter(Boolean).join(' and ')} left out)` : ''}
            </span>
            <span className="flex gap-2.5">
              <Link href={`/leads?import=${done.imp._id}`} className="inline-flex h-10 items-center rounded-sm bg-white px-3.5 text-small-sb text-ink hover:bg-cloud">See them</Link>
              <Button size="sm" variant="secondary" onClick={() => setUndoing(done.imp)}>Undo</Button>
            </span>
          </div>
        ) : null}
      </Card>

      {preview && counts ? (
        <>
          <Stats items={[
            { label: 'Rows', value: formatNumber(counts.total) },
            { label: 'Ready', value: formatNumber(counts.ready), testId: 'ready' },
            { label: 'With problems', value: formatNumber(counts.errors), testId: 'problems' },
            { label: 'Duplicates', value: formatNumber(counts.duplicates), testId: 'duplicates' },
          ]} />

          <Card className="space-y-4">
            <h2 className="font-display text-h4">3. Check and import</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex items-start gap-3">
                <input type="checkbox" checked={skipDuplicates} onChange={(e) => setSkipDuplicates(e.target.checked)} className="mt-1 h-4 w-4 accent-violet" />
                <span><span className="block text-body-sb">Leave out duplicates</span><span className="block text-small text-ink-muted">Rows repeating an earlier row, or a lead you already have (same phone, or same name in the same area).</span></span>
              </label>
              <div>
                <label htmlFor="import-assign" className="mb-1.5 block text-small-sb text-ink">Rows with no scout code go to</label>
                <select id="import-assign" value={assignTo} onChange={(e) => setAssignTo(e.target.value)} className={SELECT}>
                  <option value="">Nobody yet</option>
                  {(scouts ?? []).map((s) => <option key={s._id} value={s._id}>{s.name} ({s.code})</option>)}
                </select>
                {unassigned ? <p className="mt-1.5 text-caption text-ink-muted">{unassigned} row{unassigned === 1 ? ' has' : 's have'} no scout code.</p> : null}
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-3">
              {counts.errors ? <span className="text-small text-ink-muted">Rows with problems are left out. Fix them in the file and import it again, or import them later.</span> : null}
              <Button variant="secondary" disabled={busy} onClick={reset}>Cancel</Button>
              <Button loading={busy} disabled={!toImport} onClick={importNow}>Import {formatNumber(toImport)} lead{toImport === 1 ? '' : 's'}</Button>
            </div>
          </Card>

          <Card padded={false}>
            <div className="border-b border-line px-5">
              <Tabs<Show> label="Show rows" value={show} onChange={setShow} options={[
                { value: 'all', label: `All (${counts.total})` },
                { value: 'problems', label: `Problems (${counts.errors})` },
                { value: 'duplicates', label: `Duplicates (${counts.duplicates})` },
                { value: 'ready', label: `Ready (${counts.ready})` },
              ]} />
            </div>
            <PreviewTable rows={preview.rows.filter((r) => show === 'all' || (show === 'problems' ? !r.lead : show === 'duplicates' ? r.duplicate : r.lead && !r.duplicate))} />
          </Card>
        </>
      ) : null}

      <Card padded={false}>
        <h2 className="px-5 pt-5 font-display text-h4">Recent imports</h2>
        {history === null ? <div className="p-5"><Skeleton className="h-9 w-full" /></div> : history.length === 0 ? (
          <p className="px-5 py-8 text-center text-ink-muted">No imports yet.</p>
        ) : (
          <Table>
            <thead><tr><Th>When</Th><Th>File</Th><Th>By</Th><Th className="text-right">Added</Th><Th className="text-right">Left out</Th><Th /></tr></thead>
            <tbody>
              {history.map((i) => (
                <tr key={i._id}>
                  <Td>{formatIstDateTime(i.createdAt)}</Td>
                  <Td>{i.fileName ?? ''}</Td>
                  <Td>{i.createdBy ?? ''}</Td>
                  <Td className="text-right">{formatNumber(i.created)}</Td>
                  <Td className="text-right">{formatNumber(i.skippedErrors + i.skippedDuplicates)}</Td>
                  <Td className="text-right">
                    {i.undoneAt ? (
                      <span className="text-small text-ink-muted">Undone{i.kept ? `, ${i.kept} kept` : ''}</span>
                    ) : (
                      <span className="flex justify-end gap-3">
                        <Link href={`/leads?import=${i._id}`} className="text-small-sb text-violet-pressed hover:underline">See leads</Link>
                        <button type="button" className="text-small-sb text-danger-ink hover:underline" onClick={() => setUndoing(i)}>Undo</button>
                      </span>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <ConfirmDialog open={undoing !== null} title="Undo this import?" confirmLabel="Undo import" danger loading={busy}
        onClose={() => setUndoing(null)} onConfirm={() => undoing && undo(undoing)}>
        <p className="text-ink-muted">
          The {undoing ? formatNumber(undoing.created) : ''} leads it added are deleted, except ones a scout has already visited or called, which stay with their history.
        </p>
      </ConfirmDialog>
    </div>
  );
}

function PreviewTable({ rows }: { rows: CheckedImportRow[] }) {
  if (!rows.length) return <p className="px-5 py-10 text-center text-ink-muted">No rows here.</p>;
  return (
    <Table>
      <thead><tr><Th className="w-16">Row</Th><Th>Lead</Th><Th>To do</Th><Th>Scout</Th><Th>Check</Th></tr></thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.row}>
            <Td className="tabular-nums text-ink-muted">{r.row}</Td>
            <Td>
              {r.lead ? (
                <>
                  <span className="block font-semibold">{r.lead.name}</span>
                  <span className="block text-small text-ink-muted">{[r.lead.phone, r.lead.area, r.lead.city, r.lead.hasPin ? 'pin' : null].filter(Boolean).join(' · ')}</span>
                </>
              ) : <span className="text-ink-muted">Not read</span>}
            </Td>
            <Td>{r.lead ? ACTION_LABEL[r.lead.action] : ''}</Td>
            <Td>{r.lead?.scout ? `${r.lead.scout.name} (${r.lead.scout.code})` : ''}</Td>
            <Td>
              {!r.lead ? (
                <ul className="space-y-0.5 text-small text-danger-ink">{r.errors.map((e) => <li key={e}>{e}</li>)}</ul>
              ) : r.duplicate ? (
                r.duplicate.of === 'file'
                  ? <Pill label={`Same as row ${r.duplicate.row}`} tone="warning" />
                  : <span className="text-small"><Pill label="Already a lead" tone="warning" /> <Link href={`/leads/${r.duplicate.leadId}`} className="text-violet-pressed hover:underline">{r.duplicate.name}</Link> ({STATUS_LABEL[r.duplicate.status]})</span>
              ) : <Pill label="Ready" tone="success" />}
            </Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
