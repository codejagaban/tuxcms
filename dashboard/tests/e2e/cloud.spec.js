import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const me = (over = {}) => ({
  id: 1, name: 'Ada', email: 'ada@example.com', role: 'admin', email_verified_at: '2026-12-01T00:00:00Z',
  permissions: ['manage users', 'manage settings', 'publish site', 'read inbox'],
  cloud: true,
  site: { id: 7, name: 'Fieldwork Studio' },
  sites: [{ id: 7, name: 'Fieldwork Studio', role: 'admin' }, { id: 9, name: 'Harbour Notes', role: 'editor' }],
  ...over,
});

// Answers the dashboard's calls; `extra` handles the ones a test is about.
const api = async (page, user, extra = () => null, calls = []) => {
  if (user) await page.addInitScript(() => localStorage.setItem('auth_token', 'cloud-token'));
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace('/api/v1', '');
    calls.push(`${request.method()} ${path}`);
    const answer = extra(path, request, route);
    if (answer) return answer;
    if (path === '/auth/options') return route.fulfill({ json: { data: { cloud: true } } });
    if (path === '/auth/me') return route.fulfill(user ? { json: { data: user } } : { status: 401, json: {} });
    if (path === '/inbox/counts') return route.fulfill({ json: { data: {} } });
    return route.fulfill({ json: { data: [] } });
  });
};

test('the sign-in screen offers an account in the cloud, and signing up asks to confirm the email', async ({ page }) => {
  let sent;
  await api(page, null, (path, request, route) => {
    if (path === '/auth/register') {
      sent = request.postDataJSON();
      return route.fulfill({ status: 201, json: { token: 'new', data: me({ email_verified_at: null, site: null, sites: [] }) } });
    }
    return null;
  });
  await page.goto('/login');
  await page.getByRole('link', { name: 'Create an account' }).click();
  await expect(page.getByRole('heading', { name: 'Start a site.' })).toBeVisible();
  await page.getByLabel('Your name').fill('Ada');
  await page.getByLabel('Email').fill('ada@example.com');
  await page.getByLabel('Password', { exact: true }).fill('a-long-password');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Check your inbox.' })).toBeVisible();
  expect(sent).toMatchObject({ name: 'Ada', email: 'ada@example.com' });
});

test('a confirmed account with no site names one', async ({ page }) => {
  let made;
  await api(page, me({ site: null, sites: [] }), (path, request, route) => {
    if (path === '/sites') { made = request.postDataJSON(); return route.fulfill({ status: 201, json: { data: me() } }); }
    return null;
  });
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Name your site.' })).toBeVisible();
  await page.getByLabel('Site name').fill('Fieldwork Studio');
  await page.getByRole('button', { name: 'Make the site' }).click();
  await expect.poll(() => made).toEqual({ name: 'Fieldwork Studio' });
});

test('the switcher lists every site and moves to another', async ({ page }) => {
  const calls = [];
  let chosen;
  await api(page, me(), (path, request, route) => {
    if (path === '/auth/site') { chosen = request.postDataJSON(); return route.fulfill({ json: { data: me() } }); }
    return null;
  }, calls);
  await page.goto('/dashboard/pages');
  await expect(page.getByRole('button', { name: 'Publish' })).toHaveCount(0);
  await page.getByRole('button', { name: /Site: Fieldwork Studio/ }).click();
  await expect(page.getByRole('menuitemradio', { name: /Harbour Notes/ })).toBeVisible();
  await page.getByRole('menuitemradio', { name: /Harbour Notes/ }).click();
  await expect.poll(() => chosen).toEqual({ site_id: 9 });
  expect(calls).not.toContain('GET /site/status');
});

test('admins invite people, and see and withdraw who has not joined', async ({ page }) => {
  let invited;
  let withdrawn = false;
  await api(page, me(), (path, request, route) => {
    if (path === '/users') return route.fulfill({ json: { data: [{ id: 1, name: 'Ada', email: 'ada@example.com', role: 'admin' }], roles: [{ name: 'admin', description: 'Everything.' }, { name: 'editor', description: 'Writes and publishes.' }] } });
    if (path === '/site/invites' && request.method() === 'POST') { invited = request.postDataJSON(); return route.fulfill({ status: 201, json: { data: {} } }); }
    if (path === '/site/invites') return route.fulfill({ json: { data: withdrawn ? [] : [{ id: 3, email: 'grace@example.com', role: 'editor', expires_at: '2026-12-19T10:00:00Z' }] } });
    if (path === '/site/invites/3') { withdrawn = true; return route.fulfill({ status: 204 }); }
    return null;
  });
  await page.goto('/dashboard/users');
  await expect(page.getByText('grace@example.com')).toBeVisible();
  await expect(page.getByRole('button', { name: /Set a password for Ada/ })).toBeVisible();
  await page.getByRole('button', { name: 'Invite person' }).click();
  await page.getByRole('dialog').getByLabel('Email').fill('lin@example.com');
  await page.getByRole('button', { name: 'Send invitation' }).click();
  await expect.poll(() => invited).toEqual({ email: 'lin@example.com', role: 'editor' });
  await page.getByRole('button', { name: 'Withdraw the invitation to grace@example.com' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Withdraw' }).click();
  await expect(page.getByText('grace@example.com')).toHaveCount(0);
});

test('an admin exports the site, and deletes it only with its name typed', async ({ page }) => {
  let deleted;
  await api(page, me(), (path, request, route) => {
    if (path === '/settings') return route.fulfill({ json: { data: [] } });
    if (path === '/site/usage') return route.fulfill({ json: { data: { storage: { used: 52428800, limit: 1073741824 }, pages: { used: 12, limit: 200 }, posts: { used: 40, limit: 1000 } } } });
    if (path === '/site/export') return route.fulfill({ headers: { 'content-disposition': 'attachment; filename="fieldwork-studio-tuxcms-export-2026-12-12.json"' }, contentType: 'application/json', body: '{}' });
    if (path === '/site' && request.method() === 'DELETE') { deleted = request.postDataJSON(); return route.fulfill({ status: 204 }); }
    return null;
  });
  await page.goto('/dashboard/settings#site');
  await expect(page.getByRole('tab', { name: 'Theme' })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Site' }).click();
  await expect(page.getByText('50 MB')).toBeVisible();
  await expect(page.getByText('of 1.0 GB')).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download the export' }).click();
  expect((await download).suggestedFilename()).toBe('fieldwork-studio-tuxcms-export-2026-12-12.json');
  const remove = page.getByRole('button', { name: 'Delete Fieldwork Studio' });
  await expect(remove).toBeDisabled();
  await page.getByLabel(/to confirm/).fill('Fieldwork Studio');
  await remove.click();
  await expect.poll(() => deleted).toEqual({ name: 'Fieldwork Studio' });
});

test('an invitation leads a new person to sign up for it', async ({ page }) => {
  await api(page, null, (path, request, route) => {
    if (path === '/invites/tok123') return route.fulfill({ json: { data: { site: 'Fieldwork Studio', role: 'editor', email: 'lin@example.com', has_account: false } } });
    return null;
  });
  await page.goto('/invite#token=tok123');
  await expect(page.getByRole('heading', { name: 'Join Fieldwork Studio.' })).toBeVisible();
  await page.getByRole('link', { name: 'Create your account' }).click();
  await expect(page.getByRole('heading', { name: 'Join your team.' })).toBeVisible();
  await expect(page.getByLabel('Email')).toHaveValue('lin@example.com');
});

test('a suspended site says so and offers their other sites', async ({ page }) => {
  let chosen;
  await api(page, me({ site: { id: 7, name: 'Fieldwork Studio', suspended: true } }), (path, request, route) => {
    if (path === '/auth/site') { chosen = request.postDataJSON(); return route.fulfill({ json: { data: me() } }); }
    return null;
  });
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'This site is suspended.' })).toBeVisible();
  await page.getByRole('button', { name: 'Open Harbour Notes' }).click();
  await expect.poll(() => chosen).toEqual({ site_id: 9 });
});

// A site built elsewhere, as it shows a page to the editor: it loads the
// preview script, draws what the editor sends and marks what it draws.
const sitePage = (editor) => `<!doctype html><html><body style="margin:0">
<section data-tuxcms-section="10"><h1 data-tuxcms-field="10:title">Saved heading</h1><a href="/elsewhere">A link</a></section>
<section data-tuxcms-section="11" style="margin-top:3000px"><p data-tuxcms-field="11:data.items.1.name">Second item</p></section>
<script>
  window.TUXCMS_EDITOR_ORIGIN = ${JSON.stringify(editor)};
  window.addEventListener('tuxcms:page', (event) => {
    document.querySelector('h1').textContent = event.detail.sections[0].title;
  });
</script>
<script>${readFileSync(new URL('../../../public/tuxcms-preview.js', import.meta.url), 'utf8').replaceAll('</script', '<\\/script')}</script>
</body></html>`;

test('a cloud site is edited on its own page: it follows the panel, and a click on it opens the field', async ({ page, baseURL }) => {
  const record = {
    id: 1, title: 'Home', slug: 'home', path: '/', status: 'published', template: 'default', is_homepage: true, seo: {},
    sections: [
      { id: 10, key: null, type: 'intro', title: 'Saved heading', content: null, data: {}, order: 0, is_visible: true },
      { id: 11, key: null, type: 'offers', title: 'Offers', content: null, data: { items: [{ name: 'First item' }, { name: 'Second item' }] }, order: 1, is_visible: true },
    ],
  };
  const types = [
    { type: 'intro', source: 'site', label: 'Intro', blurb: '', fields: { title: { type: 'text', label: 'Heading' } }, defaults: { title: '', content: '', data: {} } },
    { type: 'offers', source: 'site', label: 'Offers', blurb: '', fields: { 'data.items': { type: 'list', label: 'Offer', item: { name: { type: 'text', label: 'Name' } } } }, defaults: { title: '', content: '', data: {} } },
  ];
  let asked;
  await page.route('https://site.example/**', (route) => route.fulfill({ contentType: 'text/html', body: sitePage(new URL(baseURL).origin) }));
  await api(page, me({ permissions: ['edit pages', 'publish site'], preview_sites: ['https://site.example'] }), (path, request, route) => {
    if (path === '/section-types') return route.fulfill({ json: { data: { theme: null, types } } });
    if (path === '/pages/1/preview-link') {
      asked = request.postDataJSON();
      return route.fulfill({ json: { data: { url: 'https://site.example/api/draft?path=%2F&token=signed' } } });
    }
    if (path === '/pages/1' && request.method() === 'GET') return route.fulfill({ json: { data: record } });
    if (path === '/pages/1') return route.fulfill({ json: { data: { ...record, ...request.postDataJSON() } } });
    return null;
  });

  await page.goto('/dashboard/pages/1/edit');
  const site = page.frameLocator('iframe[title="Home on site.example"]');
  await expect(site.getByRole('heading', { name: 'Saved heading' })).toBeVisible();
  expect(asked).toEqual({ site: 'https://site.example' });

  // A click on the page opens that field in the panel, and typing there shows on the page.
  await site.getByRole('heading').click();
  const heading = page.getByLabel('Heading');
  await expect(heading).toBeFocused();
  await heading.fill('Typed in the panel');
  await expect(site.getByRole('heading', { name: 'Typed in the panel' })).toBeVisible();

  // A link on the page goes nowhere, and something inside a list opens its item.
  await site.getByRole('link', { name: 'A link' }).click();
  await expect(site.getByRole('heading')).toBeVisible();
  await site.getByText('Second item').dispatchEvent('click');
  await expect(page.getByLabel('Name')).toHaveValue('Second item');
  await expect(page.getByLabel('Name')).toBeFocused();

  // Picking a section in the panel scrolls the page to it.
  await page.getByRole('tab', { name: 'Page' }).click();
  await page.getByRole('button', { name: /Saved heading|Typed in the panel/ }).first().click();
  await expect(site.getByRole('heading')).toBeInViewport();
});

test('a cloud site with no address saved says where to add it, and shows no made-up page', async ({ page }) => {
  await api(page, me({ permissions: ['edit pages'], preview_sites: [] }), (path, request, route) => {
    if (path === '/section-types') return route.fulfill({ json: { data: { theme: null, types: [] } } });
    if (path === '/pages/1') return route.fulfill({ json: { data: { id: 1, title: 'Home', slug: 'home', path: '/', status: 'draft', template: 'default', seo: {}, sections: [] } } });
    return null;
  });
  await page.goto('/dashboard/pages/1/edit');
  await expect(page.getByText("Add your site's address to see this page here.")).toBeVisible();
  await expect(page.locator('iframe')).toHaveCount(0);
});
