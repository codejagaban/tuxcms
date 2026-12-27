# TuxCMS API

Everything lives under `/api/v1`. Responses are always JSON, whatever the
request's `Accept` header says.

- [Conventions](#conventions)
- [Authentication](#authentication)
- [Pages](#pages)
- [Per-page SEO](#per-page-seo)
- [Search](#search)
- [Public content](#public-content)
- [Public forms](#public-forms)
- [Jobs](#jobs)
- [Blog](#blog)
- [Applications and enquiries](#applications-and-enquiries)
- [Settings](#settings)
- [Media](#media)
- [Publishing](#publishing)

## Conventions

**Envelope.** Successful responses put the payload in `data`. Writes usually add
a `message`. Lists add `meta` with `current_page`, `last_page` and `total`
(most also include `per_page`).

**Auth.** Endpoints marked *token* need `Authorization: Bearer <token>`. Without
one they answer `401` with `{"message": "Unauthenticated."}`.

**Errors.** Validation failures answer `422`:

```json
{
  "message": "The title field is required.",
  "errors": { "title": ["The title field is required."] }
}
```

A missing record is `404`. Throttled endpoints answer `429` when the limit is
passed.

**Dates** are ISO 8601 strings.

## Authentication

There is no registration endpoint. Accounts are made on the server with
`php artisan user:create --role=<role>`, or by an admin with `POST /users`.

Every change below needs a permission, which the account's role grants (see
*Users and roles*). Without it the API answers `403`. Reads need only a token,
except the inbox (enquiries, job applications and the waitlist), which needs
`read inbox`.

### POST /auth/login

Throttled to 5 a minute.

```json
{ "email": "editor@example.com", "password": "secret-password" }
```

```json
{
  "data": { "id": 1, "name": "Editor", "email": "editor@example.com" },
  "token": "1|abc...",
  "message": "Login successful"
}
```

Wrong credentials answer `401` with `{"message": "Invalid credentials"}`.

`data` also carries `role` (`admin`, `editor`, `author` or `viewer`),
`is_owner` (whether this is the overall admin) and `permissions`.

### POST /auth/logout *(token)*

Revokes the token the request was made with.

### GET /auth/me *(token)*

The signed-in user.

## Pages

The read endpoints are open, so the public site and the builder need no token.
They behave differently with one: a visitor sees only published pages and
visible sections, an editor sees drafts and hidden sections too. A page counts
as published when its status is `published` and `published_at` is empty or in
the past.

### The page object

```json
{
  "id": 4,
  "title": "Web design",
  "slug": "web-design",
  "path": "/services/web-design",
  "full_path": "/services/web-design",
  "content": null,
  "excerpt": "Sites that load fast.",
  "template": "crystal",
  "status": "published",
  "order": 2,
  "is_homepage": false,
  "show_in_nav": true,
  "nav_label": null,
  "custom_fields": null,
  "published_at": "2026-11-11T09:00:00+00:00",
  "created_at": "2026-11-10T14:02:11+00:00",
  "updated_at": "2026-11-24T16:40:03+00:00"
}
```

`author`, `parent`, `children`,
`sections`, `seo`, `featured_image` and `gallery` appear when the endpoint
loads them.

A section:

```json
{
  "id": 40,
  "key": "hero",
  "type": "hero",
  "title": "Sites that load fast",
  "content": "Built to be read.",
  "data": { "image": "/storage/12/office.jpg", "image_alt": "The studio" },
  "order": 0,
  "is_visible": true
}
```

`type` is one of `hero`, `text`, `features`, `stats`, `testimonials`, `team`,
`faq`, `cta`, `contact`, `contact_form`, `map`, or a type declared in the
`theme.json` of the theme that renders the page (see
[GET /section-types](#get-section-typestemplate-token)). A theme type's `title`,
`content` and `data` are checked against its schema.

### GET /pages

Paginated, sorted by `order` unless told otherwise.

| Parameter | Meaning |
| --- | --- |
| `filter[status]`, `filter[template]`, `filter[parent_id]`, `filter[is_homepage]` | Exact match |
| `filter[title]` | Partial match |
| `search` | Partial match on title or slug |
| `sort` | `title`, `order`, `created_at`, `updated_at`, `published_at`; prefix `-` to reverse |
| `include` | Any of `sections`, `seo`, `author`, `children`, `parent`, `media`, comma separated |
| `per_page` | 1 to 100, default 15 |

### GET /pages/tree

Every page nested under its parent through `children`, ordered by `order` then
title.

### GET /pages/homepage

The published homepage with its visible sections, SEO and media.

### GET /pages/resolve?path=/services/web-design

Finds a page by its full path, walking the tree one segment at a time. An empty
path or `/` returns the homepage. Use this for nested pages: slugs are only
unique among siblings.

### GET /pages/{slugOrId}

One page with sections, SEO, author, children and media. A slug that exists
under more than one parent matches the first found, so prefer `resolve` or the
id.

### POST /pages *(token)*

Only `title` is required. `201` on success.

| Field | Rule |
| --- | --- |
| `title` | Required, up to 255 |
| `slug` | Optional; generated from the title when omitted |
| `content`, `excerpt` | Optional; excerpt up to 1000 |
| `template` | A built-in layout (`default`, `landing`, `contact`, `about`, `services`, `blank`) or an installed theme |
| `status` | `draft`, `published` or `archived` |
| `parent_id` | An existing page id |
| `order` | Integer, 0 or more |
| `is_homepage`, `show_in_nav` | Boolean. Setting a homepage unsets the previous one |
| `nav_label` | Up to 255 |
| `custom_fields` | Object |
| `published_at` | Date, today or earlier |
| `sections` | Array of section objects; `type` is required on each |
| `seo` | Object, the same fields as [per-page SEO](#per-page-seo) |

A top-level slug of `admin`, `api`, `build`, `storage` or `up` is refused with
a `422`, because each is a real directory in the document root.

### PUT /pages/{page} *(token)*

`{page}` is the id or the slug. Send only what changes.

`sections`, when present, replaces the page's whole list: a section with an
`id` belonging to this page is updated in place, one without is created, and
any stored section missing from the list is deleted along with its media. Leave
`sections` out to keep them untouched.

A change is snapshotted, so the previous state can be restored.

A `template` change that would leave sections the new theme cannot draw is a
`422` on `template` naming them. Remove or replace them in the same request,
or first.

### GET /section-types?template= *(token)*

The section types a page with this template may hold: the built-in ones, then
those declared by the theme that renders it (the template's theme, else
`SITE_THEME`). Leave `template` out for a page with none. An unknown template
is a `422`.

```json
{
  "data": {
    "theme": "shopfront",
    "types": [
      {
        "type": "hero",
        "source": "base",
        "label": "Hero",
        "blurb": "Large banner with heading and call-to-action.",
        "fields": {
          "title": { "type": "text", "label": "Headline", "inspector": false },
          "data.alignment": { "type": "select", "label": "Alignment", "options": [{ "value": "left", "label": "Left" }, { "value": "center", "label": "Center" }] }
        },
        "defaults": { "title": "Your headline goes here", "content": "…", "data": { "alignment": "center" } }
      }
    ]
  }
}
```

`source` is `base` or `theme`. `fields` maps a path (`title`, `content`,
`data.<key>`) to its field; ARCHITECTURE.md lists the field types. `defaults`
is what a new section of the type starts with.

### GET /pages/{page}/revisions *(token)*

The 30 most recent earlier states, newest first.

```json
{
  "data": [
    {
      "id": 91,
      "created_at": "2026-11-24T16:40:03+00:00",
      "author": "Editor",
      "snapshot": { "title": "Web design", "sections": [] }
    }
  ]
}
```

To restore one, `PUT` its `snapshot` back to the page.

### DELETE /pages/{page} *(token)*

A soft delete.

## Per-page SEO

### GET /pages/{page}/seo *(token)*
### PUT /pages/{page}/seo *(token)*

All fields optional:

`meta_title`, `og_title`, `twitter_title` (up to 255); `meta_description`,
`meta_keywords`, `og_description`, `twitter_description`, `og_image`,
`twitter_image` (up to 500); `og_type`, `twitter_card` (up to 50);
`canonical_url` (a URL); `robots` (up to 100); `schema_markup` (object);
`custom_head` (up to 5000).

## Search

### GET /search?q=design

Published pages whose title, content or excerpt contains `q` (2 to 200
characters), most recently updated first. `limit` sets the page size, 1 to 100,
default 15. `meta` echoes the `query`.

`posts` lists up to `limit` published blog posts whose title, excerpt or body
contains `q`, newest first, each with its `id`, `title`, `slug`, `path`,
`summary`, `cover_image`, `tags` (names) and `published_at`.

## Public content

For a site built elsewhere (Next.js, Astro and the like) that uses TuxCMS only
for its content. Everything here is read-only, returns only what is
published, and is throttled to 120 requests a minute per connection. Build
pages from these at build time, or re-fetch every few minutes, rather than on
every visit. Pages come from the [page endpoints](#pages), which are public
too.

**Every request needs the site's public key.** An admin copies it from the
dashboard under API & webhooks. Send it as a bearer token:

```bash
curl https://example.com/api/v1/public/posts \
  -H "Authorization: Bearer tux_pub_..."
```

Without it the answer is `401`. The key starts with `tux_pub_` and reads only
what is published, so it is safe to use in browser code.

The key counts its requests and remembers when it was last used and, when a
browser sends an `Origin` or `Referer`, which site used it. The control panel
shows this for each site.

**Caching.** Each answer may be kept for 60 seconds (`Cache-Control: private,
max-age=60`) and carries an `ETag`. Ask again with `If-None-Match` and an
unchanged answer comes back as an empty `304`.

**Rebuilding when content changes.** An admin adds webhooks under API &
webhooks, Webhooks, such as a Vercel or Netlify deploy hook. Each Publish then
sends a `POST` to them, all at once, waiting up to 8 seconds for each:

```json
{
  "event": "publish",
  "site": "https://example.com",
  "published_at": "2026-12-11T10:00:00+00:00",
  "changed": ["posts"]
}
```

`changed` lists the areas edited since the last publish: `pages` (which
includes the menu), `posts`, `jobs` and `site` (settings and media). A webhook
can be limited to some of `pages`, `posts` and `jobs`; it is then called only
when one of them changed, or when `site` did, or when nothing was recorded.
Only `https` addresses on the internet are allowed, redirects are not
followed, and a webhook that fails never stops the publish: the Publish
message names it. The Test button sends `{ "event": "test", ... }`. To check a
call came from your site, put a secret in the address, for example
`https://acme.com/api/rebuild?secret=...`; addresses are stored encrypted and
only shown cut short.

**Pictures** come as an image object, so a site can write its own `srcset`:

```json
{
  "url": "https://example.com/storage/12/room.jpg",
  "alt": "The sitting room",
  "sizes": [
    { "url": "https://example.com/storage/12/conversions/room-w480.webp", "width": 480 },
    { "url": "https://example.com/storage/12/conversions/room-w960.webp", "width": 960 }
  ]
}
```

`sizes` lists WebP copies, narrowest first, and is empty for GIFs, SVGs and
pictures from other sites. `alt` may be `null`.

### GET /public/site

What every page needs, in one call: `name`, `tagline`, `description`, `url`,
`locale`, `logo` and `share_image` (image objects or `null`), `navigation`,
`contact` (`email`, `phone`, `address`, `whatsapp_url`, `company_number`),
`social` (profile URLs keyed by network), `footer` (`intro`, `support_email`),
`legal` (`label` and `url` of each policy link) and `noindex`.

`navigation` is the site's menu: published pages marked to show in it, nested
by parent, each `{ "label", "url", "children" }`, then Blog once a post is
published, then Careers.

The contact and support emails are `null` when the site keeps its email off
its own pages. Analytics IDs, form keys, mail settings and where enquiries are
delivered never come through.

### GET /public/posts

Published blog posts, newest first. Narrow with `tag` (a tag's slug), `author`
(an author's id) or `search` (words in the title or excerpt). `per_page` is 1
to 50, default 9; `page` picks the page. `meta` carries `current_page`,
`last_page`, `per_page` and `total`.

Each post: `slug`, `title`, `excerpt`, `cover` (an image object or `null`),
`tags` (`name` and `slug`), `author` (`id` and `name`, or `null`),
`reading_minutes`, `path` (`/blog/<slug>/`), `url`, `seo` (`title` and
`description`, falling back to the post's own), `published_at` and
`updated_at`.

### GET /public/posts/{slug}

One published post, as above plus `body`, its HTML. A draft answers `404`.

### GET /public/post-tags

Tags on at least one published post, by name: `name`, `slug` and
`posts_count`.

### GET /public/post-authors

Authors with at least one published post, by name: `id`, `name` and
`posts_count`.

### GET /public/jobs

Open vacancies, newest first: published and not past `closes_at`. Each has
`slug`, `title`, `location`, `job_type`, `hours`, `salary`,
`employment_type`, `summary`, `path` (`/careers/<slug>/`), `url`,
`published_at` and `closes_at`.

### GET /public/jobs/{slug}

One open vacancy, as above plus `description` and the lists
`responsibilities`, `essential`, `desirable` and `benefits`. Applications go
to [`POST /job-applications`](#post-job-applications) with the job's slug; the
address they are emailed to is never shown.

### GET /public/media/{id}

One uploaded file: `id`, `name`, `file_name`, `mime_type`, `size` in bytes,
and the image object's `url`, `alt` and `sizes`.

### GET /public/media?url=/storage/12/room.jpg

The same, found by the address a page's content uses for the file. Answers
`404` for anything that is not an upload on this site.

## Draft preview

For showing an editor a draft on the site built elsewhere before it is
published. These endpoints take only the **preview key**, which starts with
`tux_prv_` and reads drafts as well as published content. Keep it on your
site's server (for example as `TUXCMS_PREVIEW_KEY`), never in browser code.
The public key gets `403` here. Answers are never cached.

An admin makes the key under API & webhooks, API keys. It is shown once, when
it is made; **Replace key** makes a new one and the old one stops working at
once. The same card holds your sites' addresses, such as the live site and a
staging copy.

**Preview on site.** With an address set, the page and post editors show a
Preview on site button; with several, it asks which site. It opens
`https://your-site/api/draft?path=/about&token=...`. The token is signed,
names the path, and works for an hour. Your `/api/draft` route checks it with
[`GET /public/preview/verify`](#get-publicpreviewverifytoken), switches on
draft mode, and sends the editor to the path. Never switch on draft mode
without checking the token: anyone could open that address.

**The page editor shows your site.** In TuxCMS Cloud, the page editor frames
the first address you set, through the same `/api/draft` link, so the editor
works on the real page. Three things make it work:

1. Let the dashboard frame your site. Send
   `Content-Security-Policy: frame-ancestors 'self' https://app.tuxcms.com`,
   and no `X-Frame-Options: SAMEORIGIN` or `DENY`.
2. Do not depend on a cookie to show the draft. A browser may refuse a cookie
   set inside a frame. Carry the token in the address your `/api/draft` route
   sends on to, and check it again there.
3. On the page you show the editor, load the preview script from the
   dashboard: `<script src="https://app.tuxcms.com/tuxcms-preview.js" async></script>`.
   Outside the editor it does nothing.

With the script loaded, your page is edited the way a TuxCMS theme is, on the
page itself:

| What happens | What your page does |
| --- | --- |
| The editor changes anything | `window` gets a `tuxcms:page` event. `event.detail` is `{ title, sections }`, the page as it stands, unsaved changes included. Draw the page again from it. |
| The page is saved | `window` gets a `tuxcms:saved` event. |
| A section is picked in the editor | The script scrolls to the element with `data-tuxcms-section="<key>"`. |
| Someone clicks text marked `data-tuxcms-field="<key>:<path>"` | The text is typed into where it stands, shown by a dashed line. When it is left, the editor has the new text and sends the page again. `window` gets `tuxcms:edited` first, with `event.detail.section`. |
| Someone clicks a marked photo, or its Change photo button | The editor opens the media library, and the pick comes back in `tuxcms:page`. Mark an `img` with `data-tuxcms-field`, or any element with `data-tuxcms-image="<key>:<path>"`. If your page can also play a video there, add `data-tuxcms-accepts="video"`: the library then offers MP4 and WebM files too, and the field may hold the address of one. |
| Someone clicks a link to another page of the site | The editor opens that page. Other links go nowhere. |
| Someone clicks anything else that is marked (a list item, formatted text) | The editor opens that field in its side panel. |

Text is typed on the page only where the element shows the field's own plain
text. If your page is drawn by a library that owns its elements, such as React,
draw a section afresh when it was typed into: remember the section from
`tuxcms:edited` and give it a new `key` when the next `tuxcms:page` arrives.

A section's `<key>` is its `id`, or for a section that is not saved yet, the
`key` it carries in `tuxcms:page`. `<path>` is where the field sits in the
section: `title`, `content`, `data.subheading`, `data.items.2.name`. If your
page starts listening after the script has loaded, dispatch `tuxcms:listening`
on `window` and the page is sent again.

Only mark your elements on the page you show the editor, never on the public
pages.

### GET /public/preview/verify?token=...

`{ "data": { "path": "/about" } }` for a token from Preview on site that is
still valid, otherwise `403`.

### GET /public/preview/pages?path=/services/web-design

A page by its path, whatever its status, shaped like
[the page object](#the-page-object) with only its visible sections: what it
would look like once published. An empty path is the homepage.

### GET /public/preview/posts/{slug}

A post by its address name, whatever its status, shaped like
`GET /public/posts/{slug}`, with its body and a `status` of `draft` or
`published`.

## Public forms

Both forms are throttled to 5 a minute and share two anti-spam fields:

- `website` must be absent or empty. It is a hidden field people never see.
- `form_token` should carry a token from `GET /form-token`, fetched when the
  form page opens. Submissions without one, or sent within three seconds of
  it, are treated as automated.

A submission the filter judges to be spam still answers `201` with the usual
thank you. It is stored and shown in the dashboard but not emailed.

### GET /form-token

Throttled to 30 a minute, never cached.

```json
{ "token": "1795000000.4f2c..." }
```

### POST /enquiries

| Field | Rule |
| --- | --- |
| `type` | `contact` when left out, or a kind a theme the site uses declares under `enquiries` in its `theme.json` |
| `name` | Required, up to 255 |
| `email` | Required |
| `organisation`, `phone` | Optional |
| `message` | Optional, up to 10000 |
| `consent` | Must be accepted |
| `details` | Optional object of up to 20 extra answers: short values or flat lists |
| `website`, `botcheck` | Honeypots: must be empty |
| `form_token` | From `GET /form-token`; without it the message is held as spam |
| `redirect` | Optional path on this site to send a plain form post to |

Any form can post here. Common names for the inbox's own fields are read into
them (`Name`, `Email Address`, `Phone Number`, `Company` and so on), and any
other field is kept as a detail, so `Service` arrives as `details.service`.
The fields a form written for Web3Forms carries (`access_key`, `subject`,
`from_name`) are ignored.

A request over fetch gets the JSON below. A plain HTML form post, with no
`Accept: application/json`, is sent back with a 303 to its `redirect` path,
or to the page it came from with `?sent=1` (`?sent=0` when a field was
missing).

```json
{
  "message": "Thank you. We have your details and will be in touch shortly.",
  "reference": 57
}
```

The enquiry is emailed to the `enquiry_email_<type>` setting, falling back to
`enquiry_email`, then `contact_email`.

### POST /waitlist

The waitlist form, on a site whose theme has one (`"waitlist": true` in its
`theme.json`); anywhere else it answers `404`. It keeps a list of addresses
apart from the inbox, and emails no one.

| Field | Rule |
| --- | --- |
| `email` | Required |
| `name` | Optional, up to 255 |
| `website`, `botcheck` | Honeypots: must be empty |
| `form_token` | From `GET /form-token`; without it the address is held as spam, off the list |
| `redirect` | Optional path on this site to send a plain form post to |

An address already on the list gets the same answer and no second place. Like
`POST /enquiries`, a plain HTML form post is sent back with a 303.

```json
{ "message": "Thank you. You are on the list." }
```

### POST /job-applications

Multipart, because of the CV.

| Field | Rule |
| --- | --- |
| `job` | Required: the slug of a published vacancy |
| `name`, `email` | Required |
| `phone` | Optional |
| `cover_letter` | Required, up to 10000 |
| `cv` | Required file: pdf, doc or docx, up to 5 MB |

Answers `201` with a `message` and a `reference`. The application is emailed to
the vacancy's `application_email`, falling back to the `contact_email` setting.

## Jobs

All *token*. Vacancies reach the public through the generated careers pages,
not through the API.

### GET /jobs

Newest update first. `search` matches title or location; `per_page` is 1 to 50,
default 10.

### GET /jobs/{id}
### POST /jobs
### PUT /jobs/{id}

| Field | Rule |
| --- | --- |
| `title`, `slug`, `summary` | Required. The slug is unique and uses letters, numbers, dashes and underscores |
| `status` | Required: `draft`, `published` or `closed` |
| `location`, `job_type`, `hours`, `salary`, `employment_type`, `description` | Optional text |
| `responsibilities`, `essential`, `desirable`, `benefits` | Optional lists of strings |
| `application_email` | Optional; where applications for this vacancy go |
| `published_at`, `closes_at` | Optional dates |

Publishing a vacancy with no `published_at` stamps it with the current time.
Create answers `201`.

### DELETE /jobs/{id}

Answers `204`.

## Blog

All *token*. Posts reach the public through the generated blog pages, not
through the API.

### GET /posts

Newest first, by publish date, or by last edit for drafts. `search` matches the
title or excerpt; `status` is `draft` or `published`; `tag` is a
tag's slug; `per_page` is 1 to 50, default 10.

### GET /posts/{id}
### POST /posts
### PUT /posts/{id}

| Field | Rule |
| --- | --- |
| `title` | Required |
| `slug` | Optional. Unique, letters, numbers, dashes and underscores, and not `page`, `tag` or `feed`. Left out, a new post gets one made from its title (`-2`, `-3` and so on when taken) and a saved post keeps its own |
| `status` | Required: `draft` or `published` |
| `body` | Optional HTML. It is cleaned before it is stored: only headings, paragraphs, lists, quotes, code blocks, links, images and inline emphasis survive |
| `excerpt` | Optional, up to 500 characters. A post published without one gets one written from the opening sentences of its body, headings and code left out |
| `cover_image`, `cover_image_alt` | Optional image address and its description |
| `tags` | Optional list of up to 20 names, each up to 50 characters, no two the same. Sent, it replaces the post's tags (an empty list clears them); left out, they are kept |
| `published_at` | Optional. A day (`2026-11-05`), today or earlier: today means now, an earlier day the start of that day, and a post keeps its exact moment while its day is unchanged. A full date and time is used as it is. A later day is refused (`422`) |
| `autosave` | Optional boolean, sent by the editor when a draft saves itself. Such saves keep at most one earlier version every ten minutes |
| `meta_title`, `meta_description` | Optional; what search engines are shown |

Publishing a post with no `published_at` stamps it with the current time. A
post is on the site once it is `published` and the site has been built.
Create answers `201`. The answer includes the post's public `path`, and `tags` as `{ name, slug }` pairs.

### DELETE /posts/{id}

Answers `204`.

### GET /posts/{id}/revisions

Up to the last 30 earlier states of the post, newest first, each taken just
before a save changed it: `id`, `created_at`, `author` and the `snapshot`
(title, slug, excerpt, body, cover, tags, status, publish date and search
fields). Restoring is done by saving a snapshot's fields back.

### POST /posts/preview

The post as the site would show it, as HTML, from the fields sent (those of
`PUT /posts/{id}`, all optional, plus `id` for a saved post). Nothing is saved.
The body is cleaned exactly as it is on save.

### GET /post-authors

The names posts are written under, by name. An author is only a name, not an
account.

```json
{ "data": [{ "id": 3, "name": "Ada Writer", "posts_count": 4 }] }
```

### POST /post-authors

`{ "name": "Ada Writer" }` (up to 100). A name already on the list, in any
case, gives back that author with 200 instead of adding another.

### PUT /post-authors/{id}

Rename an author; every post of theirs shows the new name. A name another
author has is refused with 422.

### DELETE /post-authors/{id}

Remove an author. Their posts stay, with no author.

A post's author is its `author_id` (one of these, or null). The account that
created the post is kept apart, as `created_by`.

### GET /post-tags

Every blog tag that is on at least one post, by name, each with its `slug` and
`posts_count`. A tag is made the first time a post is saved with it.

### PUT /post-tags/{slug}

`name` is required, up to 50 characters. Renames the tag, and its address
follows. Given the name of another tag (in any case), the two are merged: the
posts move to that tag and this one is deleted. Answers with the tag list.

### DELETE /post-tags/{slug}

Answers `204`. The tag comes off every post; the posts stay.

## Applications and enquiries

All *token*.

### GET /inbox/counts

How many enquiries, applications and waitlist sign-ups arrived since the
signed-in person last opened each screen, leaving out anything held as spam:
`{"data": {"enquiries": 2, "applications": 0, "waitlist": 1}}`. `waitlist` is
there only on a site that keeps a waitlist. Someone who has never opened a
screen counts from when their account was made.

### POST /inbox/{box}/seen

Marks `enquiries`, `applications` or `waitlist` as seen now, for the signed-in
person only. The dashboard calls it when that screen is open.

### GET /job-applications
### GET /enquiries

Newest first; `per_page` is 1 to 100, default 20. `held=1` lists only what the
spam filter is holding, and `meta.held` always carries the held count.
Enquiries also filter by `type`.

Each row includes `delivery_status` (`sent`, `failed` or `spam`) and, where the
filter flagged it, a `spam_reason`. `meta.kinds` lists the kinds of enquiry, as
`GET /enquiry-kinds` does.

### GET /waitlist

Needs `read inbox`. Who has joined, newest first; `per_page` is 1 to 100,
default 25. `q` searches the email and name, and `held=1` lists what the spam
filter is holding instead. `meta.joined` and `meta.held` carry both counts.

### GET /waitlist/export

Everyone on the list as a CSV file (`Email`, `Name`, `Joined`, `Page`), oldest
first, named `waitlist-<date>.csv`. Held addresses are left out.

### POST /waitlist/{id}/release
### DELETE /waitlist/{id}
### POST /waitlist/delete
### DELETE /waitlist/held

Put a held address on the list, remove one address, remove those in `ids` (up
to 100), or remove everything held.

### GET /theme-settings

*(token)* The settings the site's themes declare in their `theme.json`, in
groups, for the Settings screen. Values are read and saved with the ordinary
settings endpoints.

```json
{ "data": [
  { "group": "Footer", "fields": [
    { "key": "footer_notice", "label": "Footer notice", "type": "textarea", "help": null, "placeholder": null }
  ] }
] }
```

### GET /enquiry-kinds

The kinds of enquiry this site takes, for the inbox's tabs and the notification
addresses in Settings: `contact`, then those declared by the themes the site
uses, then any older kind that still holds messages.

```json
{ "data": [
  { "value": "contact", "label": "Enquiry", "plural": "Enquiries", "setting": "enquiry_email_contact" },
  { "value": "client_review", "label": "Client review", "plural": "Client reviews", "setting": "enquiry_email_client_review" }
] }
```

### GET /job-applications/{id}/cv

Downloads the CV under its original file name.

### POST /enquiries/{id}/release
### POST /job-applications/{id}/release

Sends a held submission on to the inbox after all. `422` if it is not being
held.

```json
{ "delivery_status": "sent", "message": "Sent to the inbox." }
```

## Settings

All *token*. A setting is a `key`, a `value` and a `group`.

| Endpoint | Does |
| --- | --- |
| `GET /settings` | Every setting; `?group=` narrows it |
| `GET /settings/grouped` | `{ group: { key: value } }` |
| `GET /settings/{key}` | One setting |
| `PUT /settings` | Bulk save: `{ "settings": { "site_name": "Acme", "contact_email": "hi@acme.test" } }`. One transaction; answers the full key and value map |
| `POST /settings` | Create: `key` (unique), `value`, optional `group` |
| `PUT /settings/{key}` | Update `value` and optionally `group` |
| `DELETE /settings/{key}` | Answers `204` |

The dashboard saves through the bulk endpoint.

## Media

All *token*.

### GET /media

`collection` and `search` (on name) filter; `per_page` is 1 to 100, default 15.

```json
{
  "id": 12,
  "name": "office",
  "file_name": "office.jpg",
  "mime_type": "image/jpeg",
  "size": 482113,
  "custom_properties": { "alt_text": "The studio", "caption": null },
  "url": "https://example.com/storage/12/office.jpg",
  "collection_name": "library"
}
```

### GET /media/{id}

### POST /media

Multipart.

| Field | Rule |
| --- | --- |
| `file` | Required: jpg, jpeg, png, gif, pdf, doc or docx, up to 10 MB |
| `model_type` | Optional: `Page` or `PageSection` |
| `model_id` | Required with `model_type` |
| `collection` | Optional |
| `alt_text`, `caption` | Optional |

With a model, the file attaches to that page or section. Without one, it goes
to the site-wide library, which is what the Media screen uses. Answers `201`.

### DELETE /media/{id}

Answers `204`.

## Publishing

### GET /site/status *(token)*

```json
{
  "data": {
    "last_published_at": "2026-11-24T16:41:10+00:00",
    "pending_changes": 3,
    "has_output": true
  }
}
```

### POST /site/publish *(token)*

Rebuilds the static site and waits for it. Throttled to 10 a minute.

```json
{
  "data": {
    "pages": 9,
    "files": 14,
    "pruned": 1,
    "last_published_at": "2026-11-24T16:41:10+00:00"
  },
  "message": "Site published."
}
```

`409` if a build is already running, `500` with the reason if the build fails.
A failed build leaves the live site as it was.

## Health

`GET /health` answers `{"status": "ok", "version": "1.0.0"}`. Laravel's own
check is at `/up`, outside `/api/v1`.

## Users and roles

| Role | Permissions |
| --- | --- |
| admin | all of them |
| editor | `edit pages`, `edit blog`, `manage jobs`, `read inbox`, `manage media`, `publish site` |
| author | `edit pages`, `edit blog`, `manage media` |
| viewer | none |

Without `publish site`, a new page or post may only be a draft, and an existing
one keeps its status (`422` on `status` otherwise).

The overall admin (`TUXCMS_OWNER_EMAIL`) passes every check, and its role
cannot be changed nor the account removed.

### GET /users *(manage users)*

Everyone who can sign in, with `roles` (each with its `description` and
`permissions`) and `permissions` (each with its `description`).

### POST /users *(manage users)*

```json
{ "name": "Ada Okafor", "email": "ada@example.com", "password": "a-long-password", "role": "author" }
```

`201` with the new account. Pass the starting password on to them.

### PUT /users/{id} *(manage users)*

`{ "role": "editor" }` and/or `{ "name": "…" }`. `422` on `role` when it is the
overall admin, your own account, or the last admin.

`{ "password": "…" }` (at least 8) sets a new password and signs the account
out everywhere, except the session making the change when it is your own.
`422` on `password` when it is the overall admin's and you are not them; the
control panel, run by the overall admin, may set it.

### DELETE /users/{id} *(manage users)*

Removes the account and signs it out. `422` on `user` when it is the overall
admin, your own account, or the last admin.

## Control panel

See ARCHITECTURE.md, "The control panel".

### On every site, signed by the panel

Each request carries `X-Tux-Timestamp` (Unix seconds), `X-Tux-Nonce` (random,
used once) and `X-Tux-Signature`:
`hex(hmac_sha256(TUXCMS_FLEET_KEY, timestamp + "\n" + nonce + "\n" + METHOD + "\n" + path + "\n" + sha256(body)))`.
Here `path` is below the site root with no leading slash, such as
`api/v1/fleet/status`. An unsigned, wrong, stale (over five minutes) or
repeated request gets `404`, as does every request to a site with no key.

#### GET /fleet/status

```json
{ "data": { "name": "Crystal", "url": "https://crystal.example", "release": "1322dda0 2026-11-29",
  "php": "8.3.14", "laravel": "12.0.0", "theme": "crystal", "last_published_at": "2026-11-29T10:00:00+00:00",
  "unpublished_changes": false, "pages": 12, "posts": 4, "people": 3, "enquiries_this_month": 9,
  "api_keys": [{ "name": "acme.com", "kind": "content", "requests": 1240,
    "last_used_at": "2026-11-29T09:58:00+00:00", "last_origin": "www.acme.com" }],
  "owner": "admin@codurou.com", "owner_signed_up": true, "checked_at": "2026-11-29T10:05:00+00:00" } }
```

`api_keys` is how each of the site's API keys is used, most recently used
first. The keys themselves never come through.

#### POST /fleet/entry

`{ "data": { "url": "https://crystal.example/admin/enter#code=…", "created_owner": false } }`.
The code works once, for a minute. `409` when the site has no overall admin set.

#### POST /fleet/update

Queues an update to the latest release; the site's cron carries it out. `202`
with the update state. The status's `update` field shows how it went.

### POST /fleet/join

On the panel, no sign-in. `{ "code", "url", "name", "key" }` from
`php artisan fleet:join`. `201` once the panel has reached the site with that
key; `422` if the code is spent or expired, or the site cannot be reached.

### POST /auth/enter

`{ "code": "…" }` from an entry link. It returns the same response as
`/auth/login`, or `401` once the code is spent or has expired. It is limited to
ten requests a minute.

### On the panel, for its overall admin *(token)*

These routes exist only where `TUXCMS_FLEET_PANEL=true`; elsewhere they return
`404`. Any account other than the overall admin gets `403`.

| Method | Path | |
|---|---|---|
| GET | /deployments | Every site, and `panel.release` |
| POST | /deployments | `{ "name", "url", "key" }`; `422` on `url` if the site cannot be reached or turns the key away |
| PUT | /deployments/{id} | Any of the same; an empty `key` keeps the current one |
| DELETE | /deployments/{id} | Forgets the site; the site itself is untouched |
| POST | /deployments/{id}/check | Asks the site again and keeps the answer, or the error |
| POST | /deployments/check | Checks every site |
| POST | /deployments/join-code | `201` with a one-time `code` and the `command` to run on the new site |
| POST | /deployments/{id}/upgrade | Asks that site to update to the latest release (`202`) |
| POST | /deployments/self-update | Asks this panel to update itself (`202`) |
| POST | /deployments/upgrade | Asks every site behind the latest release to update, then this panel if it is behind (`202`, or `200` when nothing was). Gives every deployment in `data`, the names `asked`, those that could not be asked in `failed` (`id`, `name`, `message`) and the panel's update in `panel` |
| GET | /deployments/people | Everyone who signs in, on the panel and every site, each with `site_id` (`null` for the panel); `sites` lists each with its `error` if it did not answer |
| POST | /deployments/{id}/enter | `{ "data": { "url", "created_owner" } }`; `502` when the site does not answer |

A deployment comes back as `{ id, name, url, status, same_release, behind, error, checked_at }`. `GET /deployments` also gives `panel.latest` (the latest release) and `panel.update`.
`status` is the site's last good answer and `error` the latest failure.
The key is never returned.
