# Plan: TuxCMS Cloud

Status: draft, 2026-12-12. Nothing built yet. Replaces the earlier draft (one install and subdomain per client), which was dropped.

## Goal

Anyone can sign up at tuxcms.com and start using TuxCMS straight away, the way Contentful, Storyblok and Tina Cloud work:

- **One shared app.** Every customer's content lives in the same app and database, tagged with their site. Signing up adds a row, not a server.
- **Dashboard and API only.** The customer builds and hosts their own website (Next.js, Astro and so on, on Vercel, Netlify or anywhere), and reads content from the API. TuxCMS does not build or serve their site, and has no themes in the cloud.
- **One API address**, such as `https://api.tuxcms.com/v1/public/posts`. The key in each request says which site it is for.

Self-hosted TuxCMS (Fine Flow, Unity Way and the other client sites) stays as it is.

## The central idea: every install is a list of sites

Add a `sites` table, and give every piece of content a `site_id`.

- A **self-hosted** install has exactly one site. Its existing content is moved onto site 1 by a migration, and nothing changes for its owner.
- The **cloud** install has one site per customer.

So there is one codebase. A setting (`TUXCMS_CLOUD=true`) switches on what only the cloud needs, such as sign-up and the site switcher, and switches off what it doesn't, such as themes and building a static site.

## What changes, part by part

| Part | Today | Per site |
| --- | --- | --- |
| Pages, sections, revisions, posts, authors, jobs, SEO | One set for the install | `site_id` on each table; every query filtered to the current site |
| Slugs, tag names | Unique in the whole database | Unique within a site |
| Settings, mail settings | One set | One set per site |
| Tags | Shared | `site_id` on tags |
| Uploads | One folder | A folder per site (`sites/<id>/…`), through the media library's path generator |
| API keys, webhooks | One set | Per site; the key decides the site |
| Enquiries, applications, waitlist, held spam | One inbox | One inbox per site |
| People | Users with one role | A user can belong to several sites, with a role in each (the roles package's "teams" feature, keyed by site) |
| Draft preview tokens | Signed for a path | Signed for a site and a path |

## How a request finds its site

- **API:** the key. `ApiKey::findByPlain()` already finds the key; it now also sets the current site. Nothing in the request body or the address can choose the site.
- **Dashboard:** the site the signed-in user has picked, and only if they are a member of it.
- Endpoints that need no key today (`/pages/*`, `/search`, the forms) need the public key in the cloud, since a shared address can't tell sites apart otherwise. The public key is already safe in browser code, so forms still work from the browser. Self-hosted installs keep these endpoints open.

## Keeping customers apart

The one failure that can't be allowed is one customer seeing another's content.

- Each site-owned model uses a `BelongsToSite` trait with a global scope that filters every query to the current site, and sets `site_id` on every new row.
- With no current site, these queries fail loudly instead of returning everything.
- Tests: for every model and every API and dashboard endpoint, a test with two sites proving site A can't read, change or delete site B's data, including through IDs in the address.
- Queued jobs (webhooks, emails, spam pruning) carry their site and set it before running.

## The customer's path

1. Sign up at `app.tuxcms.com` with name, email and password, then confirm the email.
2. Name the site. TuxCMS creates it with a public key and starter settings, and makes them its admin.
3. The dashboard opens on that site, with the API keys screen and a link to the Quickstart.
4. Later: invite people, switch between sites, or delete a site.

## Hosting

A single app, so no per-site folders, databases or subdomains. It needs:

- `app.tuxcms.com` for the dashboard and `api.tuxcms.com` for the API, both pointing at the same app.
- One database, backed up nightly.
- Uploads on disk to start; S3-compatible storage once they grow.
- Outgoing email from one tuxcms.com sender, with replies going to each site's owner.

It can start on Spaceship, but on its own hosting account. The shared account's limit of 20 requests at once is spread across the live client sites, and every customer's API traffic would add to it. The 60-second caching and `ETag`s in the API keep that traffic down. A VPS is the next step when traffic grows.

## Order of work

Each step is its own set of commits, with tests, and leaves self-hosted installs working.

1. **Sites table and `site_id`.** Add the table and the column on every content table, move existing content onto site 1, make slugs and tag names unique per site, and add `BelongsToSite` with the two-site tests. Self-hosted behaviour unchanged.
2. **Settings, tags, mail settings and uploads per site.**
3. **People per site.** Memberships, and roles per site through the roles package's teams feature.
4. **API per site.** The key sets the site; preview tokens name it; in the cloud, keys are needed on the open endpoints.
5. **Cloud mode.** Sign-up, email confirmation, creating a site, the site switcher, invitations, and deleting a site (with a final export). Themes, static builds and the fleet panel are hidden.
6. **Running it.** The separate hosting account, `app.` and `api.` addresses, backups, per-site limits (requests, storage, number of pages), and a status page.
7. **Docs.** The API reference gains `https://api.tuxcms.com/v1` beside the self-hosted address, and the Quickstart starts from sign-up.

## Later

- Plans and payment, with limits per plan.
- A customer's own API address.
- Regions (EU and US), as Contentful and Storyblok offer.
- Moving a self-hosted site into the cloud, and back.

## Risks

| Risk | Answer |
| --- | --- |
| A missed filter shows one customer's content to another | Global scope on every site-owned model, failing loudly with no site; two-site tests for every model and endpoint |
| The migration to `site_id` runs on live client sites | It only adds columns and sets them to 1; tested on a copy of a real site's database first |
| Step 1 touches every model and most controllers | Done in small commits behind the existing test suite, with self-hosted behaviour unchanged at each step |
| One customer's traffic slows everyone | Per-site rate limits; caching; move to a VPS as traffic grows |
| Abuse of free sign-up (spam sites, uploads) | Email confirmation, storage limits, and the ability to suspend a site |
