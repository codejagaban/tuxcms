import { expect, test } from '@playwright/test';

const site = {
  id: 5, name: 'Horeb Limited', url: 'https://www.horeblimited.co.uk', error: null,
  status: { release: 'abc1234 2026-12-01', php: '8.3', laravel: '12.0' },
};

const serve = async (page) => {
  await page.addInitScript(() => localStorage.setItem('auth_token', 'owner-token'));
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { data: { id: 1, name: 'Owner', email: 'owner@example.com', permissions: [], manages_deployments: true } } });
    if (path.endsWith('/site/status')) return route.fulfill({ json: { data: { is_published: true } } });
    if (path.endsWith('/deployments') || path.endsWith('/deployments/check')) return route.fulfill({ json: { data: [site] } });
    if (path.includes('/deployments/5/people')) return route.fulfill({ json: { data: [], roles: [] } });
    return route.fulfill({ json: { data: [] } });
  });
};

test('a site opens its details in a side panel that Escape closes', async ({ page }) => {
  await serve(page);
  await page.goto('/dashboard/deployments');

  await page.getByRole('button', { name: /Horeb Limited: .*Open details/ }).click();
  const panel = page.getByRole('dialog', { name: 'Horeb Limited' });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('link', { name: /horeblimited\.co\.uk/ })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Open dashboard' })).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();

  await page.getByRole('button', { name: /Horeb Limited: .*Open details/ }).click();
  await page.getByRole('dialog', { name: 'Horeb Limited' }).getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('dialog', { name: 'Horeb Limited' })).toBeHidden();
});
