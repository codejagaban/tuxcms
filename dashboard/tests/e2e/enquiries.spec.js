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

test('one message can be deleted after a confirm', async ({ page }) => {
  await page.goto('/dashboard/enquiries');
  await expect(page.getByText('Bot One')).toBeVisible();

  // Each message opens like an accordion to read it in full, and its own actions.
  await expect(page.getByRole('button', { name: 'Delete the enquiry from Bot One' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Show the message from Bot One' }).click();
  await expect(page.locator('#enquiry-2')).toContainText('Sales pitch');
  await page.getByRole('button', { name: 'Delete the enquiry from Bot One' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();

  await expect(page.getByText('Bot One')).toHaveCount(0);
  await expect(page.getByText('Real Person')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Held as spam (1)' })).toBeVisible();
});

test('everything held as spam can be deleted at once', async ({ page }) => {
  await page.goto('/dashboard/enquiries?held=1');
  await expect(page.getByText('Bot Two')).toBeVisible();

  await page.getByRole('button', { name: 'Delete all held' }).click();
  await expect(page.getByRole('dialog')).toContainText('Delete 2 held enquiries?');
  await page.getByRole('dialog').getByRole('button', { name: 'Delete all' }).click();

  await expect(page.getByText('Nothing here yet')).toBeVisible();
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await expect(page.getByText('Real Person')).toBeVisible();
});

test('several ticked messages can be deleted together', async ({ page }) => {
  await page.goto('/dashboard/enquiries');
  await expect(page.getByText('Real Person')).toBeVisible();

  await page.getByRole('checkbox', { name: 'Select the enquiry from Bot One' }).check();
  await page.getByRole('checkbox', { name: 'Select the enquiry from Bot Two' }).check();
  await expect(page.getByText('2 selected')).toBeVisible();

  await page.getByRole('button', { name: 'Delete selected' }).click();
  await expect(page.getByRole('dialog')).toContainText('Delete 2 enquiries?');
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();

  await expect(page.getByText('Bot One')).toHaveCount(0);
  await expect(page.getByText('Bot Two')).toHaveCount(0);
  await expect(page.getByText('Real Person')).toBeVisible();
  await expect(page.getByText('1 enquiry received')).toBeVisible();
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
  await expect(page.getByText('3 enquiries received')).toBeVisible();
  await expect(all).not.toBeChecked();
});
