import { expect, test } from '@playwright/test';

test('a wrong email or password says so and keeps the form as it was', async ({ page }) => {
  let attempts = 0;
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/auth/login')) {
      attempts += 1;
      return route.fulfill({ status: 401, json: { message: 'The email or password is not correct.' } });
    }
    return route.fulfill({ status: 404, json: { message: 'Unhandled test request' } });
  });

  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill('editor@example.com');
  await page.getByLabel('Password', { exact: true }).fill('not-the-password');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page.getByText('The email or password is not correct.')).toBeVisible();
  expect(attempts).toBe(1);
  // No reload: the email typed is still there to correct the password.
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue('editor@example.com');
});
