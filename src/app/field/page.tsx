'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { FieldShell } from '@/components/FieldShell';
import { Button, Card, Icon, Pill, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { formatMinutes, minutesSince } from '@/lib/attendance';
import { formatDay, formatIstTime } from '@/lib/format';
import type { FieldMe, ShiftToday } from '@/lib/types';
import { ShiftLine } from '@/components/ShiftLine';

export default function FieldTodayPage() {
  return <FieldShell title="Today"><Today /></FieldShell>;
}

function Today() {
  const [me, setMe] = useState<FieldMe | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let current = true;
    api<FieldMe>('/scout/me').then((r) => { if (current) { setNow(Date.now()); setMe(r); setError(''); } }, (e: Error) => { if (current) setError(e.message); });
    return () => { current = false; };
  }, []);

  // The running timer: once a minute is enough for whole minutes.
  const open = me?.today.open ?? null;
  useEffect(() => {
    if (!open) return;
    const t = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(t);
  }, [open]);

  async function toggle(action: 'start' | 'end') {
    setBusy(true);
    setError('');
    try {
      const { today } = await api<{ today: ShiftToday }>(`/scout/shift/${action}`, { method: 'POST' });
      setNow(Date.now());
      setMe((m) => (m ? { ...m, today } : m));
      setConfirmEnd(false);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  if (!me) return error ? <p role="alert" className="text-danger-ink">{error}</p> : <Skeleton className="h-56 w-full" />;
  const { today } = me;
  // Closed shifts count as sent; the open one runs on the local clock between fetches.
  const worked = today.shifts.reduce((sum, s) => sum + (s.open ? minutesSince(s.startedAt, now) : s.minutes), 0);

  return (
    <div className="space-y-4">
      <p className="text-body-md text-ink-muted">Hi {me.scout.name.split(' ')[0]} · {formatDay(today.day)}</p>
      {error ? <p role="alert" className="text-danger-ink">{error}</p> : null}

      <Card className="text-center">
        {open ? <Pill label="On shift" tone="success" /> : <Pill label={today.shifts.length ? 'Day ended' : 'Not started'} tone="neutral" />}
        <p className="mt-4 text-small text-ink-muted">Worked today</p>
        <p data-testid="worked" className="font-display text-display tabular-nums">{formatMinutes(worked)}</p>
        {open ? <p className="mt-1 text-small text-ink-muted">Since {formatIstTime(open.startedAt)}</p> : null}
        <div className="mt-6">
          {open ? (
            <Button variant="danger" size="lg" block loading={busy} onClick={() => setConfirmEnd(true)}><Icon name="stop" size={18} />End day</Button>
          ) : (
            <Button size="lg" block loading={busy} onClick={() => toggle('start')}>
              <Icon name="play" size={18} />{today.shifts.length ? 'Start again' : 'Start day'}
            </Button>
          )}
        </div>
        <p className="mt-3 text-caption text-ink-muted">Start your day before logging visits and calls. A day left running closes on its own at midnight.</p>
      </Card>

      <Link href="/field/leads" className="block">
        <Card className="flex items-center justify-between gap-3 transition-colors hover:border-violet">
          <div>
            <h2 className="font-display text-h4">My leads</h2>
            <p data-testid="work" className="text-small text-ink-muted">
              Today: {me.work.visits} visit{me.work.visits === 1 ? '' : 's'} · {me.work.calls} call{me.work.calls === 1 ? '' : 's'}
            </p>
          </div>
          <Icon name="chevronRight" size={20} />
        </Card>
      </Link>

      {today.shifts.length ? (
        <Card>
          <h2 className="font-display text-h4">Today&apos;s shifts</h2>
          <ul className="mt-3 divide-y divide-line">
            {today.shifts.map((s) => <ShiftLine key={s._id} s={s} now={now} />)}
          </ul>
        </Card>
      ) : null}

      <ConfirmDialog open={confirmEnd} title="End your day?" confirmLabel="End day" danger loading={busy}
        onClose={() => setConfirmEnd(false)} onConfirm={() => toggle('end')}>
        <p className="text-ink-muted">You can start again later today if you go back out.</p>
      </ConfirmDialog>
    </div>
  );
}
