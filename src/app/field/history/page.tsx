'use client';

import { useEffect, useState } from 'react';
import { FieldShell } from '@/components/FieldShell';
import { Card, Field, Skeleton, Stats } from '@/components/ui';
import { api } from '@/lib/api';
import { formatMinutes } from '@/lib/attendance';
import { currentIstMonth, formatDay } from '@/lib/format';
import type { ShiftMonth } from '@/lib/types';
import { ShiftLine } from '@/components/ShiftLine';

export default function FieldHistoryPage() {
  return <FieldShell title="History"><History /></FieldShell>;
}

function History() {
  const [month, setMonth] = useState(currentIstMonth);
  const [data, setData] = useState<ShiftMonth | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    api<ShiftMonth>(`/scout/shifts?month=${month}`).then((r) => { if (current) { setData(r); setError(''); } }, (e: Error) => { if (current) setError(e.message); });
    return () => { current = false; };
  }, [month]);

  return (
    <div className="space-y-4">
      <Field label="Month" type="month" value={month} max={currentIstMonth()} onChange={(e) => { if (e.target.value) { setData(null); setMonth(e.target.value); } }} />
      {error ? <p role="alert" className="text-danger-ink">{error}</p> : null}
      {data === null ? (error ? null : <Skeleton className="h-40 w-full" />) : (
        <>
          <Stats items={[{ label: 'Days worked', value: data.daysWorked }, { label: 'Total', value: formatMinutes(data.totalMinutes) }]} />
          {data.days.length === 0 ? <p className="py-10 text-center text-ink-muted">No days worked this month.</p> : data.days.map((d) => (
            <Card key={d.day}>
              <div className="flex items-center justify-between">
                <h2 className="text-body-sb">{formatDay(d.day)}</h2>
                <span className="tabular-nums text-body-sb">{formatMinutes(d.minutes)}</span>
              </div>
              <ul className="mt-1 divide-y divide-line">{d.shifts.map((s) => <ShiftLine key={s._id} s={s} />)}</ul>
            </Card>
          ))}
        </>
      )}
    </div>
  );
}
