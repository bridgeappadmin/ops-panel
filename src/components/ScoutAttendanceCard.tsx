'use client';

import { useState, useEffect, type FormEvent } from 'react';
import { Button, Card, Dialog, Field, Skeleton, Stats, Table, Td, Th } from '@/components/ui';
import { api } from '@/lib/api';
import { formatMinutes, istHhMm, istInstant } from '@/lib/attendance';
import { currentIstMonth, formatDay, formatIstTime } from '@/lib/format';
import type { EditShiftInput, Shift, ShiftMonth } from '@/lib/types';

/** Admin only: one scout's shifts in a month, a row per shift, with Correct for each. */
export function ScoutAttendanceCard({ scoutId }: { scoutId: string }) {
  const [month, setMonth] = useState(currentIstMonth);
  const [data, setData] = useState<ShiftMonth | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState<{ day: string; shift: Shift } | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let current = true;
    api<ShiftMonth>(`/admin/scouts/${scoutId}/shifts?month=${month}`).then(
      (r) => { if (current) { setData(r); setError(''); } }, (e: Error) => { if (current) setError(e.message); });
    return () => { current = false; };
  }, [scoutId, month, reload]);

  return (
    <section id="attendance" className="scroll-mt-20 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="font-display text-h4">Attendance</h2>
        <Field label="Attendance month" type="month" value={month} max={currentIstMonth()} className="w-full sm:w-60"
          onChange={(e) => { if (e.target.value) { setData(null); setNotice(''); setMonth(e.target.value); } }} />
      </div>
      {error ? <p role="alert" className="text-danger-ink">{error}</p> : null}
      {notice ? <p role="status" className="text-success-ink">{notice}</p> : null}
      {data ? <Stats items={[{ label: 'Days worked', value: data.daysWorked }, { label: 'Total', value: formatMinutes(data.totalMinutes) },
        { label: 'Average a day', value: formatMinutes(data.daysWorked ? data.totalMinutes / data.daysWorked : 0) }]} /> : null}
      <Card padded={false}>
        {data === null ? (error ? null : <div className="space-y-3 p-5"><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-2/3" /></div>) : data.days.length === 0 ? (
          <p className="px-5 py-14 text-center text-ink-muted">No days worked this month.</p>
        ) : (
          <Table>
            <thead><tr><Th>Day</Th><Th>Start</Th><Th>End</Th><Th className="text-right">Worked</Th><Th>Note</Th><Th><span className="sr-only">Actions</span></Th></tr></thead>
            <tbody>
              {data.days.flatMap((d) => d.shifts.map((s, i) => (
                <tr key={s._id}>
                  <Td className="whitespace-nowrap font-semibold">{i === 0 ? formatDay(d.day) : ''}</Td>
                  <Td>{formatIstTime(s.startedAt)}</Td>
                  <Td>
                    {s.endedAt ? formatIstTime(s.endedAt) : 'On shift'}
                    {s.endedBy === 'auto' ? <span className="ml-2 text-caption text-warning-ink">closed at midnight</span> : null}
                  </Td>
                  <Td className="text-right tabular-nums">{formatMinutes(s.minutes)}</Td>
                  <Td className="text-small text-ink-muted">{[s.edited ? 'Corrected' : '', s.note ?? ''].filter(Boolean).join(' · ')}</Td>
                  <Td className="text-right"><Button variant="ghost" size="sm" onClick={() => { setNotice(''); setEditing({ day: d.day, shift: s }); }}>Correct</Button></Td>
                </tr>
              )))}
            </tbody>
          </Table>
        )}
      </Card>
      {editing ? (
        <EditShiftDialog day={editing.day} shift={editing.shift} onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); setNotice('Shift corrected'); setReload((n) => n + 1); }} />
      ) : null}
    </section>
  );
}

function EditShiftDialog({ day, shift, onClose, onSaved }: { day: string; shift: Shift; onClose: () => void; onSaved: () => void }) {
  const [start, setStart] = useState(istHhMm(shift.startedAt));
  const [end, setEnd] = useState(shift.endedAt ? istHhMm(shift.endedAt) : '');
  const [note, setNote] = useState(shift.note ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const body: EditShiftInput = {};
    if (start !== istHhMm(shift.startedAt)) body.startedAt = istInstant(day, start);
    if (end && end !== (shift.endedAt ? istHhMm(shift.endedAt) : '')) body.endedAt = istInstant(day, end);
    if (note.trim() !== (shift.note ?? '')) body.note = note.trim() || null;
    if (!Object.keys(body).length) return onClose();
    setBusy(true);
    setError('');
    try {
      await api(`/admin/scouts/shifts/${shift._id}`, { method: 'PATCH', body });
      onSaved();
    } catch (err) { setError((err as Error).message); setBusy(false); }
  }

  return (
    <Dialog open onClose={() => { if (!busy) onClose(); }} title={`Correct shift, ${formatDay(day)}`}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Start" type="time" required value={start} onChange={(e) => setStart(e.target.value)} />
          <Field label="End" type="time" required={!shift.open} value={end} onChange={(e) => setEnd(e.target.value)}
            hint={shift.open ? 'Still running. Set an end to close it.' : undefined} />
        </div>
        <Field label="Note (optional)" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} hint="Why it changed, for the record." />
        <p className="text-caption text-ink-muted">Indian time, on the shift&apos;s own day. The change is logged.</p>
        {error ? <p role="alert" className="text-danger-ink">{error}</p> : null}
        <div className="flex justify-end gap-2.5 pt-2">
          <Button variant="secondary" size="sm" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" loading={busy}>Save</Button>
        </div>
      </form>
    </Dialog>
  );
}
