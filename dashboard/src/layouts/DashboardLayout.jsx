import { useEffect, useRef, useState } from 'react';
import { Outlet, Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion as Motion } from 'motion/react';
import {
  IconOverview,
  IconPages,
  IconMedia,
  IconSettings,
  IconSearch,
  SignOut,
  CaretDown,
  List,
  X,
  IconJobs,
  IconBlog,
  IconApplications,
  IconEnquiries,
  IconUsers,
  IconDeployments, IconSpam, IconWaitlist,
} from '../lib/icons';
import { useAuth } from '../lib/auth';
import { useAppearance } from '../lib/theme';
import PublishButton from '../components/PublishButton';
import { inboxAPI } from '../lib/api';

// An item with `need` shows only to roles that hold that permission; the
// rest can be read by anyone who signs in. Deployments shows only to the
// overall admin of the install that is the control panel, and Waitlist only
// on a site that keeps one.
const navItems = [
  { path: '/dashboard', label: 'Overview', icon: IconOverview },
  { path: '/dashboard/pages', label: 'Pages', icon: IconPages },
  { path: '/dashboard/blog', label: 'Blog', icon: IconBlog },
  { path: '/dashboard/jobs', label: 'Jobs', icon: IconJobs },
  { path: '/dashboard/enquiries', label: 'Enquiries', icon: IconEnquiries, need: 'read inbox', box: 'enquiries' },
  { path: '/dashboard/applications', label: 'Applications', icon: IconApplications, need: 'read inbox', box: 'applications' },
  { path: '/dashboard/waitlist', label: 'Waitlist', icon: IconWaitlist, need: 'read inbox', box: 'waitlist', when: (user) => Boolean(user?.has_waitlist) },
  { path: '/dashboard/media', label: 'Media', icon: IconMedia },
  { path: '/dashboard/seo', label: 'Search', icon: IconSearch },
  { path: '/dashboard/settings', label: 'Settings', icon: IconSettings },
  { path: '/dashboard/users', label: 'Users', icon: IconUsers, need: 'manage users' },
  { path: '/dashboard/deployments', label: 'Deployments', icon: IconDeployments, panel: true },
  { path: '/dashboard/spam', label: 'Spam', icon: IconSpam, panel: true },
];

// How often the sidebar asks for new enquiries, applications and sign-ups
// while the tab is open.
const COUNTS_MS = 60_000;

// The number of new items beside an inbox screen's name. It is absent at
// zero, a small red disc with the figure in the mono face, and settles in from just above when it
// changes.
const NewCount = ({ count }) => (
  <Motion.span
    key={count}
    initial={{ y: -3 }}
    animate={{ y: 0 }}
    transition={{ type: 'spring', stiffness: 600, damping: 30 }}
    className="relative ml-auto grid h-4 min-w-4 place-items-center rounded-full bg-[var(--color-danger)] px-1 font-mono text-[10px] font-semibold leading-none text-[var(--color-paper)]"
    aria-hidden="true"
  >
    {count > 99 ? '99+' : count}
  </Motion.span>
);

const DashboardLayout = () => {
  const { user, logout, can } = useAuth();
  const visibleItems = navItems.filter((item) =>
    item.panel ? Boolean(user?.manages_deployments) : (!item.need || can(item.need)) && (!item.when || item.when(user)));
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [appearance, setAppearance] = useAppearance();
  const accountMenuRef = useRef(null);
  // The item under the pointer, so a soft highlight can follow it down the rail.
  const [hoveredPath, setHoveredPath] = useState(null);

  // New enquiries, applications and sign-ups, counted from when this person
  // last opened each screen. The screen they are on is marked as seen first,
  // so its own count never shows while they are looking at it.
  const readsInbox = can('read inbox');
  const [counts, setCounts] = useState({});
  const openBox = navItems.find((item) => item.box && location.pathname === item.path)?.box;
  useEffect(() => {
    if (!readsInbox) return undefined;
    let live = true;
    const refresh = async () => {
      try {
        if (openBox) await inboxAPI.seen(openBox);
        const res = await inboxAPI.counts();
        if (live) setCounts(res.data.data || {});
      } catch {
        // The counts are a convenience; a failure leaves the last ones showing.
      }
    };
    const onReturn = () => { if (document.visibilityState === 'visible') refresh(); };
    refresh();
    const timer = setInterval(onReturn, COUNTS_MS);
    document.addEventListener('visibilitychange', onReturn);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onReturn);
    };
  }, [readsInbox, openBox]);

  const newCount = (item) => (item.box && item.box !== openBox ? counts[item.box] || 0 : 0);
  const totalNew = visibleItems.reduce((sum, item) => sum + newCount(item), 0);

  // The account menu closes on a click or tap anywhere outside it, and on
  // Escape.
  useEffect(() => {
    if (!userDropdownOpen) return undefined;
    const onPointerDown = (event) => {
      if (!accountMenuRef.current?.contains(event.target)) setUserDropdownOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setUserDropdownOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [userDropdownOpen]);

  // It also closes when the page changes. Reading the new path during the
  // render that brings it in, rather than from an effect, closes the menu in
  // that same render instead of leaving it open for one pass.
  const [menuPath, setMenuPath] = useState(location.pathname);
  if (menuPath !== location.pathname) {
    setMenuPath(location.pathname);
    setUserDropdownOpen(false);
  }

  // A screen's own sub-pages, such as a site's People, keep it lit.
  const isActive = (path) => location.pathname === path
    || (path !== '/dashboard' && location.pathname.startsWith(`${path}/`));
  const pageTitle = navItems.find((item) => isActive(item.path))?.label || 'Dashboard';

  return (
    <div className="canvas min-h-dvh text-[var(--color-ink)] lg:flex">
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          className="glass-veil fixed inset-0 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[15rem] flex-col glass-rail text-[var(--color-ink)] transition-transform duration-200 lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-14 items-center justify-between px-5">
          <Link to="/dashboard" className="flex items-baseline gap-2" aria-label="TuxCMS overview">
            <span className="text-xl font-bold tracking-[-0.06em]">TUX</span>
            <span className="text-xs font-medium text-[var(--color-muted)]">CMS</span>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="icon-button lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" weight="bold" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-2" aria-label="Dashboard navigation" onMouseLeave={() => setHoveredPath(null)}>
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.path);
            const fresh = newCount(item);
            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => setSidebarOpen(false)}
                onMouseEnter={() => setHoveredPath(item.path)}
                onFocus={() => setHoveredPath(item.path)}
                onBlur={() => setHoveredPath(null)}
                className={`relative mb-0.5 flex min-h-9 items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm transition-colors duration-200 ${
                  active || fresh > 0 ? 'font-medium text-[var(--color-ink)]' : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                }`}
              >
                {/* One chip for the whole rail: it travels to whichever item
                    is current instead of each item drawing its own. */}
                {active && (
                  <Motion.span
                    layoutId="rail-current"
                    className="glass-chip absolute inset-0 rounded-lg"
                    transition={{ type: 'spring', stiffness: 420, damping: 38 }}
                  />
                )}
                <AnimatePresence>
                  {hoveredPath === item.path && !active && (
                    <Motion.span
                      layoutId="rail-hover"
                      className="absolute inset-0 rounded-lg bg-[var(--color-wash)]"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ type: 'spring', stiffness: 520, damping: 40 }}
                    />
                  )}
                </AnimatePresence>
                <Icon className={`relative h-[18px] w-[18px] shrink-0 transition-colors duration-200 ${active ? 'text-[var(--color-blue)]' : ''}`} />
                <span className="relative">
                  {item.label}
                  {fresh > 0 && <span className="sr-only">, {fresh} new</span>}
                </span>
                {fresh > 0 && <NewCount count={fresh} />}
              </Link>
            );
          })}
        </nav>

        <div className="mx-5 border-t border-[var(--color-rule-2)] py-4">
          <div className="text-xs text-[var(--color-muted)]">Signed in{user?.role ? ` as ${user.is_owner ? 'the overall admin' : user.role}` : ''}</div>
          <div className="mt-0.5 truncate text-[13px] font-medium text-[var(--color-ink)]">{user?.email}</div>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="glass-bar sticky top-0 z-20 border-b border-[var(--color-hairline)]">
          <div className="mx-auto flex h-14 max-w-[96rem] items-center justify-between px-5 sm:px-8 lg:px-10">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="icon-button relative -ml-2 lg:hidden"
                aria-label={totalNew > 0 ? `Open navigation, ${totalNew} new in the inbox` : 'Open navigation'}
              >
                <List className="h-5 w-5" weight="bold" />
                {totalNew > 0 && (
                  <span className="absolute left-[1.625rem] top-2 grid h-3.5 min-w-3.5 place-items-center rounded-full bg-[var(--color-danger)] px-[3px] font-mono text-[9px] font-semibold leading-none text-[var(--color-paper)] ring-2 ring-[var(--color-paper)]" aria-hidden="true">
                    {totalNew > 99 ? '99+' : totalNew}
                  </span>
                )}
              </button>
              <div className="flex items-center gap-2.5 text-sm">
                <span className="hidden text-[var(--color-muted)] sm:inline">Workspace</span>
                <span className="hidden text-[var(--color-rule)] sm:inline" aria-hidden="true">/</span>
                <h1 className="font-medium">{pageTitle}</h1>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              {can('publish site') && <PublishButton />}
              <div className="relative" ref={accountMenuRef}>
                <button
                  type="button"
                  onClick={() => setUserDropdownOpen((open) => !open)}
                  className="flex min-h-11 items-center gap-2 rounded-full px-2 py-1.5 text-left hover:bg-[var(--color-wash)] sm:px-3"
                  aria-expanded={userDropdownOpen}
                  aria-label="Open account menu"
                >
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-[var(--color-blue)] text-xs font-bold text-[var(--color-accent-ink)]">
                    {user?.name?.charAt(0).toUpperCase() || 'U'}
                  </span>
                  <span className="hidden max-w-32 truncate text-sm font-medium sm:block">{user?.name || 'User'}</span>
                  <CaretDown className="hidden h-4 w-4 text-[var(--color-muted)] sm:block" weight="bold" />
                </button>

                {userDropdownOpen && (
                  <div className="glass-panel enter-drop absolute right-0 mt-2 w-64 rounded-xl border border-[var(--color-rule-2)] p-2 shadow-[0_8px_18px_oklch(18%_0.01_95_/_0.08)]">
                    <div className="px-3 py-3">
                      <div className="text-sm font-semibold">{user?.name || 'User'}</div>
                      <div className="mt-1 truncate text-xs text-[var(--color-muted)]">{user?.email}</div>
                    </div>
                    <div className="px-3 pb-3">
                      <div id="appearance-label" className="mb-2 text-xs text-[var(--color-muted)]">Appearance</div>
                      <div role="radiogroup" aria-labelledby="appearance-label" className="grid grid-cols-3 gap-0.5 rounded-full bg-[var(--color-paper-3)] p-0.5">
                        {[['light', 'Light'], ['dark', 'Dark'], ['system', 'System']].map(([value, label]) => (
                          <button
                            key={value}
                            type="button"
                            role="radio"
                            aria-checked={appearance === value}
                            onClick={() => setAppearance(value)}
                            className={`min-h-8 rounded-full text-[13px] transition-colors duration-150 ${
                              appearance === value
                                ? 'bg-[var(--color-paper)] font-medium text-[var(--color-ink)] shadow-[var(--glass-chip-edge)]'
                                : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={logout}
                      className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-[var(--color-wash)]"
                    >
                      <SignOut className="h-4 w-4" />
                      Sign out
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto min-h-[calc(100dvh-3.5rem)] max-w-[96rem] px-5 py-6 sm:px-8 lg:px-10 lg:py-7">
          {/* Each screen arrives with a short rise out of a blur. */}
          <div key={location.pathname} className="enter-up">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};

export default DashboardLayout;
