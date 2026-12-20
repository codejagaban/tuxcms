import { useEffect, useMemo, useState } from 'react';
import IconTile from './ui/IconTile';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CaretRight, IconDeployments, IconDrafts, IconEnquiries, IconUpdate, IconUsers } from '../lib/icons';
import { deploymentAPI } from '../lib/api';
import Count from './Count';
import { Card } from '@/components/shadcn/card';
import { Skeleton } from '@/components/shadcn/skeleton';

const host = (url) => (url || '').replace(/^https?:\/\//, '');
const label = (role) => role.charAt(0).toUpperCase() + role.slice(1);
const commitOf = (release) => (release || '').split(' ')[0];
const updating = (update) => ['queued', 'running'].includes(update?.status);

const ago = (iso) => {
  if (!iso) return null;
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 60) return minutes < 1 ? 'just now' : `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days < 14 ? `${days} ${days === 1 ? 'day' : 'days'} ago` : new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};

// A site's state in a word, and its tone.
const condition = (site) => {
  if (site.error) return { word: 'Can’t reach', tone: 'text-[var(--color-danger)]' };
  if (updating(site.status?.update)) return { word: 'Updating', tone: 'text-[var(--color-blue-ink)]' };
  if (site.behind) return { word: 'Update available', tone: 'text-[var(--color-warn-ink)]' };
  return { word: 'Online', tone: 'text-[var(--color-success-ink)]' };
};

// Like Deployments: opening the page asks the sites again only after a day.
const STALE_MS = 24 * 60 * 60 * 1000;

/**
 * For the control panel's overall admin: everything they run at a glance.
 * Every website (this panel included) with its state and figures, and
 * everyone who signs in to any of them. Figures come from each site's last
 * check; ones over a day old are fetched afresh as the page opens.
 */
export default function FleetOverview({ firstName }) {
  const [data, setData] = useState(null);
  const [people, setPeople] = useState([]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [list, everyone] = await Promise.all([deploymentAPI.list(), deploymentAPI.everyone()]);
        if (!active) return;
        setData(list.data);
        setPeople(everyone.data.data || []);
        const stale = (list.data.data || []).some((site) => !site.checked_at || Date.now() - new Date(site.checked_at).getTime() > STALE_MS);
        if (stale) {
          const fresh = await deploymentAPI.checkAll();
          if (active) setData((current) => ({ ...current, data: fresh.data.data || [] }));
        }
      } catch {
        if (active) setData((current) => current || { data: [], panel: null, failed: true });
      }
    };
    load();
    return () => { active = false; };
  }, []);

  // This panel, then every site it manages, in one list.
  const sites = useMemo(() => {
    if (!data) return [];
    const panel = data.panel || {};
    const own = panel.status ? [{
      id: null,
      name: panel.status.name,
      url: panel.status.url,
      status: panel.status,
      behind: panel.latest ? commitOf(panel.release) !== panel.latest.commit : null,
      error: null,
      self: true,
    }] : [];
    return [...own, ...(data.data || [])];
  }, [data]);

  if (!data) {
    return (
      <div className="space-y-4">
        <div className="space-y-2"><Skeleton className="h-3.5 w-32" /><Skeleton className="h-6 w-44" /></div>
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  const online = sites.filter((site) => !site.error).length;
  const behind = sites.filter((site) => site.behind).length;
  const unpublished = sites.filter((site) => site.status?.unpublished_changes).length;
  const enquiries = sites.reduce((sum, site) => sum + (site.status?.enquiries_this_month || 0), 0);
  const roles = people.reduce((count, person) => ({ ...count, [person.role]: (count[person.role] || 0) + 1 }), {});
  const newest = [...people].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 6);
  const siteName = (id) => sites.find((site) => (site.id ?? null) === (id ?? null))?.name;

  const metrics = [
    { label: 'Websites', value: sites.length, note: online === sites.length ? 'all online' : `${online} online`, icon: IconDeployments, tone: 'var(--color-blue)' },
    { label: 'People', value: people.length, note: 'across every site', icon: IconUsers, tone: 'var(--color-success)' },
    { label: 'Enquiries', value: enquiries, note: 'in the last 30 days', icon: IconEnquiries, tone: 'var(--color-rose)' },
    { label: 'Updates', value: behind, note: behind ? 'waiting' : 'all up to date', warn: behind > 0, icon: IconUpdate, tone: 'var(--color-blue)' },
    { label: 'Unpublished', value: unpublished, note: unpublished === 1 ? 'site with changes' : 'sites with changes', warn: unpublished > 0, icon: IconDrafts, tone: 'var(--color-amber)' },
  ];

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-1 text-sm text-[var(--color-muted)]">Good to see you{firstName ? `, ${firstName}` : ''}.</p>
          <h2 className="page-heading">Your websites</h2>
        </div>
        <Link to="/dashboard/deployments" className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-blue-ink)] hover:underline">
          Deployments <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </section>

      <section aria-label="Across your websites" className="work-surface grid grid-cols-2 overflow-hidden sm:grid-cols-3 lg:grid-cols-5">
        {metrics.map(({ label: name, value, note, warn, icon: Icon, tone }, index) => (
          <div key={name} className={`px-4 py-4 sm:px-5 ${index > 0 ? 'border-l border-[var(--color-rule-2)]' : ''} ${index > 1 ? 'border-t border-[var(--color-rule-2)] sm:border-t-0' : ''}`}>
            <p className="flex items-center gap-2 text-xs font-medium text-[var(--color-muted)]">
              <IconTile icon={Icon} tone={tone} size="sm" />
              {name}
            </p>
            <p className="mt-2 flex items-baseline gap-2">
              <span className={`tabular-nums text-3xl font-semibold tracking-[-0.04em] ${warn ? 'text-[var(--color-warn-ink)]' : ''}`}><Count value={value} /></span>
              <span className="text-xs text-[var(--color-muted)]">{note}</span>
            </p>
          </div>
        ))}
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <section>
          <h3 className="mb-3 text-[1.125rem] font-semibold tracking-[-0.02em]">Websites</h3>
          <Card className="overflow-hidden">
            <ul className="divide-y divide-[var(--color-rule-2)]">
              {sites.map((site) => {
                const { word, tone } = condition(site);
                const s = site.status || {};
                const row = (
                  <>
                    <span className="flex min-w-0 items-baseline gap-2">
                      <span className="max-w-full shrink-0 truncate text-sm font-semibold text-[var(--color-ink)]">
                        {site.name}{site.self && <span className="font-normal text-[var(--color-muted)]"> (this panel)</span>}
                      </span>
                      <span className="hidden min-w-0 truncate text-xs text-[var(--color-muted)] lg:block">{host(site.url)}</span>
                    </span>
                    <span className={`whitespace-nowrap text-sm font-medium ${tone}`}>{word}</span>
                    <span className="hidden whitespace-nowrap text-sm tabular-nums text-[var(--color-ink-2)] md:block" title={`${s.people ?? 0} ${s.people === 1 ? 'person' : 'people'}`}>
                      {s.pages ?? '—'} pages
                    </span>
                    <span className="hidden whitespace-nowrap text-sm tabular-nums text-[var(--color-ink-2)] md:block" title="In the last 30 days">
                      {s.enquiries_this_month ?? 0} {s.enquiries_this_month === 1 ? 'enquiry' : 'enquiries'}
                    </span>
                    <span
                      className={`hidden whitespace-nowrap text-sm sm:block ${s.unpublished_changes ? 'text-[var(--color-warn-ink)]' : 'text-[var(--color-ink-2)]'}`}
                      title={s.last_published_at ? `Published ${ago(s.last_published_at)}` : undefined}
                    >
                      {s.unpublished_changes ? 'Changes not yet live' : s.last_published_at ? `Published ${ago(s.last_published_at)}` : 'Never published'}
                    </span>
                    <CaretRight className="hidden h-4 w-4 text-[var(--color-muted)] sm:block" />
                  </>
                );
                const layout = 'grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 px-5 py-2.5 text-left sm:grid-cols-[minmax(0,1fr)_7.5rem_10rem_1rem] md:grid-cols-[minmax(0,1fr)_7.5rem_5rem_6.5rem_10rem_1rem] transition-colors duration-150 hover:bg-[var(--color-paper-2)]';
                return (
                  <li key={site.id ?? 'panel'}>
                    {site.self
                      ? <Link to="/dashboard/pages" className={layout}>{row}</Link>
                      : <Link to={`/dashboard/deployments?site=${site.id}`} className={layout}>{row}</Link>}
                  </li>
                );
              })}
            </ul>
          </Card>
        </section>

        <section>
          <div className="mb-3 flex items-end justify-between gap-4">
            <h3 className="text-[1.125rem] font-semibold tracking-[-0.02em]">People</h3>
            <Link to="/dashboard/users" className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-blue-ink)] hover:underline">
              View all <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <Card className="overflow-hidden">
            <p className="border-b border-[var(--color-rule-2)] px-5 py-2.5 text-sm text-[var(--color-ink-2)]">
              {['admin', 'editor', 'author', 'viewer'].filter((role) => roles[role]).map((role) => `${roles[role]} ${roles[role] === 1 ? label(role).toLowerCase() : `${label(role).toLowerCase()}s`}`).join(', ') || 'Nobody yet'}
            </p>
            <ul className="divide-y divide-[var(--color-rule-2)]">
              {newest.map((person) => (
                <li key={`${person.site_id ?? 'panel'}:${person.id}`} className="flex items-baseline justify-between gap-4 px-5 py-2.5">
                  <span className="flex min-w-0 items-baseline gap-2">
                    <span className="shrink-0 text-sm font-medium text-[var(--color-ink)]">{person.name}</span>
                    <span className="truncate text-xs text-[var(--color-muted)]">{person.email}</span>
                  </span>
                  <span className="max-w-[55%] shrink-0 truncate text-right text-xs text-[var(--color-muted)]">
                    <span className="text-[var(--color-ink-2)]">{label(person.role)}</span>, {siteName(person.site_id)}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      </div>
    </div>
  );
}
