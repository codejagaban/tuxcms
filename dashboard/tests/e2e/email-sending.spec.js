import { expect, test } from '@playwright/test';

// The Settings screen with a server that keeps the mailbox, as the real one does:
// the password goes in and never comes back out.
const serve = async (page, { permissions = ['manage settings'] } = {}) => {
  const state = { mailbox: null, server: { sends: false, host: null } };
  const calls = { saved: [], tests: 0 };

  await page.addInitScript(() => localStorage.setItem('auth_token', 'admin-token'));
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;

    if (path.endsWith('/auth/me')) return route.fulfill({ json: { data: { id: 1, name: 'Admin', email: 'owner@example.com', permissions } } });
    if (path.endsWith('/site/status')) return route.fulfill({ json: { data: { is_published: true } } });
    if (path.endsWith('/theme-settings')) return route.fulfill({ json: { data: [], email_always_hidden: false } });
    if (path.endsWith('/enquiry-kinds')) return route.fulfill({ json: { data: [] } });
    if (path.endsWith('/settings')) return route.fulfill({ json: { data: [] } });
    if (path.endsWith('/mail-settings/test')) {
      calls.tests += 1;
      return route.fulfill({ json: { message: 'Test email sent to owner@example.com.' } });
    }
    if (path.endsWith('/mail-settings')) {
      if (request.method() === 'PUT') {
        const body = request.postDataJSON();
        calls.saved.push(body);
        if (!body.password && !state.mailbox) {
          return route.fulfill({ status: 422, json: { message: 'Enter the mailbox password.', errors: { password: ['Enter the mailbox password.'] } } });
        }
        state.mailbox = { host: body.host, port: body.port, security: body.security, username: body.username, from_address: body.from_address || null, has_password: true };
        return route.fulfill({ json: { data: state, message: 'Email sending saved.' } });
      }
      if (request.method() === 'DELETE') {
        state.mailbox = null;
        return route.fulfill({ json: { data: state, message: 'The mailbox is removed.' } });
      }
      return route.fulfill({ json: { data: state } });
    }
    return route.fulfill({ status: 404, json: { message: 'Unhandled test request' } });
  });

  return calls;
};

test('an admin saves a Google mailbox, tests it, and the password is never shown again', async ({ page }) => {
  const calls = await serve(page);
  await page.goto('/dashboard/settings#contact');

  await expect(page.getByTestId('email-status')).toContainText('Not set up yet');
  // Google is the default, and fills in its own server.
  await expect(page.getByRole('combobox', { name: 'Email provider', exact: true })).toHaveText(/Google/);
  await expect(page.getByLabel('Mail server', { exact: true })).toHaveCount(0);

  await page.getByLabel('Mailbox', { exact: true }).fill('info@horeblimited.co.uk');
  await page.getByLabel('Password', { exact: true }).fill('abcd efgh ijkl mnop');
  await page.getByLabel('Confirm password', { exact: true }).fill('abcd efgh ijkl mnop');
  await page.getByRole('button', { name: 'Save', exact: true }).click();

  await expect(page.getByTestId('email-status')).toContainText('Sending from info@horeblimited.co.uk through smtp.gmail.com.');
  expect(calls.saved[0]).toMatchObject({ host: 'smtp.gmail.com', port: 587, security: 'starttls', username: 'info@horeblimited.co.uk' });
  // The box is emptied, and says a password is saved.
  await expect(page.getByLabel('Password', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('placeholder', 'Saved. Leave blank to keep it');

  await page.getByRole('button', { name: 'Send a test email to me' }).click();
  await expect(page.getByText('Test email sent to owner@example.com.')).toBeVisible();
  expect(calls.tests).toBe(1);
});

test('a mailbox with no password says so beside the box', async ({ page }) => {
  await serve(page);
  await page.goto('/dashboard/settings#contact');

  await page.getByLabel('Mailbox', { exact: true }).fill('info@example.com');
  await page.getByRole('button', { name: 'Save', exact: true }).click();

  const password = page.getByLabel('Password', { exact: true });
  await expect(password).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#' + (await password.getAttribute('aria-describedby')))).toHaveText('Enter the mailbox password.');
});

test('the password is typed twice, and the eye shows both', async ({ page }) => {
  const calls = await serve(page);
  await page.goto('/dashboard/settings#contact');

  await page.getByLabel('Mailbox', { exact: true }).fill('info@example.com');
  await page.getByLabel('Password', { exact: true }).fill('right-one');
  await page.getByLabel('Confirm password', { exact: true }).fill('wrong-one');
  await page.getByRole('button', { name: 'Save', exact: true }).click();

  const confirm = page.getByLabel('Confirm password', { exact: true });
  await expect(confirm).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#' + (await confirm.getAttribute('aria-describedby')))).toHaveText('The two passwords do not match.');
  expect(calls.saved).toHaveLength(0);

  await page.getByRole('button', { name: 'Show the password' }).click();
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text');
  await expect(confirm).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Hide the password' }).click();
  await expect(confirm).toHaveAttribute('type', 'password');

  await confirm.fill('right-one');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => calls.saved.length).toBe(1);
  await expect(confirm).toHaveValue('');
});

test('another provider asks for its server, and a saved mailbox can be removed', async ({ page }) => {
  const calls = await serve(page);
  await page.goto('/dashboard/settings#contact');

  await page.getByRole('combobox', { name: 'Email provider', exact: true }).click();
  await page.getByRole('option', { name: 'Other' }).click();
  await page.getByLabel('Mail server', { exact: true }).fill('mail.example.net');
  await page.getByLabel('Port', { exact: true }).fill('465');
  await page.getByRole('combobox', { name: 'Security', exact: true }).click();
  await page.getByRole('option', { name: 'SSL', exact: true }).click();
  await page.getByLabel('Mailbox', { exact: true }).fill('website@example.net');
  await page.getByLabel('Password', { exact: true }).fill('secret');
  await page.getByLabel('Confirm password', { exact: true }).fill('secret');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  expect(calls.saved[0]).toMatchObject({ host: 'mail.example.net', port: 465, security: 'ssl' });

  // The saved message sits over the Remove button until it goes.
  await expect(page.locator('[data-slot="toast"]')).toHaveCount(0, { timeout: 10000 });
  await page.getByRole('button', { name: 'Remove' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByTestId('email-status')).toContainText('Not set up yet');
});

test('people who cannot manage settings never see it', async ({ page }) => {
  await serve(page, { permissions: ['edit pages'] });
  await page.goto('/dashboard/settings#contact');

  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await expect(page.getByText('Email sending')).toHaveCount(0);
});
