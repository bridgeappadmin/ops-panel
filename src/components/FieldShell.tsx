'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { FIELD, homeFor } from '@/lib/roles';
import { session, useSession } from '@/lib/session';
import { signOut } from './AppShell';
import { Icon, LogoLockup, type IconName } from './ui';

const TABS: { href: string; label: string; icon: IconName }[] = [
  { href: FIELD, label: 'Today', icon: 'clock' },
  { href: `${FIELD}/leads`, label: 'Leads', icon: 'target' },
  { href: `${FIELD}/history`, label: 'History', icon: 'calendar' },
  { href: `${FIELD}/profile`, label: 'Profile', icon: 'user' },
];

/**
 * The scout's app: a phone-first page with a top bar (logo, Sign out) and tabs along the bottom. Signed out it sends
 * you to /login; a staff session goes to its own home, so neither fetches here.
 */
export function FieldShell({ title, children }: { title: string; children: ReactNode }) {
  const s = useSession();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const now = session.get();
    if (!now) router.replace('/login');
    else if (now.role !== 'scout') router.replace(homeFor(now.role));
  }, [s, router]);

  const ready = s?.role === 'scout';
  return (
    <div className="min-h-screen bg-cloud pb-24">
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-white/95 px-4 backdrop-blur">
        <LogoLockup markSize={22} />
        {ready ? (
          <button type="button" onClick={signOut} className="inline-flex h-10 items-center gap-2 rounded-sm px-3 text-small-sb text-ink-muted hover:bg-mist hover:text-ink">
            <Icon name="logout" size={16} />Sign out
          </button>
        ) : null}
      </header>
      <main className="mx-auto max-w-lg px-4 py-5">
        <h1 className="mb-4 font-display text-h3">{title}</h1>
        {ready ? children : null}
      </main>
      {ready ? (
        <nav aria-label="Field" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white pb-[env(safe-area-inset-bottom)]">
          <ul className="mx-auto flex max-w-lg">
            {TABS.map((t) => {
              // A lead's own page keeps Leads lit.
              const active = pathname === t.href || (t.href !== FIELD && pathname.startsWith(`${t.href}/`));
              return (
                <li key={t.href} className="flex-1">
                  <Link href={t.href} aria-current={active ? 'page' : undefined}
                    className={`flex h-16 flex-col items-center justify-center gap-1 text-caption-sb ${active ? 'text-violet-pressed' : 'text-ink-muted'}`}>
                    <Icon name={t.icon} size={20} />{t.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      ) : null}
    </div>
  );
}
