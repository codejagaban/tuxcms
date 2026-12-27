# Live editing for cloud sites, starting with Classicque

Written 2026-12-26, after Classicque went live on TuxCMS Cloud with an editor
that did not show the real website.

## What is wrong today

| Problem | Who it hurts | Cause |
| --- | --- | --- |
| The page editor shows empty boxes, not the Classicque site | The client cannot see what they are editing | Cloud draws pages with built-in templates. Classicque's 33 section types have none |
| No click on the page to edit it | Same | The editor reads the page's markup directly, which only works when TuxCMS serves the page itself |
| "Preview on site" button missing | Editors cannot open a draft on the real site | Classicque has no draft route, no preview key and no site address saved |
| Pages gallery shows titles only | Cosmetic, but looks unfinished | Cloud never framed the customer's site |
| Form emails go through Resend | The client's mail should come from their own mailbox | Fixed in code and released. The mailbox still has to be saved |
| A real form submission on the live site is unproven | Enquiries could be lost | Never tested on production |

## What "fixed" means

A person editing Classicque at app.tuxcms.com:

1. Opens a page and sees the real Classicque page, in its real design.
2. Types in the side panel and sees the page change as they type, before saving.
3. Clicks a heading, paragraph, image or button on the page, and the side panel
   opens that field.
4. Picks a section in the side panel, and the page scrolls to it.
5. Saves, and the live site shows the change straight away.
6. Sees real pages in the Pages gallery.

This is the same experience TinaCMS gave them, and close to what a self-hosted
TuxCMS site has.

## How it works

The customer's site and the dashboard are on different addresses, so the
dashboard cannot reach into the page. They talk through messages instead.

```
editor (app.tuxcms.com)                    preview page (customer's site)
        |                                              |
        |  frames /api/draft?path&token  ------------> | checks the token with TuxCMS
        |                                              | loads tuxcms-preview.js
        | <------------------------------  "ready"     |
        |  "page": the unsaved page  ----------------> | redraws with it
        |  "scroll": a section  ---------------------> | scrolls to it
        | <----------------  "focus": section + field  | on a click
```

- The token is the existing hour-long preview link. The site checks it with its
  preview key, which never leaves the site's server.
- Each side only accepts messages from the other's address.
- The site marks its elements with `data-tuxcms-section` and
  `data-tuxcms-field`, the same markers a TuxCMS theme uses.

## The work

### TuxCMS (for every cloud site)

1. `public/tuxcms-preview.js`: the small script a site loads on its preview
   page. Says "ready", hands incoming pages to the site, scrolls to sections,
   reports clicks, outlines what can be clicked.
2. Page editor: in the cloud, frame the site's preview address instead of the
   built-in templates. Send the page on every change. Follow clicks into the
   side panel. Desktop view is drawn at desktop width and scaled to fit.
3. Side panel: open a field by its path when the page asks for it.
4. Pages gallery: frame the site's real pages.
5. With no site address saved, say so and link to API & webhooks, not a fake page.
6. Document the messages and markers in `API_DOCUMENTATION.md`, so the next
   cloud site can be built for them from day one.

### Classicque (the Next.js site)

1. `/api/draft`: checks the link, drops cached content, sends on to the preview page.
2. `/tuxcms-preview`: draws the saved page, then redraws from what the editor sends.
3. Field markers: the components already carry 159 `tinaField(...)` calls from
   TinaCMS. Make them produce TuxCMS markers on the preview page.
4. Let app.tuxcms.com frame the site (it sends `X-Frame-Options: SAMEORIGIN` today).
5. Inside a frame: no cookie banner, no WhatsApp button, no analytics.

### Setting it up on production

1. Release TuxCMS and update the cloud app.
2. Make Classicque's preview key, save it in Vercel as `TUXCMS_PREVIEW_KEY`.
3. Save `https://www.classicque.co.uk` as the site's address.
4. Deploy Classicque.

## How it will be checked

Locally first, against a throwaway cloud, then on app.tuxcms.com:

- Open each of the 8 pages in the editor: the real page shows.
- Change a heading in the side panel: the page changes without saving.
- Click a heading, an image and a list item on the page: the right field opens.
- Pick a section in the list: the page scrolls to it.
- Save: www.classicque.co.uk shows the change within seconds.
- Gallery: 7 real thumbnails, no cookie banner in them.
- Every one of the 33 section types has readable field labels in the side panel.

## Still needing the owner

- The info@classicque.co.uk mailbox password, entered under Settings, Email & forms.
- One real form submission on the live site, since it emails the client.
- Retiring Tina Cloud, Web3Forms and the Vercel Blob store.

## Not in this round

- The Astro starter. It shows drafts with a cookie and builds static pages, so
  it needs its own preview page that follows the editor.
- Typing directly on the page. Clicking opens the field in the side panel; the
  typing happens there.
- Screenshots in place of live frames in the gallery.
- Uploads addressed from the customer's domain when `site_url` is set in the cloud.

## Round two: the same editing as a theme gets

The first round opened a clicked field in the side panel. A self-hosted theme
is edited on the page itself (`SitePreview.jsx`), so the cloud preview now does
the same, through the script:

- marked text is typed into on the page, with the same dashed lines, and saved
  when it is left
- a marked photo opens the media library, from the photo or a Change photo button
- a link to another page opens that page in the editor
- lists, cards and formatted text still open their field in the side panel

## Round three: one script for both

Round two left the on-page editing written twice: in `SitePreview.jsx` for a
theme, and in `public/tuxcms-preview.js` for a cloud site. They are now one:

- `public/tuxcms-preview.js` is the only code that makes a page editable. A
  cloud site loads it from the dashboard; for a theme, the editor puts the same
  file into the page it renders.
- `SitePreview.jsx` is the only preview component. Given `html` it writes the
  rendered page into the frame; given `url` it frames the customer's site. The
  messages it handles are the same for both. `RemotePreview.jsx` is gone.
- A theme's page does not draw itself again, so the editor marks it `fixed`
  and the script keeps its words and photos in step with the editor.
