import { useEffect, useState } from 'react';
import { toast } from '@/components/shadcn/toast';
import DocsRow from './DocsRow';
import StackedCard from './StackedCard';
import { KeyGlyph, Mark } from './marks';
import { apiKeysAPI } from '../../lib/api';
import { Check, Copy } from '../../lib/icons';

const SAMPLE = `curl ${window.location.origin}/api/v1/public/posts \\
  -H "Authorization: Bearer tux_pub_…"`;

/**
 * The site's public key: what a website built elsewhere reads published
 * content with. It is always shown in full, ready to copy.
 */
export default function ApiKeys() {
  const [key, setKey] = useState(undefined);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    apiKeysAPI.list().then((response) => setKey(response.data.public.key)).catch(() => setKey(null));
  }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(key);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.add({ type: 'error', title: 'Could not copy. Select the key and copy it by hand.' });
    }
  };

  if (key === undefined) return null;

  return (
    <StackedCard
      title="Public key"
      mark={<Mark tone="var(--color-blue)" glyph={KeyGlyph} />}
      description="Your public key lets a website built elsewhere, such as a Next.js site, read what is published here. It only reads, so it can be safely used in your frontend code."
    >
      {key ? (
        <div className="flex items-center gap-3 rounded-2xl bg-[var(--color-paper-2)] py-3 pl-5 pr-3">
          <code className="min-w-0 flex-1 select-all break-all font-mono text-sm leading-6 text-[var(--color-ink)]">{key}</code>
          <button
            type="button"
            onClick={copy}
            className="flex h-10 shrink-0 items-center gap-2 rounded-xl bg-[var(--color-paper-3)] px-3.5 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-rule)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      ) : (
        <p className="text-sm text-[var(--color-muted)]">The key could not be loaded. Refresh to try again.</p>
      )}

      <DocsRow title="Documentation" subtitle="API key details and usage">
        <p>Send the key with every request to the public content endpoints, as a bearer token. Answers may be kept for a minute.</p>
        <pre className="overflow-x-auto rounded-xl bg-[var(--color-paper-2)] px-4 py-3 font-mono text-xs leading-5 text-[var(--color-ink)]">{SAMPLE}</pre>
        <p>The key reads only what is published. How much it is used, and by which site, shows in your control panel.</p>
      </DocsRow>
    </StackedCard>
  );
}
