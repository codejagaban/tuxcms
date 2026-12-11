import { expect, test } from '@playwright/test';

const held = (siteId, kind, id, name, message, at) => ({
  site_id: siteId, kind, id, name, email: `${id}@example.com`, about: kind === 'enquiry' ? 'Enquiry' : 'Application: Care Assistant',
  message, details: {}, spam_reason: 'Sent without opening the form page', created_at: at,
});

const serve = async (page) => {
  let items = [
    held(5, 'enquiry', 7, 'Robertinpum', 'Sawubona, bengifuna ukwazi intengo yakho.', '2026-12-02T10:00:00Z'),
    held(5, 'enquiry', 8, 'Mostafa Toto', 'I own IVEConsulting.com, available for purchase.', '2026-12-01T10:00:00Z'),
    held(null, 'enquiry', 3, 'SEO Growth Team', 'We help businesses rank higher.', '2026-11-30T10:00:00Z'),
    held(6, 'application', 2, 'Bot Applicant', 'Hire me.', '2026-11-29T10:00:00Z'),
  ];
  const calls = { deleted: [], all: [], released: [] };
  const sites = () => [
    { id: null, name: 'TuxCMS', url: 'https://tuxcms.com', total: items.filter((item) => item.site_id === null).length, error: null },
    { id: 5, name: 'Horeb Limited', url: 'https://www.horeblimited.co.uk', total: items.filter((item) => item.site_id === 5).length, error: null },
    { id: 6, name: 'Fine Flow', url: 'https://fineflowcare.co.uk', total: items.filter((item) => item.site_id === 6).length, error: null },
    { id: 9, name: 'ETO Logistics', url: 'https://www.etologistic.co.uk', total: 0, error: 'Could not reach the site.' },
  ];

  await page.addInitScript(() => localStorage.setItem('auth_token', 'owner-token'));
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { data: { id: 1, name: 'Owner', email: 'owner@example.com', permissions: [], manages_deployments: true } } });
    if (path.endsWith('/site/status')) return route.fulfill({ json: { data: { is_published: true } } });
    if (path.endsWith('/deployments/spam/delete')) {
      const chosen = request.postDataJSON().items;
      calls.deleted.push(chosen);
      items = items.filter((item) => !chosen.some((c) => c.site_id === item.site_id && c.kind === item.kind && c.id === item.id));
      return route.fulfill({ json: { deleted: chosen.length, failed: [], message: `Deleted ${chosen.length} held messages.` } });
    }
    if (path.endsWith('/deployments/spam/delete-all')) {
      calls.all.push(request.postDataJSON());
      const count = items.length;
      items = [];
      return route.fulfill({ json: { deleted: count, failed: [], message: `Deleted ${count} held messages.` } });
    }
    if (path.endsWith('/deployments/spam/release')) {
      const body = request.postDataJSON();
      calls.released.push(body);
      items = items.filter((item) => !(item.site_id === body.site_id && item.kind === body.kind && item.id === body.id));
      return route.fulfill({ json: { delivery_status: 'sent', message: 'Sent to the inbox.' } });
    }
    if (path.endsWith('/deployments/spam')) return route.fulfill({ json: { data: items, sites: sites() } });
    return route.fulfill({ status: 404, json: { message: 'Unhandled test request' } });
  });
  return calls;
};

const listItem = (page, name) => page.getByRole('listitem').filter({ hasText: name });

test('the owner sees every site’s held spam in one place, with the site each came from', async ({ page }) => {
  await serve(page);
  await page.goto('/dashboard/spam');

  await expect(page.getByRole('link', { name: 'Spam' })).toBeVisible();
  await expect(listItem(page, 'Robertinpum')).toContainText('Horeb Limited');
  await expect(listItem(page, 'SEO Growth Team')).toContainText('TuxCMS');
  await expect(page.getByRole('button', { name: 'All sites (4)' })).toBeVisible();
  await expect(page.getByText('Could not reach ETO Logistics')).toBeVisible();

  const pane = page.getByRole('region', { name: 'Message from Robertinpum' });
  await expect(pane).toContainText('held on Horeb Limited');
  await expect(pane).toContainText('Held as spam: Sent without opening the form page.');

  await page.getByRole('button', { name: 'Horeb Limited (2)' }).click();
  await expect(listItem(page, 'SEO Growth Team')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Delete all held here' })).toBeVisible();
});

test('ticked messages are deleted on the sites they belong to', async ({ page }) => {
  const calls = await serve(page);
  await page.goto('/dashboard/spam');

  await page.getByRole('checkbox', { name: 'Select the message from Robertinpum' }).check();
  await page.getByRole('checkbox', { name: 'Select the message from SEO Growth Team' }).check();
  await page.getByRole('button', { name: 'Delete selected' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Delete 2 held messages?');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();

  await expect(listItem(page, 'Robertinpum')).toHaveCount(0);
  expect(calls.deleted[0]).toEqual([{ site_id: 5, kind: 'enquiry', id: 7 }, { site_id: null, kind: 'enquiry', id: 3 }]);
  await expect(page.getByRole('button', { name: 'All sites (2)' })).toBeVisible();
});

test('everything held can go at once, on every site', async ({ page }) => {
  const calls = await serve(page);
  await page.goto('/dashboard/spam');

  await page.getByRole('button', { name: 'Delete all, every site' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Delete all 4 held messages on every site?');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete all' }).click();

  await expect(page.getByText('Every site is clear.')).toBeVisible();
  expect(calls.all[0]).toEqual({ everywhere: true });
});

test('a real message caught by mistake is sent on to its site', async ({ page }) => {
  const calls = await serve(page);
  await page.goto('/dashboard/spam');

  await listItem(page, 'Bot Applicant').getByRole('button').click();
  await page.getByRole('region', { name: 'Message from Bot Applicant' }).getByRole('button', { name: 'Not spam, send it' }).click();

  await expect(page.getByText('Sent to the inbox.')).toBeVisible();
  expect(calls.released[0]).toEqual({ site_id: 6, kind: 'application', id: 2 });
  await expect(listItem(page, 'Bot Applicant')).toHaveCount(0);
});
