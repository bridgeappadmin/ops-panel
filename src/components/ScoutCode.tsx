'use client';

import { useState } from 'react';
import { Icon } from '@/components/ui';
import { copyText, scoutShareLink } from '@/lib/scouts';

/** A scout code in monospace with Copy code / Copy link buttons that say "Copied" for a moment. */
export function ScoutCode({ code, size = 'md' }: { code: string; size?: 'md' | 'lg' }) {
  const [copied, setCopied] = useState<'code' | 'link' | 'failed' | null>(null);
  async function copy(what: 'code' | 'link') {
    setCopied((await copyText(what === 'code' ? code : scoutShareLink(code))) ? what : 'failed');
    setTimeout(() => setCopied(null), 1600);
  }
  const btn = 'inline-flex h-8 items-center gap-1.5 rounded-sm px-2.5 text-small-sb text-violet-pressed hover:bg-violet-tint outline-violet focus-visible:outline-2';
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <code className={`rounded-sm bg-violet-tint px-2.5 py-1 font-mono tracking-wider text-violet-pressed ${size === 'lg' ? 'text-h3' : 'text-body-sb'}`}>{code}</code>
      <button type="button" className={btn} onClick={() => copy('code')} aria-label={`Copy code ${code}`}>
        <Icon name="copy" size={14} />{copied === 'code' ? 'Copied' : 'Copy code'}
      </button>
      <button type="button" className={btn} onClick={() => copy('link')} aria-label="Copy sign-up link">
        <Icon name="copy" size={14} />{copied === 'link' ? 'Copied' : 'Copy link'}
      </button>
      {copied === 'failed' ? <span role="status" className="text-caption text-danger-ink">Copy blocked by the browser</span> : null}
    </span>
  );
}
