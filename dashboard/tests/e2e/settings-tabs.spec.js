import { expect, test } from '@playwright/test';

// The Settings screen against a server that keeps what it is sent, with a
// theme that declares two groups of its own.
const serve = async (page, { reject = null } = {}) => {
  const stored = { site_name: 'ETO Logistics', footer_services_links: '[]' };
  const puts = [];

  await page.addInitScript(() => localStorage.setItem('auth_token', 'admin-token'));
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;

    if (path.endsWith('/auth/me')) return route.fulfill({ json: { data: { id: 1, name: 'Admin', email: 'owner@example.com', permissions: ['manage settings'] } } });
    if (path.endsWith('/site/status')) return route.fulfill({ json: { data: { is_published: true } } });
    if (path.endsWith('/theme-settings')) {
      return route.fulfill({
        json: {
          data: [
            { group: 'Menu and Footer', fields: [{ key: 'menu_button_label', label: 'Menu button label' }] },
            { group: 'Reviews', fields: [{ key: 'reviews_widget', label: 'Google review link' }] },
          ],
          email_always_hidden: false,
        },
      });
    }
    if (path.endsWith('/enquiry-kinds')) return route.fulfill({ json: { data: [] } });
    if (path.endsWith('/mail-settings')) return route.fulfill({ json: { data: { mailbox: null, server: { sends: false, host: null } } } });
    if (path.endsWith('/settings')) {
      if (request.method() === 'PUT') {
        const body = request.postDataJSON().settings;
        puts.push(body);
        if (reject && reject in body) {
          return route.fulfill({ status: 422, json: { message: 'Enter a full web address.', errors: { [`settings.${reject}`]: ['Enter a full web address.'] } } });
        }
        Object.assign(stored, body);
        return route.fulfill({ json: { data: stored, message: 'Settings updated successfully.' } });
      }
      return route.fulfill({ json: { data: Object.entries(stored).map(([key, value]) => ({ key, value, group: 'general' })) } });
    }
    return route.fulfill({ status: 404, json: { message: 'Unhandled test request' } });
  });

  return puts;
};

const tab = (page, name) => page.getByRole('tab', { name, exact: true });

test('each group sits under its tab, and the open tab is kept in the address', async ({ page }) => {
  await serve(page);
  await page.goto('/dashboard/settings');

  await expect(tab(page, 'General')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('heading', { name: 'Site details' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Search engines' })).toBeHidden();

  const expected = {
    'Search & social': ['Search engines', 'Social profiles'],
    'Contact details': ['Contact details'],
    'Email & forms': ['Email sending', 'Forms'],
    Theme: ['Footer directory', 'Menu and Footer', 'Reviews'],
    General: ['Site details', 'Legal pages'],
  };
  for (const [name, headings] of Object.entries(expected)) {
    await tab(page, name).click();
    await expect(tab(page, name)).toHaveAttribute('aria-selected', 'true');
    for (const heading of headings) await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
  }

  await tab(page, 'Theme').click();
  await expect(page).toHaveURL(/#theme$/);
  await page.reload();
  await expect(tab(page, 'Theme')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('heading', { name: 'Reviews' })).toBeVisible();

  // Arrow keys walk the row, opening each tab, and wrap round at the end.
  await tab(page, 'Theme').focus();
  await page.keyboard.press('ArrowRight');
  await expect(tab(page, 'General')).toHaveAttribute('aria-selected', 'true');
  await expect(tab(page, 'General')).toBeFocused();
});

test('a group saves only its own fields from whichever tab it is in', async ({ page }) => {
  const puts = await serve(page);
  await page.goto('/dashboard/settings');

  const saveIn = (heading) => page.getByRole('region', { name: heading, exact: true }).getByRole('button', { name: 'Save changes' });

  await page.getByLabel('Site name', { exact: true }).fill('ETO Logistics Ltd');
  await expect(page.getByRole('region', { name: 'Site details' })).toContainText('Unsaved changes');
  await saveIn('Site details').click();
  await expect(page.getByRole('region', { name: 'Site details' })).not.toContainText('Unsaved changes');
  expect(Object.keys(puts[0]).sort()).toEqual(['site_description', 'site_logo', 'site_name', 'site_tagline', 'site_url']);
  expect(puts[0].site_name).toBe('ETO Logistics Ltd');

  await tab(page, 'Search & social').click();
  await page.getByLabel('LinkedIn URL', { exact: true }).fill('https://linkedin.com/company/eto');
  await saveIn('Social profiles').click();
  await expect.poll(() => puts.length).toBe(2);
  expect(puts[1]).toMatchObject({ social_linkedin: 'https://linkedin.com/company/eto' });

  await tab(page, 'Contact details').click();
  await page.getByLabel('Contact phone', { exact: true }).fill('01234 567890');
  await saveIn('Contact details').click();
  await expect.poll(() => puts.length).toBe(3);
  expect(puts[2]).toMatchObject({ contact_phone: '01234 567890' });

  await tab(page, 'Email & forms').click();
  await page.getByLabel('Web3Forms access key', { exact: true }).fill('abc-123');
  await saveIn('Forms').click();
  await expect.poll(() => puts.length).toBe(4);
  expect(puts[3]).toMatchObject({ web3forms_access_key: 'abc-123' });

  await tab(page, 'Theme').click();
  await page.getByLabel('Menu button label', { exact: true }).fill('Get a quote');
  await saveIn('Menu and Footer').click();
  await expect.poll(() => puts.length).toBe(5);
  expect(puts[4]).toEqual({ menu_button_label: 'Get a quote' });
});

test('the contact email is hidden with a tick, saved as 1 or blank', async ({ page }) => {
  const puts = await serve(page);
  await page.goto('/dashboard/settings#contact');

  const hide = page.getByRole('checkbox', { name: 'Hide the contact email on the website' });
  await expect(hide).not.toBeChecked();
  await hide.check();
  await page.getByRole('region', { name: 'Contact details' }).getByRole('button', { name: 'Save changes' }).click();
  await expect.poll(() => puts.length).toBe(1);
  expect(puts[0].hide_contact_email).toBe('1');

  await hide.uncheck();
  await page.getByRole('region', { name: 'Contact details' }).getByRole('button', { name: 'Save changes' }).click();
  await expect.poll(() => puts.length).toBe(2);
  expect(puts[1].hide_contact_email).toBe('');
});

test('an edit in one tab survives a look at another', async ({ page }) => {
  await serve(page);
  await page.goto('/dashboard/settings#email');

  await page.getByLabel('Mailbox', { exact: true }).fill('info@example.com');
  await tab(page, 'General').click();
  await tab(page, 'Email & forms').click();
  await expect(page.getByLabel('Mailbox', { exact: true })).toHaveValue('info@example.com');
});

test('a field the server turns down is named beside it, in its tab', async ({ page }) => {
  await serve(page, { reject: 'site_url' });
  await page.goto('/dashboard/settings');

  await page.getByLabel('Site URL', { exact: true }).fill('example');
  await page.getByRole('region', { name: 'Site details' }).getByRole('button', { name: 'Save changes' }).click();

  const field = page.getByLabel('Site URL', { exact: true });
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#' + (await field.getAttribute('aria-describedby')))).toHaveText('Enter a full web address.');
});

test('on a phone the tabs scroll sideways and the page does not', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await serve(page);
  // An old #forms link lands on Email & forms, which now holds them.
  await page.goto('/dashboard/settings#forms');

  // Opened straight from the address, the tab is scrolled fully into view.
  await expect(tab(page, 'Email & forms')).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('heading', { name: 'Forms', exact: true })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('Find a setting goes straight to it, whichever tab holds it', async ({ page }) => {
  await serve(page);
  await page.goto('/dashboard/settings');

  const find = page.getByRole('combobox', { name: 'Find a setting' });
  const options = page.getByRole('option');

  // A card answers to everyday words for it, and comes before its fields.
  await find.fill('smtp');
  await expect(options).toHaveText(['Email sendingEmail & forms']);
  await options.first().click();
  await expect(tab(page, 'Email & forms')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('heading', { name: 'Email sending' })).toBeInViewport();
  await expect(find).toHaveValue('');

  // The keyboard alone: down to the second match, Enter, and the caret is in it.
  await find.fill('phone');
  await expect(options).toHaveCount(2);
  await find.press('ArrowDown');
  await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true');
  await find.press('Enter');
  await expect(tab(page, 'Contact details')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByLabel('Second phone', { exact: true })).toBeFocused();

  // A theme's own settings are found too.
  await find.fill('review link');
  await find.press('Enter');
  await expect(page.getByLabel('Google review link', { exact: true })).toBeFocused();

  // An edit made before searching is still there after it.
  await page.getByLabel('Google review link', { exact: true }).fill('https://g.page/r/eto');
  await find.fill('nothing like this');
  await expect(page.getByRole('status')).toContainText('No setting goes by that name');
  await find.press('Escape');
  await expect(find).toHaveValue('');
  await expect(page.getByLabel('Google review link', { exact: true })).toHaveValue('https://g.page/r/eto');
});
