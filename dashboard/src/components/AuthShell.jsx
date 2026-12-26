/**
 * The frame of the screens before the dashboard: signing in, signing up,
 * accepting an invitation and naming a first site. The dark panel carries
 * the brand on a wide screen; the form sits on the paper beside it.
 */
export default function AuthShell({ kicker, title, deck, children }) {
  return (
    <div className="dashboard-grain grid min-h-dvh bg-[var(--color-paper)] lg:grid-cols-[minmax(20rem,0.72fr)_1fr]">
      <section className="relative hidden overflow-hidden bg-[var(--color-stage)] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="flex items-baseline gap-3">
          <span className="text-4xl font-black tracking-[-0.09em]">TUX</span>
          <span className="text-xs tracking-[0.28em] text-[oklch(70.8%_0_0)]">CMS</span>
        </div>
        <div>
          <p className="max-w-sm text-4xl font-medium leading-[1.04] tracking-[-0.035em]">
            The quiet place behind your website.
          </p>
          <p className="mt-6 max-w-xs text-sm leading-6 text-[oklch(70.8%_0_0)]">
            Edit, review, and publish without getting in the way of the work.
          </p>
        </div>
        <p className="text-xs text-[oklch(70.8%_0_0)]">TuxCMS / Private workspace</p>
      </section>

      <main className="flex min-h-dvh items-center px-6 py-12 sm:px-12 lg:px-20">
        <div className="w-full max-w-md">
          <div className="mb-12 flex items-baseline gap-2 lg:hidden">
            <span className="text-2xl font-black tracking-[-0.08em]">TUX</span>
            <span className="text-[0.625rem] tracking-[0.24em] text-[var(--color-muted)]">CMS</span>
          </div>

          <div className="mb-9">
            {kicker && <p className="mb-3 text-sm text-[var(--color-muted)]">{kicker}</p>}
            <h1 className="text-4xl font-semibold tracking-[-0.035em] sm:text-5xl">{title}</h1>
            {deck && <p className="mt-4 text-sm leading-6 text-[var(--color-muted)]">{deck}</p>}
          </div>

          {children}
        </div>
      </main>
    </div>
  );
}

/** A plain text link under a form, such as "Create an account". */
export function AuthAside({ children }) {
  return <p className="mt-7 text-sm text-[var(--color-muted)]">{children}</p>;
}

export const authLinkClass = 'font-medium text-[var(--color-ink)] underline decoration-[var(--color-rule)] underline-offset-4 transition-colors hover:decoration-[var(--color-ink)]';
