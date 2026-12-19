# TuxCMS Astro starter

A complete website that reads everything from TuxCMS: pages, the menu, the
blog, careers and forms. Editors change the site in the TuxCMS dashboard and
this project turns it into plain HTML, served from Cloudflare.

- Every page is built ahead of time, so it is fast and search engines read it whole.
- Titles, descriptions, share images, structured data, a sitemap, `robots.txt` and an RSS feed are written for you from what editors enter.
- Contact, waitlist and job application forms land in the TuxCMS inbox.
- "Preview on site" in the editor shows a draft on the real design.

## Start

You need Node 22 or newer and a TuxCMS site with a public API key (dashboard,
API & webhooks).

```sh
npm install
cp .env.example .env
```

Fill in `.env`, then:

```sh
npm run dev
```

The site is at http://localhost:4321.

## What is where

| Path | What it does |
| --- | --- |
| `src/lib/tuxcms.ts` | Every call to TuxCMS. Start here to read something new. |
| `src/pages/[...path].astro` | Every page made in the dashboard, nested ones included. |
| `src/components/Sections.astro` | Which component draws which section type. |
| `src/components/sections/` | One component per section type. |
| `src/pages/blog/`, `src/pages/careers/` | The blog and vacancies. Built only when there is something to show. |
| `src/components/Form.astro` | Sends a form to the TuxCMS inbox. |
| `src/pages/api/draft.ts`, `src/pages/preview/` | Draft preview for editors. |
| `src/styles/global.css` | The whole design. Colours and type are the variables at the top. |

A section type this starter has no component for (a TuxCMS theme can add its
own) is still shown, by `sections/Loose.astro`. To give it a proper design,
add a component and list it in `Sections.astro`.

## Make it yours

The look is deliberately one small system: one typeface (Sprat, free under the
SIL Open Font License, in `public/fonts`), one palette and one cut corner.
Change the variables at the top of `src/styles/global.css` first. Icon names
set on feature items in the dashboard are not drawn; give each item a picture
instead, or draw your own icons.

## Put it on Cloudflare

The first deploy, from your computer:

```sh
cp .env .secrets
npm run deploy
```

`.secrets` holds the same three values and is uploaded as the Worker's
secrets. It is never committed.

To build on every push instead, connect the repository to the Worker in the
Cloudflare dashboard (Workers & Pages, your Worker, Settings, Builds) with the
build command `npm run build`, and add `TUXCMS_URL`, `TUXCMS_KEY` and, if you
use it, `TUXCMS_PREVIEW_KEY` under both the build variables and the Worker's
variables and secrets. The build needs them to make the pages; the Worker
needs them for draft preview.

## Rebuild when content changes

Pages are built ahead of time, so the site has to rebuild when an editor
publishes.

1. In Cloudflare, open the Worker, then Settings, Builds, Deploy Hooks, and create a hook for your main branch.
2. In TuxCMS, open API & webhooks and add that address as a webhook.

Publishing in TuxCMS now starts a build, and the change is live when it
finishes.

## Draft preview

In TuxCMS, open API & webhooks, make a preview key and add this site's
address beside it. Put the key in `TUXCMS_PREVIEW_KEY`. "Preview on site" in
the page and post editors then opens the draft here, on the real design, for
an hour. Nobody without that link can see it.

## Forms

Forms post from the visitor's browser straight to TuxCMS with the public key.
TuxCMS keeps the message, sends the notification email and holds spam back, so
this project has no mail settings of its own. With JavaScript off the form
still posts on a self-hosted TuxCMS; on TuxCMS Cloud it needs JavaScript,
because the key travels in a header.

## Hidden from search engines

When "hide from search engines" is on in the site's settings, every page is
marked `noindex`, the sitemap is empty and `robots.txt` turns crawlers away.
Switch it off in TuxCMS before launch.
