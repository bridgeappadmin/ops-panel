'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { useActiveScouts } from '@/components/LeadForm';
import { Button, Card, Field, Icon, Pill, Skeleton, Stats, Table, Td, Th, type PillTone } from '@/components/ui';
import { api, apiBlob } from '@/lib/api';
import { formatMinutes, STATE_LABEL } from '@/lib/attendance';
import { saveBlob } from '@/lib/download';
import { currentIstMonth, formatDay, formatIstTime } from '@/lib/format';
import { FAR_M, formatDistance, istToday, OUTCOME_LABEL, pointMapsUrl } from '@/lib/leads';
import type { ActivityFeed, AttendanceReport, LiveBoard, LiveState } from '@/lib/types';

const TONE: Record<LiveState, PillTone> = { on_shift: 'success', ended: 'neutral', not_started: 'warning' };

export default function AttendancePage() {
  return (
    <AppShell title="Attendance" description="Who is out today, what they have done, and each month's hours and results. Scouts tap Start day and End day, and log visits and calls, in their own view.">
      <Attendance />
    </AppShell>
  );
}

function Attendance() {
  return (
    <div className="space-y-10">
      <Today />
      <Activity />
      <Month />
    </div>
  );
}

function Today() {
  const [board, setBoard] = useState<LiveBoard | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => api<LiveBoard>('/admin/scouts/live').then((r) => { setBoard(r); setError(''); }, (e: Error) => setError(e.message)), []);

  // Refreshes every minute while the page is open.
  useEffect(() => {
    let current = true;
    const run = () => api<LiveBoard>('/admin/scouts/live').then((r) => { if (current) { setBoard(r); setError(''); } }, (e: Error) => { if (current) setError(e.message); });
    void run();
    const t = setInterval(run, 60_000);
    return () => { current = false; clearInterval(t); };
  }, []);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="font-display text-h4">Today{board ? `, ${formatDay(board.day)}` : ''}</h2>
        <Button variant="ghost" size="sm" onClick={load}>Refresh</Button>
      </div>
      {error ? <p role="alert" className="text-danger-ink">{error}</p> : null}
      {board ? (
        <Stats items={[
          { label: 'On shift', value: board.counts.onShift, testId: 'on-shift' },
          { label: 'Day ended', value: board.counts.ended },
          { label: 'Not started', value: board.counts.notStarted },
          { label: 'Visits today', value: board.counts.visits, testId: 'visits-today' },
          { label: 'Calls today', value: board.counts.calls },
        ]} />
      ) : null}
      <Card padded={false}>
        {board === null ? (error ? null : <div className="space-y-3 p-5"><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-2/3" /></div>) : board.rows.length === 0 ? (
          <p className="px-5 py-14 text-center text-ink-muted">No active scouts.</p>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Scout</Th><Th>Status</Th><Th>First start</Th><Th>Last end</Th><Th className="text-right">Worked</Th>
                <Th className="text-right">Visits</Th><Th className="text-right">Calls</Th><Th>Last update</Th>
              </tr>
            </thead>
            <tbody>
              {board.rows.map((r) => (
                <tr key={r.scout._id}>
                  <Td>
                    <Link href={`/scouts/${r.scout._id}`} className="block text-ink hover:text-violet-pressed">
                      <span className="block font-semibold">{r.scout.name}</span>
                      <span className="block text-small text-ink-muted">{[r.scout.city, r.canSignIn ? null : 'No sign-in'].filter(Boolean).join(' · ')}</span>
                    </Link>
                  </Td>
                  <Td>
                    <Pill label={STATE_LABEL[r.state]} tone={TONE[r.state]} />
                    {r.onShiftSince ? <span className="ml-2 text-small text-ink-muted">since {formatIstTime(r.onShiftSince)}</span> : null}
                  </Td>
                  <Td>{r.firstStart ? formatIstTime(r.firstStart) : ''}</Td>
                  <Td>{r.lastEnd ? formatIstTime(r.lastEnd) : ''}</Td>
                  <Td className="text-right tabular-nums">{r.state === 'not_started' ? '' : formatMinutes(r.workedMinutes)}</Td>
                  <Td className="text-right tabular-nums">{r.work.visits || ''}</Td>
                  <Td className="text-right tabular-nums">{r.work.calls || ''}</Td>
                  <Td>
                    {r.work.last ? (
                      <>
                        <span className="block">
                          {r.work.last.kind === 'visit' ? 'Visit' : 'Call'}: {OUTCOME_LABEL[r.work.last.outcome]}
                          {r.work.last.leadName ? <> · <Link href={`/leads/${r.work.last.leadId}`} className="hover:text-violet-pressed">{r.work.last.leadName}</Link></> : null}
                        </span>
                        <span className="block text-small text-ink-muted">
                          {formatIstTime(r.work.last.at)}
                          {r.work.routeUrl ? <> · <a href={r.work.routeUrl} target="_blank" rel="noopener noreferrer" className="text-small-sb text-violet-pressed hover:underline">Today&apos;s route</a></> : null}
                        </span>
                      </>
                    ) : null}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </section>
  );
}

/** Every visit and call on a day, newest first, optionally one scout's. */
function Activity() {
  const scouts = useActiveScouts();
  const [day, setDay] = useState(istToday);
  const [scout, setScout] = useState('');
  const [data, setData] = useState<ActivityFeed | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    const p = new URLSearchParams({ day });
    if (scout) p.set('scout', scout);
    api<ActivityFeed>(`/admin/scouts/activity?${p}`).then((r) => { if (current) { setData(r); setError(''); } }, (e: Error) => { if (current) setError(e.message); });
    return () => { current = false; };
  }, [day, scout]);

  const shown = data && data.day === day ? data : null;
  return (
    <section className="space-y-4" aria-labelledby="activity-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="activity-heading" className="font-display text-h4">Visits and calls</h2>
        <div className="flex flex-wrap items-end gap-2.5">
          <div>
            <label htmlFor="activity-scout" className="mb-1.5 block text-small-sb text-ink">Scout</label>
            <select id="activity-scout" value={scout} onChange={(e) => setScout(e.target.value)}
              className="h-11 w-full rounded-md border border-line-strong bg-white px-3.5 text-body text-ink outline-none focus:border-violet sm:w-52">
              <option value="">Everyone</option>
              {(scouts ?? []).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
            </select>
          </div>
          <Field label="Day" type="date" value={day} max={istToday()} className="w-full sm:w-44" onChange={(e) => { if (e.target.value) setDay(e.target.value); }} />
        </div>
      </div>
      {error ? <p role="alert" className="text-danger-ink">{error}</p> : null}
      <Card padded={false}>
        {!shown ? (error ? null : <div className="p-5"><Skeleton className="h-9 w-full" /></div>) : shown.activities.length === 0 ? (
          <p className="px-5 py-10 text-center text-ink-muted">Nothing logged {day === istToday() ? 'yet today' : 'on this day'}.</p>
        ) : (
          <ol className="divide-y divide-line">
            {shown.activities.map((a) => {
              const far = a.distanceM != null && a.distanceM > FAR_M;
              return (
                <li key={a._id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-5 py-3">
                  <span className="w-20 shrink-0 text-small tabular-nums text-ink-muted">{formatIstTime(a.at)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="text-body-sb">{a.scout?.name ?? 'Unknown scout'}</span>
                    {' '}{a.kind === 'visit' ? 'visited' : 'called'}{' '}
                    <Link href={`/leads/${a.lead._id}`} className="text-violet-pressed hover:underline">{a.lead.name ?? 'a deleted lead'}</Link>
                    {': '}{OUTCOME_LABEL[a.outcome]}
                    {a.note ? <span className="block text-small text-ink-muted">{a.note}</span> : null}
                  </span>
                  <span className="flex gap-3 text-small">
                    {a.distanceM != null ? <span className={far ? 'text-danger-ink' : 'text-ink-muted'}>{formatDistance(a.distanceM)} from pin</span> : null}
                    {a.lat != null && a.lng != null ? <a href={pointMapsUrl(a.lat, a.lng)} target="_blank" rel="noopener noreferrer" className="text-small-sb text-violet-pressed hover:underline">Where</a> : null}
                    {a.photoUrl ? <a href={a.photoUrl} target="_blank" rel="noopener noreferrer" className="text-small-sb text-violet-pressed hover:underline">Photo</a> : null}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </Card>
    </section>
  );
}

function Month() {
  const [month, setMonth] = useState(currentIstMonth);
  const [data, setData] = useState<AttendanceReport | null>(null);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let current = true;
    api<AttendanceReport>(`/admin/scouts/attendance?month=${month}`).then(
      (r) => { if (current) { setData(r); setError(''); } }, (e: Error) => { if (current) setError(e.message); });
    return () => { current = false; };
  }, [month]);

  async function download() {
    setDownloading(true);
    setError('');
    try {
      saveBlob(await apiBlob(`/admin/scouts/attendance?month=${month}&format=csv`), `scout-attendance-${month}.csv`);
    } catch (e) { setError((e as Error).message); } finally { setDownloading(false); }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="font-display text-h4">By month</h2>
        <div className="flex flex-wrap items-end gap-2.5">
          <Field label="Month" type="month" value={month} max={currentIstMonth()} className="w-full sm:w-52"
            onChange={(e) => { if (e.target.value) { setData(null); setMonth(e.target.value); } }} />
          <Button variant="secondary" loading={downloading} onClick={download}><Icon name="download" size={16} />Download CSV</Button>
        </div>
      </div>
      {error ? <p role="alert" className="text-danger-ink">{error}</p> : null}
      <Card padded={false}>
        {data === null ? (error ? null : <div className="space-y-3 p-5"><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-2/3" /></div>) : data.scouts.length === 0 ? (
          <p className="px-5 py-14 text-center text-ink-muted">Nobody worked this month.</p>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Scout</Th><Th className="text-right">Days worked</Th><Th className="text-right">Total</Th>
                <Th className="text-right">Average a day</Th><Th className="text-right">Closed at midnight</Th>
                <Th className="text-right">Visits</Th><Th className="text-right">Calls</Th><Th className="text-right">Converted</Th>
              </tr>
            </thead>
            <tbody>
              {data.scouts.map((r) => (
                <tr key={r.scout._id}>
                  <Td>
                    <Link href={`/scouts/${r.scout._id}#attendance`} className="block text-ink hover:text-violet-pressed">
                      <span className="block font-semibold">{r.scout.name}</span>
                      <span className="block text-small text-ink-muted">{r.scout.code}</span>
                    </Link>
                  </Td>
                  <Td className="text-right tabular-nums">{r.daysWorked}</Td>
                  <Td className="text-right tabular-nums">{formatMinutes(r.totalMinutes)}</Td>
                  <Td className="text-right tabular-nums">{formatMinutes(r.avgMinutes)}</Td>
                  <Td className="text-right tabular-nums">{r.autoClosedDays || ''}</Td>
                  <Td className="text-right tabular-nums">{r.visits}</Td>
                  <Td className="text-right tabular-nums">{r.calls}</Td>
                  <Td className="text-right tabular-nums">{r.converted}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <p className="text-caption text-ink-muted">
        A day left running is closed at 23:59 and counted to then. Correct it from the scout&apos;s page.
        Converted counts the scout&apos;s leads that became sign-ups this month: logged by the scout, marked by an admin, or a brand signing up with their code.
      </p>
    </section>
  );
}
