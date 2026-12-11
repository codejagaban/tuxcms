import { expect, test } from '@playwright/test';

const enquiry = (id, name, status) => ({
  id, name, type: 'contact', type_label: 'Contact', email: `${id}@example.com`,
  message: 'Hello', details: {}, delivery_status: status,
  spam_reason: status === 'spam' ? 'Sales pitch' : null, created_at: '2026-11-30T09:30:00Z',
});

test.beforeEach(async ({ page }) => {
  let stored = [enquiry(1, 'Real Person', 'sent'), enquiry(2, 'Bot One', 'spam'), enquiry(3, 'Bot Two', 'spam')];

  await page.addInitScript(() => localStorage.setItem('auth_token', 'editor-token'));
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;

    if (path.endsWith('/auth/me')) {
      return route.fulfill({ json: { data: { id: 1, name: 'Editor', email: 'editor@example.com', permissions: ['read inbox'] } } });
    }
    if (path.endsWith('/site/status')) return route.fulfill({ json: { data: { is_published: true } } });
    if (path.endsWith('/enquiries/held') && request.method() === 'DELETE') {
      const deleted = stored.filter((item) => item.delivery_status === 'spam').length;
      stored = stored.filter((item) => item.delivery_status !== 'spam');
      return route.fulfill({ json: { deleted, message: `Deleted ${deleted} held enquiries.` } });
    }
    if (path.endsWith('/enquiries/delete') && request.method() === 'POST') {
      const { ids } = request.postDataJSON();
      stored = stored.filter((item) => !ids.includes(item.id));
      return route.fulfill({ json: { deleted: ids.length, message: `Deleted ${ids.length} enquiries.` } });
    }
    const one = path.match(/\/enquiries\/(\d+)$/);
    if (one && request.method() === 'DELETE') {
      stored = stored.filter((item) => item.id !== Number(one[1]));
      return route.fulfill({ json: { message: 'Deleted.' } });
    }
    if (path.endsWith('/enquiries')) {
      const shown = url.searchParams.get('held') ? stored.filter((item) => item.delivery_status === 'spam') : stored;
      return route.fulfill({ json: {
        data: shown,
        meta: { current_page: 1, last_page: 1, total: shown.length, held: stored.filter((item) => item.delivery_status === 'spam').length, kinds: [] },
      } });
    }
    return route.fulfill({ status: 404, json: { message: 'Unhandled test request' } });
  });
});

const listItem = (page, name) => page.getByRole('listitem').filter({ hasText: name });

test('the first message is open, and another opens in the pane when picked', async ({ page }) => {
  await page.goto('/dashboard/enquiries');
  await expect(page.getByRole('region', { name: 'Message from Real Person' })).toBeVisible();

  await listItem(page, 'Bot One').getByRole('button').click();
  const pane = page.getByRole('region', { name: 'Message from Bot One' });
  await expect(pane).toContainText('Held as spam: Sales pitch');
  await expect(listItem(page, 'Bot One').getByRole('button')).toHaveAttribute('aria-current', 'true');
});

test('one message can be deleted after a confirm', async ({ page }) => {
  await page.goto('/dashboard/enquiries');
  await listItem(page, 'Bot One').getByRole('button').click();
  await page.getByRole('button', { name: 'Delete the enquiry from Bot One' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();

  await expect(listItem(page, 'Bot One')).toHaveCount(0);
  await expect(listItem(page, 'Real Person')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Held as spam (1)' })).toBeVisible();
});

test('everything held as spam can be deleted at once', async ({ page }) => {
  await page.goto('/dashboard/enquiries?held=1');
  await expect(listItem(page, 'Bot Two')).toBeVisible();

  await page.getByRole('button', { name: 'Delete all held' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Delete 2 held enquiries?');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete all' }).click();

  await expect(page.getByText('Nothing here yet')).toBeVisible();
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await expect(listItem(page, 'Real Person')).toBeVisible();
});

test('several ticked messages can be deleted together', async ({ page }) => {
  await page.goto('/dashboard/enquiries');
  await expect(listItem(page, 'Real Person')).toBeVisible();

  await page.getByRole('checkbox', { name: 'Select the enquiry from Bot One' }).check();
  await page.getByRole('checkbox', { name: 'Select the enquiry from Bot Two' }).check();
  await expect(page.getByText('2 selected')).toBeVisible();

  await page.getByRole('button', { name: 'Delete selected' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Delete 2 enquiries?');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();

  await expect(listItem(page, 'Bot One')).toHaveCount(0);
  await expect(listItem(page, 'Bot Two')).toHaveCount(0);
  await expect(listItem(page, 'Real Person')).toBeVisible();
  await expect(page.getByText('1 enquiry', { exact: true })).toBeVisible();
});

test('every message on the page can be ticked at once, and cleared', async ({ page }) => {
  await page.goto('/dashboard/enquiries');
  const all = page.getByRole('checkbox', { name: 'Select every enquiry on this page' });

  await all.check();
  await expect(page.getByText('3 selected')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Select the enquiry from Real Person' }).uncheck();
  await expect(page.getByText('2 selected')).toBeVisible();
  expect(await all.evaluate((box) => box.indeterminate)).toBe(true);

  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(page.getByText('3 enquiries', { exact: true })).toBeVisible();
  await expect(all).not.toBeChecked();
});
