import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// The built-in section types, as the server describes them.
const BASE_TYPES = Object.entries(JSON.parse(readFileSync(new URL('../../../resources/sections/base.json', import.meta.url), 'utf8')))
  .map(([type, definition]) => ({ type, source: 'base', ...definition }));

// A type a theme declares in its theme.json, as the server passes it on for
// a page that theme draws.
const THEME_TYPES = {
  schematest: [{
    type: 'offers',
    source: 'theme',
    label: 'Offers',
    blurb: 'Priced offers with what each includes.',
    fields: {
      title: { type: 'text', label: 'Heading' },
      'data.items': {
        type: 'list',
        label: 'Offer',
        item: {
          name: { type: 'text', label: 'Name', required: true },
          price: { type: 'text', label: 'Price', required: true },
          features: { type: 'list', label: 'Included', item: 'text' },
          url: { type: 'url', label: 'Booking link' },
        },
      },
    },
    defaults: { title: 'Offers', content: '', data: { items: [] } },
  }, {
    // A list whose items hold a list of their own, as a page of links does.
    type: 'link_groups',
    source: 'theme',
    label: 'Link groups',
    blurb: 'Groups of links.',
    fields: {
      'data.groups': {
        type: 'list',
        label: 'Group',
        item: {
          title: { type: 'text', label: 'Title' },
          links: {
            type: 'list',
            label: 'Links',
            item: {
              label: { type: 'text', label: 'Label' },
              href: { type: 'url', label: 'Link' },
              image: { type: 'image', label: 'Picture' },
            },
          },
        },
      },
    },
    defaults: { title: 'Links', content: '', data: { groups: [] } },
  }],
};

const pageRecord = (id, title, slug, isHomepage = false) => ({
  id,
  title,
  slug,
  path: isHomepage ? '/' : `/${slug}`,
  status: 'published',
  template: 'shopfront',
  is_homepage: isHomepage,
  show_in_nav: true,
  nav_label: title,
  excerpt: '',
  content: '',
  seo: {},
  sections: [{
    id: id * 10,
    key: 'hero',
    type: 'hero',
    title: `${title} heading`,
    content: `${title} supporting text`,
    data: { image: '/old.jpg', image_alt: 'Old image' },
    order: 0,
    is_visible: true,
  }],
});

// A page whose two sections carry the same heading. Its preview is marked
// up, so the editor must tell them apart by section, not by their words.
const twinRecord = () => ({
  ...pageRecord(3, 'Twins', 'twins'),
  twins: true,
  // The second section has no data yet, which the server sends as [].
  sections: [31, 32].map((id, order) => ({
    id, key: `text-${order}`, type: 'text', title: 'Same heading', content: '', data: order ? [] : {}, order, is_visible: true,
  })),
});

// The page as the editor's preview endpoint renders it, with field markers
// as a marked-up theme writes them. The twins page shows its sections in the
// opposite order to the list, so anything pairing headings by their words
// would pair each with the wrong section.
const previewBody = (record) => {
  if (record.template === 'schematest') {
    return `<!doctype html><html data-tuxcms-preview><head></head><body><main>${record.sections
      .map((section) => `<section data-tuxcms-section="${section.id}"><h2 data-tuxcms-field="${section.id}:title">${section.title}</h2>${(section.data.items || [])
        .map((item, index) => `<article><h3 data-tuxcms-field="${section.id}:data.items.${index}.name">${item.name}</h3><p data-tuxcms-field="${section.id}:data.items.${index}.price">${item.price}</p></article>`)
        .join('')}</section>`)
      .join('')}</main></body></html>`;
  }
  // Wrapped as some themes write a page: each section inside an element with
  // display: contents (no box of its own), under a sticky 82px menu that the
  // page keeps clear with scroll-padding-top.
  if (record.wrapped) {
    return `<!doctype html><html data-tuxcms-preview style="scroll-padding-top: 82px"><head></head><body style="margin:0"><nav style="position:sticky;top:0;height:82px;background:#fff">Menu</nav><main>${[...record.sections].reverse()
      .map((section) => `<div style="display: contents" data-tuxcms-section="${section.id}"><section class="drawn" style="min-height: 1400px"><h2 data-tuxcms-field="${section.id}:title">${section.title}</h2><p data-tuxcms-field="${section.id}:data.note">${section.data.note ?? 'A note'}</p></section></div>`)
      .join('')}</main></body></html>`;
  }
  if (record.twins) {
    return `<!doctype html><html data-tuxcms-preview><head></head><body><main>${[...record.sections].reverse()
      .map((section) => `<section data-tuxcms-section="${section.id}" style="min-height: 1400px"><h2 data-tuxcms-field="${section.id}:title">${section.title}</h2><p data-tuxcms-field="${section.id}:data.note">${section.data.note ?? 'A note'}</p></section>`)
      .join('')}</main></body></html>`;
  }
  // The heading is split a letter at a time, as an animated theme leaves it,
  // with the hidden copy for screen readers beside it.
  const section = record.sections[0];
  const id = section.id;
  return `<!doctype html><html data-tuxcms-preview><head></head><body><nav><a href="/">Home</a><a href="/about/">About</a><a href="#">Top</a><a href="#later">Jump</a><a href="https://example.com/">Elsewhere</a></nav><main><section data-tuxcms-section="${id}"><h1><span class="visually-hidden">${section.title}</span><span data-splitting="chars" aria-hidden="true" data-tuxcms-field="${id}:title">${[...section.title].map((letter) => `<span class="char">${letter}</span>`).join('')}</span></h1><p data-tuxcms-field="${id}:content">${section.content}</p><img src="${section.data.image}" alt="${section.data.image_alt}" data-tuxcms-image="${id}:data.image"></section><div id="later" style="margin-top: 3000px">Later</div></main></body></html>`;
};

async function mockEditor(page) {
  const records = {
    1: pageRecord(1, 'Home', 'home', true),
    2: pageRecord(2, 'About', 'about'),
    3: twinRecord(),
    6: { ...twinRecord(), ...pageRecord(6, 'Wrapped', 'wrapped'), twins: false, wrapped: true, sections: twinRecord().sections },
    4: { ...pageRecord(4, 'Prices', 'prices'), template: 'schematest', sections: [] },
    5: (() => {
      const record = pageRecord(5, 'Services', 'services');
      record.sections[0].title = 'Business Plan Development & Review for Lenders and Investors';
      return record;
    })(),
  };
  const saves = [];

  await page.addInitScript(() => {
    localStorage.setItem('auth_token', 'editor-token');
  });

  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;

    if (path.endsWith('/section-types') && request.method() === 'GET') {
      const template = url.searchParams.get('template');
      return route.fulfill({ json: { data: { theme: template, types: [...BASE_TYPES, ...(THEME_TYPES[template] || [])] } } });
    }
    if (path.endsWith('/auth/me')) {
      // An editor: may edit and publish pages, as the roles give them.
      return route.fulfill({ json: { data: { id: 1, name: 'Editor', email: 'editor@example.com', role: 'editor', permissions: ['edit pages', 'edit blog', 'manage jobs', 'read inbox', 'manage media', 'publish site'] } } });
    }
    if (path.endsWith('/pages') && request.method() === 'GET') {
      return route.fulfill({ json: { data: Object.values(records) } });
    }
    if (path.endsWith('/pages/1/revisions') && request.method() === 'GET') {
      return route.fulfill({ json: { data: [{
        id: 1,
        created_at: '2026-09-16T09:30:00Z',
        author: 'Editor',
        snapshot: { ...records[1], title: 'Earlier Home', sections: [{ ...records[1].sections[0], title: 'Earlier heading' }] },
      }] } });
    }
    const previewMatch = path.match(/\/pages\/(\d+)\/preview$/);
    if (previewMatch && request.method() === 'GET') {
      return route.fulfill({ contentType: 'text/html', body: previewBody(records[previewMatch[1]]) });
    }
    const pageMatch = path.match(/\/pages\/(\d+)$/);
    if (pageMatch && request.method() === 'GET') {
      return route.fulfill({ json: { data: records[pageMatch[1]] } });
    }
    if (pageMatch && request.method() === 'PUT') {
      const payload = request.postDataJSON();
      const id = Number(pageMatch[1]);
      records[id] = {
        ...records[id],
        ...payload,
        // A new section gets an id no other section on the page already has.
        sections: payload.sections.map((section, index) => ({ ...section, id: section.id || id * 100 + index })),
      };
      saves.push(payload);
      return route.fulfill({ json: { data: records[id] } });
    }
    if (path.endsWith('/site/publish') && request.method() === 'POST') {
      return route.fulfill({ json: { message: 'Published' } });
    }
    if (path.endsWith('/media') && request.method() === 'GET') {
      return route.fulfill({ json: { data: [{ id: 9, url: '/library.jpg', file_name: 'Library image', mime_type: 'image/jpeg', custom_properties: { alt_text: 'Library alt' } }] } });
    }
    return route.fulfill({ status: 404, json: { message: 'Unhandled test request' } });
  });

  return { records, saves };
}

test('inline heading remains single and editable after publishing', async ({ page }) => {
  const { saves } = await mockEditor(page);
  await page.goto('/dashboard/pages/1/edit');

  const preview = page.frameLocator('iframe[title="Website preview"]');
  const heading = preview.locator('h1 [data-tuxcms-editable], h1[data-tuxcms-editable]').first();
  await expect(heading).toHaveText('Home heading');
  await expect(heading).toHaveAttribute('contenteditable', /^(plaintext-only|true)$/);

  await heading.fill('Edited heading');
  await heading.press('Tab');
  await expect(page.locator('[title="Unsaved changes"]')).toBeVisible();
  await page.getByRole('button', { name: 'Publish' }).click();

  await expect.poll(() => saves.at(-1)?.sections[0].title).toBe('Edited heading');
  await expect(heading).toHaveText('Edited heading');
  await expect(heading).toHaveAttribute('contenteditable', /^(plaintext-only|true)$/);

  await heading.fill('Edited again');
  await heading.press('Tab');
  await expect(heading).toHaveText('Edited again');
});

test('image replacement uses the media library and persists accessible text', async ({ page }) => {
  const { saves } = await mockEditor(page);
  await page.goto('/dashboard/pages/1/edit');

  const preview = page.frameLocator('iframe[title="Website preview"]');
  await preview.locator('img[alt="Old image"]').click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Choose image');
  await dialog.getByText('Library image', { exact: true }).click();
  await dialog.getByLabel('Alternative text').fill('Updated accessible description');
  await dialog.getByRole('button', { name: 'Use image' }).click();
  await page.getByRole('button', { name: 'Publish' }).click();

  await expect.poll(() => saves.at(-1)?.sections[0].data.image).toBe('/library.jpg');
  await expect.poll(() => saves.at(-1)?.sections[0].data.image_alt).toBe('Updated accessible description');
});

test('preview navigation opens the destination in the editor', async ({ page }) => {
  await mockEditor(page);
  await page.goto('/dashboard/pages/1/edit');

  const preview = page.frameLocator('iframe[title="Website preview"]');
  await preview.getByRole('link', { name: 'About' }).click();

  await expect(page).toHaveURL(/\/dashboard\/pages\/2\/edit$/);
  await expect(page.getByText('About', { exact: true }).first()).toBeVisible();
});

test('other links in the preview never load anything into it', async ({ page }) => {
  await mockEditor(page);
  await page.goto('/dashboard/pages/1/edit');

  const preview = page.frameLocator('iframe[title="Website preview"]');
  const frame = () => page.frames().find((candidate) => candidate !== page.mainFrame());
  await expect(preview.locator('main')).toBeVisible();

  // A bare "#" once loaded the dashboard itself inside the preview.
  for (const name of ['Top', 'Elsewhere']) {
    await preview.getByRole('link', { name }).click();
    await expect(page).toHaveURL(/\/dashboard\/pages\/1\/edit$/);
    await expect(preview.locator('#later')).toHaveCount(1);
    expect(frame().url()).toBe('about:srcdoc');
  }

  // A link to a place on the page scrolls there instead.
  await preview.getByRole('link', { name: 'Jump' }).click();
  await expect(preview.locator('#later')).toBeInViewport();
  expect(frame().url()).toBe('about:srcdoc');
});

test('revision history restores an earlier state into the editable preview', async ({ page }) => {
  await mockEditor(page);
  await page.goto('/dashboard/pages/1/edit');

  await page.getByRole('button', { name: 'Page history' }).click();
  const dialog = page.getByRole('dialog');
  await expect(page.getByRole('button', { name: 'Close dialog' })).toBeFocused();
  await expect(dialog).toContainText('Earlier Home');
  await dialog.getByRole('button', { name: 'Restore' }).click();

  const preview = page.frameLocator('iframe[title="Website preview"]');
  await expect(preview.locator('[data-tuxcms-editable]').filter({ hasText: 'Earlier heading' })).toHaveCount(1);
  await expect(page.locator('[title="Unsaved changes"]')).toBeVisible();
});

test('revision dialog closes with Escape and restores focus', async ({ page }) => {
  await mockEditor(page);
  await page.goto('/dashboard/pages/1/edit');

  const historyButton = page.getByRole('button', { name: 'Page history' });
  await historyButton.click();
  await page.keyboard.press('Escape');

  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(historyButton).toBeFocused();
});

test('editor starts with a mobile-sized preview on narrow screens', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockEditor(page);
  await page.goto('/dashboard/pages/1/edit');

  const frame = page.locator('iframe[title="Website preview"]');
  await expect(frame).toBeVisible();
  const box = await frame.boundingBox();
  expect(box.width).toBeLessThanOrEqual(390);
  await expect(page.getByRole('tab', { name: 'Page' })).toBeVisible();
});

test('dirty edits autosave without publishing', async ({ page }) => {
  const { saves } = await mockEditor(page);
  await page.goto('/dashboard/pages/1/edit');

  const preview = page.frameLocator('iframe[title="Website preview"]');
  const heading = preview.locator('h1 [data-tuxcms-editable], h1[data-tuxcms-editable]').first();
  await heading.fill('Autosaved heading');
  await heading.press('Tab');

  await expect(page.locator('[title="Unsaved changes"]')).toBeVisible();
  await expect.poll(() => saves.at(-1)?.sections[0].title, { timeout: 10000 }).toBe('Autosaved heading');
  await expect(page.locator('[title="Unsaved changes"]')).toHaveCount(0);
});

test('editor shell has no serious automated accessibility violations', async ({ page }) => {
  await mockEditor(page);
  await page.goto('/dashboard/pages/1/edit');
  await expect(page.frameLocator('iframe[title="Website preview"]').locator('main')).toBeVisible();

  const results = await new AxeBuilder({ page })
    .exclude('iframe')
    .analyze();
  const serious = results.violations.filter((violation) => ['serious', 'critical'].includes(violation.impact));
  expect(serious).toEqual([]);
});

test('marked fields with the same text are edited in their own section', async ({ page }) => {
  const { saves } = await mockEditor(page);
  await page.goto('/dashboard/pages/3/edit');

  const preview = page.frameLocator('iframe[title="Website preview"]');
  const first = preview.locator('[data-tuxcms-field="31:title"]');
  const second = preview.locator('[data-tuxcms-field="32:title"]');
  // Found by their markers, not by matching the text.
  await expect(first).toHaveAttribute('data-tuxcms-field-key', 'marker:31:title');
  await expect(second).toHaveAttribute('data-tuxcms-field-key', 'marker:32:title');

  await second.fill('Second heading');
  await second.press('Tab');
  await page.getByRole('button', { name: 'Publish' }).click();

  await expect.poll(() => saves.at(-1)?.sections.map((section) => section.title))
    .toEqual(['Same heading', 'Second heading']);
});

test('a field is saved into a section that had no data', async ({ page }) => {
  const { saves } = await mockEditor(page);
  await page.goto('/dashboard/pages/3/edit');

  const note = page.frameLocator('iframe[title="Website preview"]').locator('[data-tuxcms-field="32:data.note"]');
  await note.fill('Written on the page');
  await note.press('Tab');

  // Sent as JSON, so a named key set on a list would be dropped.
  await expect.poll(() => saves.at(-1)?.sections.find((section) => section.id === 32)?.data, { timeout: 10000 })
    .toEqual({ note: 'Written on the page' });
});

test('a preview that cannot be rendered offers to try again', async ({ page }) => {
  await mockEditor(page);
  // Fails once, then works.
  let failures = 1;
  await page.route('**/api/v1/pages/1/preview', (route) => (failures-- > 0
    ? route.fulfill({ status: 500, body: 'Render failed' })
    : route.fallback()));
  await page.goto('/dashboard/pages/1/edit');

  await expect(page.getByRole('alert')).toContainText('The page could not be shown.');
  await page.getByRole('button', { name: 'Try again' }).click();

  const preview = page.frameLocator('iframe[title="Website preview"]');
  await expect(preview.locator('[data-tuxcms-field="10:title"]')).toHaveText('Home heading');
  await expect(preview.locator('[data-tuxcms-field="10:title"]')).toHaveAttribute('data-tuxcms-editable', 'true');
});

test('an element without a marker is not edited', async ({ page }) => {
  await mockEditor(page);
  await page.goto('/dashboard/pages/1/edit');

  // The menu shows a page title, but it is not one of this page's fields.
  const preview = page.frameLocator('iframe[title="Website preview"]');
  await expect(preview.locator('[data-tuxcms-field="10:title"]')).toHaveAttribute('data-tuxcms-editable', 'true');
  await expect(preview.locator('nav a').first()).not.toHaveAttribute('data-tuxcms-editable', 'true');
  await expect(preview.locator('[data-tuxcms-editable]')).toHaveCount(2);
});

test('an inline edit made after an autosave is kept', async ({ page }) => {
  const { saves } = await mockEditor(page);
  await page.goto('/dashboard/pages/3/edit');

  const preview = page.frameLocator('iframe[title="Website preview"]');
  const first = preview.locator('[data-tuxcms-field="31:title"]');
  const second = preview.locator('[data-tuxcms-field="32:title"]');

  await first.fill('First, edited');
  await first.press('Tab');
  await expect.poll(() => saves.length, { timeout: 10000 }).toBe(1);

  // The save hands back the page; the second edit must still find its section.
  await second.fill('Second, edited');
  await second.press('Tab');
  await expect.poll(() => saves.at(-1)?.sections.map((section) => section.title), { timeout: 10000 })
    .toEqual(['First, edited', 'Second, edited']);
});

test('a section added in the panel appears on the page after the autosave', async ({ page }) => {
  const { saves } = await mockEditor(page);
  await page.goto('/dashboard/pages/3/edit');

  const preview = page.frameLocator('iframe[title="Website preview"]');
  await expect(preview.locator('h2')).toHaveCount(2);

  // Sections are added from the Page tab, where the editor opens.
  await page.getByRole('tab', { name: 'Page' }).click();
  await page.getByRole('button', { name: 'Add' }).click();
  await page.getByRole('button', { name: /^Text/ }).click();

  await expect.poll(() => saves.length, { timeout: 10000 }).toBe(1);
  // Rendered again from what was saved, with the new section in it.
  await expect(preview.locator('h2')).toHaveCount(3);
  await expect(preview.locator('[data-tuxcms-field="302:title"]')).toHaveAttribute('data-tuxcms-editable', 'true');
});

test('a new page asks to be saved before it can be edited on the page', async ({ page }) => {
  await mockEditor(page);
  await page.goto('/dashboard/pages/create');

  await expect(page.getByText('The page appears here once it is saved.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save page' })).toBeVisible();
  await expect(page.locator('iframe[title="Website preview"]')).toHaveCount(0);
});

test('a section type the theme declares is added, edited in the panel and on the page, and kept', async ({ page }) => {
  const { saves } = await mockEditor(page);
  await page.goto('/dashboard/pages/4/edit');

  // Offered by the page's theme, beside the built-in types.
  await page.getByRole('button', { name: 'Add' }).click();
  await page.getByRole('button', { name: /^Offers/ }).click();
  await page.getByRole('tab', { name: 'Section' }).click();

  // Its list is drawn from the schema: add an item and name it in the panel.
  await page.getByRole('button', { name: 'Add Offer', exact: true }).click();
  await page.getByLabel('Offer 1 Name', { exact: true }).fill('Starter');
  await page.getByRole('button', { name: 'Add Offer 1 Included' }).click();
  await page.getByLabel('Offer 1 Included 1', { exact: true }).fill('One call');

  await expect.poll(() => saves.at(-1)?.sections[0], { timeout: 10000 }).toMatchObject({
    type: 'offers',
    title: 'Offers',
    data: { items: [{ name: 'Starter', price: 'Price', features: ['One call'], url: '' }] },
  });

  // Saved, the page is drawn again with the new section, and its text is
  // edited where it is shown.
  const preview = page.frameLocator('iframe[title="Website preview"]');
  const price = preview.locator('[data-tuxcms-field="400:data.items.0.price"]');
  await expect(price).toHaveAttribute('data-tuxcms-editable', 'true');
  await price.fill('£40');
  await price.press('Tab');
  await expect.poll(() => saves.at(-1)?.sections[0].data.items[0].price, { timeout: 10000 }).toBe('£40');

  await page.reload();
  await expect(preview.locator('[data-tuxcms-field="400:data.items.0.price"]')).toHaveText('£40');
  await page.getByRole('tab', { name: 'Section' }).click();
  // Saved items come back folded to a row that names them; opening one
  // shows its fields.
  const offer = page.getByRole('button', { name: 'Offer 1: Starter' });
  await expect(offer).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByLabel('Offer 1 Name', { exact: true })).toHaveCount(0);
  await offer.click();
  await expect(offer).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByLabel('Offer 1 Name', { exact: true })).toHaveValue('Starter');
  await expect(page.getByLabel('Offer 1 Included 1', { exact: true })).toHaveValue('One call');
});

test('long text in a nested list stays inside the side panel', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await mockEditor(page);
  await page.goto('/dashboard/pages/4/edit');

  await page.getByRole('button', { name: 'Add' }).click();
  await page.getByRole('button', { name: /^Link groups/ }).click();
  await page.getByRole('tab', { name: 'Section' }).click();
  await page.getByRole('button', { name: 'Add Group', exact: true }).click();
  await page.getByLabel('Group 1 Title', { exact: true }).fill('Events');
  await page.getByRole('button', { name: 'Add Group 1 Links' }).click();
  // One long line in the link's row, and a long address.
  await page.getByLabel('Group 1 Links 1 Label', { exact: true })
    .fill('HOW TO START YOUR CHILDCARE BUSINESS WEBINAR WITH HENRY AND THE WHOLE TEAM, LIVE AND ONLINE');
  await page.getByLabel('Group 1 Links 1 Link', { exact: true })
    .fill('https://example.com/shop/4f823816-2b26-4600-a1b2-c3d4e5f60718/how-to-start-your-childcare-business');

  // The panel never scrolls sideways, and the first field's label starts
  // inside it, not cut off on the left.
  const panel = page.getByRole('tablist', { name: 'Editor controls' }).locator('xpath=following-sibling::div[1]');
  const widths = await panel.evaluate((el) => ({ client: el.clientWidth, scroll: el.scrollWidth }));
  expect(widths.scroll).toBeLessThanOrEqual(widths.client);
  const panelBox = await panel.boundingBox();
  const input = await page.getByLabel('Group 1 Links 1 Link', { exact: true }).boundingBox();
  expect(input.x).toBeGreaterThanOrEqual(panelBox.x);
  expect(input.x + input.width).toBeLessThanOrEqual(panelBox.x + panelBox.width);

  // Closing the group folds its links away with it, and reopening keeps them.
  const group = page.getByRole('button', { name: 'Group 1: Events' });
  await group.click();
  await expect(page.getByLabel('Group 1 Links 1 Label', { exact: true })).toHaveCount(0);
  await group.click();
  await expect(page.getByRole('button', { name: /^Group 1 Links 1: HOW TO START/ })).toBeVisible();
});

test('the media library shows the image in use first and can be searched', async ({ page }) => {
  await mockEditor(page);
  await page.goto('/dashboard/pages/1/edit');

  const preview = page.frameLocator('iframe[title="Website preview"]');
  await preview.locator('img[alt="Old image"]').click();

  const dialog = page.getByRole('dialog');
  // The picture on the page is named at the top and leads the grid.
  await expect(dialog.getByText('In use now')).toBeVisible();
  const tiles = dialog.getByRole('button', { pressed: true });
  await expect(tiles.first()).toContainText('old.jpg');
  await expect(tiles.first()).toContainText('In use');

  const search = dialog.getByRole('searchbox', { name: 'Search the library' });
  await search.fill('library');
  await expect(dialog.getByText('Library image', { exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: /old\.jpg/ })).toHaveCount(0);
  await search.fill('nothing like this');
  await expect(dialog.getByText('No image matches')).toBeVisible();
});

test('a section row keeps its name clear of its actions, with each icon centred', async ({ page }) => {
  await mockEditor(page);
  await page.goto('/dashboard/pages/5/edit');
  await page.getByRole('tab', { name: 'Page' }).click();

  const row = page.locator('li', { hasText: 'Business Plan Development' }).first();
  await row.hover();
  const hide = row.getByRole('button', { name: 'Hide' });
  await expect(hide).toBeVisible();

  // The name ends before the first action instead of running under it.
  const name = row.getByText(/^Business Plan Development/);
  const nameBox = await name.boundingBox();
  const hideBox = await hide.boundingBox();
  expect(nameBox.x + nameBox.width).toBeLessThanOrEqual(hideBox.x);

  // The icon sits in the middle of its button.
  const icon = await hide.locator('svg').boundingBox();
  expect(Math.abs((icon.x + icon.width / 2) - (hideBox.x + hideBox.width / 2))).toBeLessThan(1);
  expect(Math.abs((icon.y + icon.height / 2) - (hideBox.y + hideBox.height / 2))).toBeLessThan(1);
});

test('a page opens on its Page tab, with or without sections', async ({ page }) => {
  await mockEditor(page);
  await page.goto('/dashboard/pages/1/edit');
  await expect(page.getByRole('tab', { name: 'Page' })).toHaveAttribute('aria-selected', 'true');

  await page.goto('/dashboard/pages/4/edit');
  await expect(page.getByRole('tab', { name: 'Page' })).toHaveAttribute('aria-selected', 'true');
});

test('the side panel is dragged wider, remembered, and reset', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await mockEditor(page);
  await page.goto('/dashboard/pages/1/edit');

  const panel = page.locator('aside').filter({ has: page.getByRole('tablist', { name: 'Editor controls' }) });
  const handle = page.getByRole('separator', { name: 'Resize the side panel' });
  const before = (await panel.boundingBox()).width;

  const grip = await handle.boundingBox();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(grip.x - 150, grip.y + grip.height / 2, { steps: 6 });
  await page.mouse.up();
  const dragged = (await panel.boundingBox()).width;
  expect(dragged).toBeGreaterThan(before + 140);

  // Kept after a reload.
  await page.reload();
  await expect.poll(async () => Math.round((await panel.boundingBox()).width)).toBe(Math.round(dragged));

  // A double click goes back to the width that follows the screen.
  await handle.dblclick();
  await expect.poll(async () => Math.round((await panel.boundingBox()).width)).toBe(Math.round(before));

  // And the keyboard moves it too.
  await handle.focus();
  await page.keyboard.press('ArrowLeft');
  await expect.poll(async () => Math.round((await panel.boundingBox()).width)).toBe(Math.round(before) + 16);
});

test('picking a section in the panel scrolls the preview to it', async ({ page }) => {
  await mockEditor(page);
  await page.goto('/dashboard/pages/3/edit');
  const frame = page.locator('iframe[title="Website preview"]');
  await expect(page.frameLocator('iframe[title="Website preview"]').locator('[data-tuxcms-section="31"]')).toBeVisible();
  const topOf = (id) => frame.evaluate((element, sectionId) => element.contentDocument
    .querySelector(`[data-tuxcms-section="${sectionId}"]`).getBoundingClientRect().top, id);

  // The preview shows the sections in the opposite order to the list, so the
  // first in the list sits below the fold until it is picked.
  expect(await topOf(31)).toBeGreaterThan(1000);
  await page.getByRole('button', { name: /^1\b/ }).first().click();
  await expect.poll(() => topOf(31)).toBeLessThan(2);

  await page.getByRole('button', { name: /^2\b/ }).first().click();
  await expect.poll(() => topOf(32)).toBeLessThan(2);
});

test('a section a theme wraps without a box of its own scrolls clear of the sticky menu', async ({ page }) => {
  await mockEditor(page);
  await page.goto('/dashboard/pages/6/edit');
  const frame = page.locator('iframe[title="Website preview"]');
  await expect(page.frameLocator('iframe[title="Website preview"]').locator('[data-tuxcms-section="31"] .drawn')).toBeVisible();
  const topOf = (id) => frame.evaluate((element, sectionId) => element.contentDocument
    .querySelector(`[data-tuxcms-section="${sectionId}"] .drawn`).getBoundingClientRect().top, id);

  expect(await topOf(31)).toBeGreaterThan(1000);
  await page.getByRole('button', { name: /^1\b/ }).first().click();
  // Its first drawn child lands just below the 82px menu.
  await expect.poll(async () => Math.round(await topOf(31))).toBe(82);
});
