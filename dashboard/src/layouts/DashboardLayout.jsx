import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/shadcn/dropdown-menu';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion as Motion } from 'motion/react';
import {
  IconDashboard,
  IconPages,
  IconMedia,
  IconSettings,
  IconApi,
  IconSearch,
  SignOut,
  CaretLeft,
  CaretRight,
  CaretUpDown,
  MagnifyingGlass,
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
import SiteSwitcher from '../components/SiteSwitcher';
import { inboxAPI } from '../lib/api';
import { INBOX_CHANGED } from '../components/inbox/useInboxReads';

// An item with `need` shows only to roles that hold that permission; the
// rest can be read by anyone who signs in. Deployments shows only to the
// overall admin of the install that is the control panel, Waitlist only on
// a site that keeps one, and Blog, Jobs and Applications only on a site that
// uses them (Settings, under Features).
const uses = (feature) => (user) => user?.features?.[feature] !== false;
const navItems = [
  { path: '/dashboard', label: 'Dashboard', icon: IconDashboard, group: 'Workspace' },
  { path: '/dashboard/pages', label: 'Pages', icon: IconPages, group: 'Workspace' },
  { path: '/dashboard/blog', label: 'Blog', icon: IconBlog, group: 'Workspace', when: uses('blog') },
  { path: '/dashboard/jobs', label: 'Jobs', icon: IconJobs, group: 'Workspace', when: uses('jobs') },
  { path: '/dashboard/media', label: 'Media', icon: IconMedia, group: 'Workspace' },
  { path: '/dashboard/enquiries', label: 'Enquiries', icon: IconEnquiries, group: 'Inbox', need: 'read inbox', box: 'enquiries' },
  { path: '/dashboard/applications', label: 'Applications', icon: IconApplications, group: 'Inbox', need: 'read inbox', box: 'applications', when: uses('jobs') },
  { path: '/dashboard/waitlist', label: 'Waitlist', icon: IconWaitlist, group: 'Inbox', need: 'read inbox', box: 'waitlist', when: (user) => Boolean(user?.has_waitlist) },
  { path: '/dashboard/seo', label: 'Search', icon: IconSearch, group: 'Site' },
  { path: '/dashboard/settings', label: 'Settings', icon: IconSettings, group: 'Site' },
  { path: '/dashboard/api', label: 'API & webhooks', icon: IconApi, group: 'Site', need: 'manage settings' },
  { path: '/dashboard/users', label: 'Users', icon: IconUsers, group: 'Site', need: 'manage users' },
  { path: '/dashboard/deployments', label: 'Deployments', icon: IconDeployments, group: 'Panel', panel: true },
  { path: '/dashboard/spam', label: 'Spam', icon: IconSpam, group: 'Panel', panel: true },
];

// Whether the sidebar is folded to its icons, remembered on this device. It
// only folds on a wide screen; on a narrow one the sidebar is a drawer.
const RAIL_KEY = 'tux_rail';
const readRail = () => {
  try { return localStorage.getItem(RAIL_KEY) === '1'; } catch { return false; }
};
const wide = typeof window !== 'undefined' ? window.matchMedia('(min-width: 64rem)') : null;
const watchWide = (notify) => {
  wide?.addEventListener('change', notify);
  return () => wide?.removeEventListener('change', notify);
};
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

// One key of the shortcut shown in the jump field.
const Key = ({ children }) => (
  <kbd className="grid h-5 min-w-5 place-items-center rounded-md bg-[var(--color-paper)] px-1 font-sans text-[0.6875rem] leading-none text-[var(--color-muted)] shadow-[0_0_0_1px_var(--color-rule-2),0_1px_0_var(--color-rule-2)]">
    {children}
  </kbd>
);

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
    className="relative ml-auto grid h-4 min-w-4 place-items-center rounded-full bg-[var(--color-danger)] px-1 font-[system-ui,-apple-system,sans-serif] tabular-nums text-[0.625rem] font-medium leading-none text-[var(--color-paper)]"
    aria-hidden="true"
  >
    {count > 99 ? '99+' : count}
  </Motion.span>
);

const DashboardLayout = () => {
  const { user, logout, can } = useAuth();
  const navigate = useNavigate();
  const visibleItems = navItems.filter((item) =>
    item.panel ? Boolean(user?.manages_deployments) : (!item.need || can(item.need)) && (!item.when || item.when(user)));
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [appearance, setAppearance] = useAppearance();
  const asideRef = useRef(null);
  const jumpRef = useRef(null);

  // Folded to its icons, on a wide screen only.
  const isWide = useSyncExternalStore(watchWide, () => Boolean(wide?.matches), () => true);
  const [folded, setFolded] = useState(readRail);
  const rail = folded && isWide;
  const fold = (next) => {
    setFolded(next);
    setTip(null);
    try { localStorage.setItem(RAIL_KEY, next ? '1' : '0'); } catch { /* Lasts for this visit. */ }
  };
  // A folded item's name, shown beside it while it is pointed at or focused.
  const [tip, setTip] = useState(null);
  const showTip = (event, label) => {
    if (!rail || !asideRef.current) return;
    const item = event.currentTarget.getBoundingClientRect();
    setTip({ label, top: item.top + item.height / 2 - asideRef.current.getBoundingClientRect().top });
  };

  // The jump field narrows the list to the screens whose names match, and
  // Enter opens the first. Cmd or Ctrl with K reaches it from anywhere.
  const [query, setQuery] = useState('');
  const openJump = () => {
    if (folded) fold(false);
    setSidebarOpen(true);
    requestAnimationFrame(() => jumpRef.current?.focus());
  };
  const openJumpRef = useRef(openJump);
  useEffect(() => { openJumpRef.current = openJump; });
  useEffect(() => {
    const onKeyDown = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        openJumpRef.current();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);
  // The item under the pointer, so a soft highlight can follow it down the rail.
  const [hoveredPath, setHoveredPath] = useState(null);

  // The enquiries and applications this person has not read, and the
  // sign-ups since they last opened the waitlist. The waitlist is marked as
  // seen while it is open; the other two count down as messages are opened.
  const readsInbox = can('read inbox');
  const [counts, setCounts] = useState({});
  const openBox = navItems.find((item) => item.box && location.pathname === item.path)?.box;
  useEffect(() => {
    if (!readsInbox) return undefined;
    let live = true;
    const refresh = async () => {
      try {
        if (openBox === 'waitlist') await inboxAPI.seen(openBox);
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
    window.addEventListener(INBOX_CHANGED, refresh);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onReturn);
      window.removeEventListener(INBOX_CHANGED, refresh);
    };
  }, [readsInbox, openBox]);

  const newCount = (item) => (item.box && !(item.box === 'waitlist' && item.box === openBox) ? counts[item.box] || 0 : 0);
  const totalNew = visibleItems.reduce((sum, item) => sum + newCount(item), 0);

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
  // The header names the screen and the sidebar group it sits in.
  const current = navItems.find((item) => isActive(item.path));
  const pageTitle = current?.label || 'Dashboard';
  const pageGroup = current?.group || 'Workspace';

  const wanted = query.trim().toLowerCase();
  const shownItems = wanted ? visibleItems.filter((item) => item.label.toLowerCase().includes(wanted)) : visibleItems;
  const groups = shownItems.reduce((list, item) => {
    const last = list.at(-1);
    if (last?.name === item.group) last.items.push(item);
    else list.push({ name: item.group, items: [item] });
    return list;
  }, []);
  const roleName = user?.is_owner ? 'Overall admin' : user?.role ? user.role.charAt(0).toUpperCase() + user.role.slice(1) : 'Signed in';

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
        ref={asideRef}
        className={`fixed inset-y-3 left-3 z-40 w-[16.5rem] rounded-3xl bg-[var(--surface-fill)] text-[var(--color-ink)] shadow-[0_0_0_1px_var(--color-hairline)] transition-[width,translate] duration-300 ease-[cubic-bezier(.2,.8,.2,1)] lg:sticky lg:top-3 lg:my-3 lg:ml-3 lg:h-[calc(100dvh-1.5rem)] lg:shrink-0 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-[calc(100%+1rem)]'
        } ${rail ? 'lg:w-[4.75rem]' : ''}`}
      >
        {/* Everything inside is clipped to the card while it folds; the fold
            button, an item's name and the account menu sit outside it. */}
        <div className="flex h-full flex-col overflow-hidden rounded-3xl p-3">
          <div className={`flex h-12 shrink-0 items-center ${rail ? 'justify-center' : 'justify-between px-2'}`}>
            <Link to="/dashboard" className="flex items-baseline gap-2 whitespace-nowrap" aria-label="TuxCMS dashboard">
              <span className={`font-bold tracking-[-0.06em] ${rail ? 'text-[1.0625rem]' : 'text-xl'}`}>TUX</span>
              {!rail && <span className="text-xs font-medium text-[var(--color-muted)]">CMS</span>}
            </Link>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="icon-button -mr-2 lg:hidden"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" weight="bold" />
            </button>
          </div>

          {user?.cloud && <SiteSwitcher rail={rail} onTip={showTip} onTipEnd={() => setTip(null)} />}

          {rail ? (
            <button
              type="button"
              onClick={openJump}
              onMouseEnter={(event) => showTip(event, 'Jump to a screen')}
              onMouseLeave={() => setTip(null)}
              className="mx-auto mt-3 grid h-11 w-11 shrink-0 place-items-center rounded-xl text-[var(--color-muted)] shadow-[inset_0_0_0_1px_var(--color-rule-2)] transition-colors duration-200 hover:text-[var(--color-ink)]"
              aria-label="Jump to a screen"
            >
              <MagnifyingGlass className="h-[18px] w-[18px]" />
            </button>
          ) : (
            <label className="mt-3 flex h-11 shrink-0 items-center gap-2.5 rounded-xl pl-3 pr-2.5 text-[var(--color-muted)] shadow-[inset_0_0_0_1px_var(--color-rule-2)] transition-shadow duration-200 focus-within:shadow-[inset_0_0_0_1px_var(--color-rule),0_0_0_3px_var(--color-wash)]">
              <MagnifyingGlass className="h-[18px] w-[18px] shrink-0" />
              <span className="sr-only">Jump to a screen</span>
              <input
                ref={jumpRef}
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && shownItems[0]) {
                    navigate(shownItems[0].path);
                    setQuery('');
                    setSidebarOpen(false);
                    event.currentTarget.blur();
                  }
                  if (event.key === 'Escape') {
                    setQuery('');
                    event.currentTarget.blur();
                  }
                }}
                placeholder="Jump to"
                autoComplete="off"
                spellCheck="false"
                className="min-w-0 flex-1 bg-transparent text-sm text-[var(--color-ink)] outline-none placeholder:text-[var(--color-muted)]"
              />
              {!query && (
                <span className="hidden shrink-0 gap-1 lg:flex" aria-hidden="true">
                  <Key>{isMac ? '\u2318' : 'Ctrl'}</Key>
                  <Key>K</Key>
                </span>
              )}
            </label>
          )}

          <nav
            className="-mx-3 mt-2 min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 pb-2 [scrollbar-width:none]"
            aria-label="Dashboard navigation"
            onMouseLeave={() => { setHoveredPath(null); setTip(null); }}
          >
            {groups.map((group) => (
              <div key={group.name} role="group" aria-label={group.name}>
                {/* Folded, a gap stands in for the group's name. */}
                {rail
                  ? <div className="h-4" />
                  : <div className="flex h-8 items-end px-3 pb-1.5 text-xs text-[var(--color-muted)] opacity-60" aria-hidden="true">{group.name}</div>}
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.path);
                  const fresh = newCount(item);
                  return (
                    <Link
                      key={item.path}
                      to={item.path}
                      onClick={() => { setSidebarOpen(false); setQuery(''); }}
                      onMouseEnter={(event) => { setHoveredPath(item.path); showTip(event, item.label); }}
                      onFocus={(event) => { setHoveredPath(item.path); showTip(event, item.label); }}
                      onBlur={() => { setHoveredPath(null); setTip(null); }}
                      aria-current={active ? 'page' : undefined}
                      className={`relative mb-px flex h-9 items-center pointer-coarse:h-11 whitespace-nowrap rounded-[0.625rem] text-sm transition-colors duration-200 ${
                        rail ? 'mx-auto w-9 justify-center' : 'gap-2.5 px-3'
                      } ${
                        active || fresh > 0 ? 'font-medium text-[var(--color-ink)]' : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                      }`}
                    >
                      {/* One flat tile for the whole list: it travels to
                          whichever item is current. A softer wash follows the
                          pointer over the others. */}
                      {active && (
                        <Motion.span
                          layoutId="rail-current"
                          className="absolute inset-0 rounded-[0.625rem] bg-[var(--color-paper-3)]"
                          transition={{ type: 'spring', stiffness: 420, damping: 38 }}
                        />
                      )}
                      <AnimatePresence>
                        {hoveredPath === item.path && !active && (
                          <Motion.span
                            layoutId="rail-hover"
                            className="absolute inset-0 rounded-[0.625rem] bg-[var(--color-wash)]"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ type: 'spring', stiffness: 520, damping: 40 }}
                          />
                        )}
                      </AnimatePresence>
                      <Icon className={`relative shrink-0 transition-colors duration-200 ${rail ? 'size-5' : 'size-[18px]'} ${active ? 'text-[var(--color-blue)]' : ''}`} />
                      <span className={rail ? 'sr-only' : 'relative'}>
                        {item.label}
                        {fresh > 0 && <span className="sr-only">, {fresh} {item.box === 'waitlist' ? 'new' : 'unread'}</span>}
                      </span>
                      {fresh > 0 && (rail
                        ? <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[var(--color-danger)] ring-2 ring-[var(--color-paper)]" aria-hidden="true" />
                        : <NewCount count={fresh} />)}
                    </Link>
                  );
                })}
              </div>
            ))}
            {wanted && shownItems.length === 0 && (
              <p className="px-3 pt-4 text-sm text-[var(--color-muted)]">No screen has that name.</p>
            )}
          </nav>

          <DropdownMenu open={userDropdownOpen} onOpenChange={setUserDropdownOpen}>
          <DropdownMenuTrigger
            onMouseEnter={(event) => showTip(event, user?.name || 'Account')}
            onMouseLeave={() => setTip(null)}
            className={`flex shrink-0 items-center rounded-2xl text-left shadow-[inset_0_0_0_1px_var(--color-rule-2)] transition-colors duration-200 hover:bg-[var(--color-paper-2)] ${
              rail ? 'mx-auto h-[3.25rem] w-[3.25rem] justify-center' : 'h-16 gap-3 pl-2.5 pr-3'
            }`}
            aria-label="Open account menu"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--color-paper-3)] text-[0.9375rem] font-semibold leading-none text-[var(--color-ink)]">
              {user?.name?.charAt(0).toUpperCase() || 'U'}
            </span>
            {!rail && (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{user?.name || 'User'}</span>
                  <span className="mt-0.5 block truncate text-xs text-[var(--color-muted)]">{roleName}</span>
                </span>
                <CaretUpDown className="h-4 w-4 shrink-0 text-[var(--color-muted)]" />
              </>
            )}
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side={rail ? 'right' : 'top'}
            align={rail ? 'end' : 'start'}
            sideOffset={rail ? 12 : 8}
            className={`rounded-2xl p-2 ${rail ? 'w-64' : 'w-(--anchor-width)'}`}
          >
            <div className="px-3 py-3">
              <div className="text-sm font-semibold">{user?.name || 'User'}</div>
              <div className="mt-1 truncate text-xs text-[var(--color-muted)]">{user?.email}</div>
            </div>
            <DropdownMenuGroup className="px-3 pb-3">
              <DropdownMenuLabel className="px-0 pt-0 pb-2">Appearance</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={appearance} onValueChange={setAppearance} className="grid grid-cols-3 gap-0.5 rounded-full bg-[var(--color-paper-3)] p-0.5">
                {[['light', 'Light'], ['dark', 'Dark'], ['system', 'System']].map(([value, label]) => (
                  <DropdownMenuRadioItem
                    key={value}
                    value={value}
                    className="min-h-8 justify-center rounded-full p-0 text-[0.8125rem] pointer-coarse:min-h-11 text-[var(--color-muted)] transition-colors duration-150 focus:bg-transparent focus:text-[var(--color-ink)] data-checked:bg-[var(--color-paper)] data-checked:font-medium data-checked:text-[var(--color-ink)] data-checked:shadow-[var(--glass-chip-edge)] [&_[data-slot=dropdown-menu-radio-item-indicator]]:hidden"
                  >
                    {label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
            <DropdownMenuGroup>
              <DropdownMenuItem onClick={logout} className="gap-3 rounded-xl py-2.5 font-medium text-[var(--color-ink)]">
                <SignOut className="h-4 w-4" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <button
          type="button"
          onClick={() => fold(!folded)}
          className="absolute -right-3 top-6 hidden h-6 w-6 place-items-center rounded-full bg-[var(--color-paper)] text-[var(--color-muted)] shadow-[0_0_0_1px_var(--color-rule-2)] transition-colors duration-200 after:absolute after:-inset-2 hover:text-[var(--color-ink)] lg:grid"
          aria-label={rail ? 'Show the sidebar in full' : 'Fold the sidebar to its icons'}
          aria-expanded={!rail}
        >
          {rail ? <CaretRight className="h-3 w-3" /> : <CaretLeft className="h-3 w-3" />}
        </button>

        {rail && tip && !userDropdownOpen && (
          <span
            role="presentation"
            className="pointer-events-none absolute left-full z-10 ml-3 -translate-y-1/2 whitespace-nowrap rounded-lg bg-[var(--color-ink)] px-2.5 py-1.5 text-[0.8125rem] font-medium leading-none text-[var(--color-paper)]"
            style={{ top: tip.top }}
          >
            {tip.label}
          </span>
        )}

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
                  <span className="absolute left-[1.625rem] top-2 grid h-3.5 min-w-3.5 place-items-center rounded-full bg-[var(--color-danger)] px-[3px] font-[system-ui,-apple-system,sans-serif] tabular-nums text-[0.5625rem] font-medium leading-none text-[var(--color-paper)] ring-2 ring-[var(--color-paper)]" aria-hidden="true">
                    {totalNew > 99 ? '99+' : totalNew}
                  </span>
                )}
              </button>
              <div className="flex items-center gap-2.5 text-sm">
                <span className="hidden text-[var(--color-muted)] sm:inline">{pageGroup}</span>
                <span className="hidden text-[var(--color-rule)] sm:inline" aria-hidden="true">/</span>
                <h1 className="font-medium">{pageTitle}</h1>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              {/* In the cloud each site is built elsewhere, from the API. */}
              {can('publish site') && !user?.cloud && <PublishButton />}
            </div>
          </div>
        </header>

        <main className="mx-auto min-h-[calc(100dvh-3.5rem)] max-w-[96rem] px-5 py-6 sm:px-8 lg:px-10 lg:py-7">
          {/* Each screen arrives with a short rise and fade. */}
          <div key={location.pathname} className="enter-page">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};

export default DashboardLayout;
