# The TuxCMS Cloud edge cache

A Cloudflare Worker in front of `api.tuxcms.com`. Customers' websites read
published content with a public API key; the Worker keeps those answers at
Cloudflare's edge, so most reads never reach the app on shared hosting.

Only TuxCMS Cloud uses this. A self-hosted install needs none of it.

## How it works

- The app adds `X-TuxCMS-Site: <id>` to every answer read with an API key, so
  the Worker learns which site a key belongs to.
- Each answer is kept under the site's **cache version**, read from the KV
  namespace `VERSIONS` (key `site:<id>`).
- When anything on a site changes (a page, post, job, setting or upload), when
  it is suspended and when it is deleted, the app writes a new version to KV
  through Cloudflare's API (`App\Support\EdgeCache`). Every kept answer of
  that site is retired at once.
- Nothing changing, an answer is kept for `CACHE_SECONDS` (300 by default).

Kept: `GET` reads of `/v1/public/*`, `/v1/pages*` and `/v1/search` with a
`tux_` key. Passed straight through: drafts (`/v1/public/preview/*`), writes
and forms, the dashboard, anything with a cookie, and anything without a key.
Failures and `no-store` answers are never kept.

Every answer carries `X-TuxCMS-Cache`: `HIT` (from the edge), `MISS` (from
the app) or `PASS` (not cacheable).

### What to know

- A change shows within about a minute everywhere: KV takes up to 60 seconds
  to reach every Cloudflare location. The API already tells callers they may
  keep an answer for 60 seconds, so this changes nothing for them.
- A post scheduled for later appears when it is due, or up to
  `CACHE_SECONDS` after, since nothing changes at that moment.
- Reads served from the edge do not count towards a site's request limit or
  its key's "last used". Only the reads that reach the app do.
- Cloudflare's cache is per location, so the first reader in each location
  goes to the app, then the rest are served from the edge.

## Setting it up

`tuxcms.com` must be on Cloudflare (its nameservers pointed there), with the
`api` record proxied (orange cloud) to the app's server.

1. Install and sign in:

   ```bash
   cd cloudflare && npm install && npx wrangler login
   ```

2. Make the KV namespace and put its id in `wrangler.jsonc`:

   ```bash
   npx wrangler kv namespace create VERSIONS
   ```

3. Deploy:

   ```bash
   npx wrangler deploy
   ```

4. Make an API token in the Cloudflare dashboard (My Profile, API Tokens,
   Create Token, Custom) with one permission: **Account, Workers KV Storage,
   Edit**. Then set these in the app's `.env`:

   ```
   CLOUDFLARE_ACCOUNT_ID=   # from the dashboard's Workers overview
   CLOUDFLARE_KV_NAMESPACE_ID=   # the id from step 2
   CLOUDFLARE_API_TOKEN=
   ```

5. Check it: read the same address three times with a public key and look for
   `X-TuxCMS-Cache: HIT` on the third. Edit a post, read again, and it says
   `MISS`.

   ```bash
   curl -sI https://api.tuxcms.com/v1/public/posts -H "Authorization: Bearer tux_..." | grep -i x-tuxcms-cache
   ```

## Working on it

```bash
npm test         # runs the Worker in Cloudflare's local runtime
npx tsc -p .     # checks the types
```
