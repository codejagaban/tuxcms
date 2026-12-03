import { expect, test } from '@playwright/test';

// The Users screen with one other person, against a server that keeps what
// it is sent.
const serve = async (page) => {
  const updates = [];
  await page.addInitScript(() => localStorage.setItem('auth_token', 'admin-token'));
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const sam = { id: 2, name: 'Sam', email: 'sam@example.com', role: 'editor' };

    if (path.endsWith('/auth/me')) return route.fulfill({ json: { data: { id: 1, name: 'Admin', email: 'owner@example.com', permissions: ['manage users'] } } });
    if (path.endsWith('/site/status')) return route.fulfill({ json: { data: { is_published: true } } });
    if (path.endsWith('/users/2') && request.method() === 'PUT') {
      updates.push(request.postDataJSON());
      return route.fulfill({ json: { data: sam } });
    }
    if (path.endsWith('/users')) return route.fulfill({ json: { data: [sam], roles: [{ name: 'admin' }, { name: 'editor' }] } });
    return route.fulfill({ status: 404, json: { message: 'Unhandled test request' } });
  });
  return updates;
};

test('a new password is typed twice, and a slip is caught before it is sent', async ({ page }) => {
  const updates = await serve(page);
  await page.goto('/dashboard/users');

  await page.getByRole('button', { name: 'Set a password for Sam' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('New password', { exact: true }).fill('first-try-123');
  await dialog.getByLabel('Confirm new password', { exact: true }).fill('first-try-124');
  await dialog.getByRole('button', { name: 'Set password' }).click();

  await expect(dialog.getByText('The two passwords do not match.')).toBeVisible();
  await expect(dialog.getByLabel('Confirm new password', { exact: true })).toHaveAttribute('aria-invalid', 'true');
  expect(updates).toHaveLength(0);

  // The eye shows both boxes.
  await dialog.getByRole('button', { name: 'Show the password' }).click();
  await expect(dialog.getByLabel('Confirm new password', { exact: true })).toHaveAttribute('type', 'text');

  await dialog.getByLabel('Confirm new password', { exact: true }).fill('first-try-123');
  await expect(dialog.getByText('The two passwords do not match.')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Set password' }).click();
  await expect.poll(() => updates.length).toBe(1);
  expect(updates[0]).toEqual({ password: 'first-try-123' });
});

test('a generated password fills both boxes', async ({ page }) => {
  const updates = await serve(page);
  await page.goto('/dashboard/users');

  await page.getByRole('button', { name: 'Set a password for Sam' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Generate a strong one' }).click();
  const made = await dialog.getByLabel('New password', { exact: true }).inputValue();
  expect(made).toHaveLength(20);
  await expect(dialog.getByLabel('Confirm new password', { exact: true })).toHaveValue(made);

  await dialog.getByRole('button', { name: 'Set password' }).click();
  await expect.poll(() => updates.length).toBe(1);
  expect(updates[0]).toEqual({ password: made });
});
