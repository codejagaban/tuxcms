# Deploying TuxCMS to Spaceship shared hosting

One CMS install serves one business website. The Laravel app, the admin
dashboard and the generated static site all live under a single domain:

```
~/tuxcms/                     the Laravel app
  public/                     <- the document root
    index.html                generated homepage
    about/index.html          generated pages
    sitemap.xml  robots.txt  404.html
    admin/                    the dashboard SPA (built, not tracked in git)
    build/                    compiled site CSS (built, not tracked in git)
    storage -> ../storage/app/public   uploaded media
    index.php                 Laravel, reached only by /api and /up
```

`public/.htaccess` is what makes this work. Requests matching a real file or
directory are served straight off disk, so a visitor reading the site never
starts PHP. Only `/api/*` and `/up` reach Laravel. Anything else returns a real
404 that renders the generated `404.html`.

---

## What you need from Spaceship

| Requirement | Why |
|---|---|
| **PHP 8.3+** | `spatie/laravel-permission` and `spatie/laravel-translatable` both require it. Set it in cPanel > MultiPHP Manager *before* uploading; the default is often older. |
| MySQL database | content storage |
| SSH access | running `composer`, `artisan`, and creating the media symlink |
| Cron | routine jobs: clearing held spam, updates |
| Ability to set the domain's document root | pointing the domain at `public/` |

Check the PHP version, SSH and document-root items before you start. The PHP
version is the one that fails loudly and confusingly if you get it wrong, and
the other two decide which of the layouts in step 3 you use. If your plan has no
SSH, see "Without SSH" at the end.

---

## 1. Build the release locally

Shared hosting has no Node and usually no Composer, so the builds happen here:

```bash
bin/build-release.sh ~/Desktop/tuxcms-release
```

That compiles the site CSS and the dashboard, copies the app into a *separate*
directory, and installs production-only dependencies there. Your working tree
keeps its dev dependencies and stays testable. The script refuses to finish if a
`.env` ends up in the release.

## 2. Upload

Zip the release directory and upload it to `~/tuxcms` via cPanel's File Manager
(or rsync it over SSH). Extract it there.

`vendor/`, `public/build/` and `public/admin/` are gitignored but they must be
in the upload — they are exactly what the server cannot build for itself.

## 3. Point the domain at `public/`

The app directory must not be web-accessible; only `public/` is. Pick whichever
your plan supports, in this order:

**a. Set the document root (preferred).** In cPanel → Domains, set the domain's
document root to `tuxcms/public`.

**b. Symlink.** Over SSH:

```bash
rm -rf ~/public_html && ln -s ~/tuxcms/public ~/public_html
```

**c. Neither is available.** Leave the app at `~/tuxcms`, move the *contents* of
`tuxcms/public` into `~/public_html`, and edit the two `require` paths in
`~/public_html/index.php` to point at `../tuxcms/`. Then set
`SITE_OUTPUT_PATH=/home/USER/public_html` in `.env` so publishing writes to the
right place. This works but leaves you maintaining two directories; prefer (a).

## 4. Create the database

cPanel → MySQL Databases. Create a database and a user, and grant that user all
privileges on it. Note the *prefixed* names cPanel generates
(`cpaneluser_tuxcms`), not what you typed.

## 5. Configure `.env`

Copy `.env.example` to `.env` on the server and set:

```ini
APP_NAME="Your Business"
APP_ENV=production
APP_DEBUG=false
APP_URL=https://yourdomain.com
SITE_URL=https://yourdomain.com

DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_DATABASE=cpaneluser_tuxcms
DB_USERNAME=cpaneluser_tuxcms
DB_PASSWORD=the-password-you-set

FILESYSTEM_DISK=public
```

**`APP_ENV=production` is not optional.** Outside production every generated
page ships `<meta name="robots" content="noindex, nofollow">` and `robots.txt`
disallows everything — a deliberate guard so staging builds never get indexed.
Leave it as `local` and your live site will never appear in Google.

`SITE_URL` is equally load-bearing: the build runs from the CLI where there is
no request host, so canonical tags, Open Graph URLs, JSON-LD and the sitemap all
read it. Getting it wrong points every canonical at the wrong domain. It also
picks the one address visitors are sent to: the bare domain, or `www` when
`SITE_URL` is on `www` (the build leaves a `.canonical-www` marker that
`public/.htaccess` reads, so nothing is edited by hand).

Then generate a key and cache the config:

```bash
cd ~/tuxcms
php artisan key:generate
php artisan config:cache && php artisan route:cache
```

Re-run `config:cache` after any later `.env` edit, or the change is ignored.

## 6. Migrate, link media, create your login

```bash
php artisan migrate --force
php artisan storage:link          # media is served from public/storage
php artisan user:create --role=admin   # prompts for name, email, password
```

If `storage:link` is blocked, copy `storage/app/public` to `public/storage`
instead and re-copy after uploads — but check first, most cPanel hosts allow it.

## 7. Permissions

```bash
chmod -R 775 storage bootstrap/cache
```

## 8. Publish the site

```bash
php artisan site:build
```

This writes the HTML into `public/`. Load `https://yourdomain.com` — you should
see the generated homepage, not Laravel.

## 9. Cron for routine jobs

The routine jobs run from cron. In cPanel → Cron Jobs, once a day at 03:10:

```
10 3 * * * cd /home/USER/tuxcms && php artisan schedule:run >> /dev/null 2>&1
```

Laravel's scheduler decides what runs then: the spam prune, and any update the
control panel asked for that could not start on its own. The site itself is
built when something is published, never on a timer, and updates start the
moment you press Update.

---

## Verify

```bash
curl -sI https://yourdomain.com/                    # 200
curl -s  https://yourdomain.com/ | grep -c 'name="robots"'   # 0 in production
curl -sI https://yourdomain.com/nope                # 404, themed page
curl -sI https://yourdomain.com/admin/              # 200
curl -s  https://yourdomain.com/robots.txt          # Allow, plus sitemap URL
curl -s  https://yourdomain.com/sitemap.xml | head
```

Then log in at `https://yourdomain.com/admin/`, edit a page, hit **Publish**, and
confirm the change appears on the public URL.

---

## Updating later

Content changes need no deployment — edit and hit Publish.

For code changes: re-run `bin/build-release.sh`, upload, then

```bash
php artisan migrate --force
php artisan config:cache && php artisan route:cache
php artisan site:build
```

`site:build` only ever removes files recorded in its own manifest, so
`admin/`, `build/`, `storage/`, `index.php` and `.htaccess` are never at risk.

---

## Managing every deployment from the control panel

One install can be the control panel for all the others. Its overall admin
sees a Deployments screen: every site, whether it answers, when it was last
published, its content, which build it runs, and an Open button that signs
into that site's dashboard as its overall admin, with no password.

**On the panel install**, add to `.env`:

```
TUXCMS_FLEET_PANEL=true
```

**To add a site**, choose Add site in the panel. It shows a one-line command
with a one-time code; run it in the site's folder on its server:

```bash
php artisan fleet:join https://tuxcms.com join_…
```

The site makes its fleet key (written to `.env`), hands the panel its address,
name and key, and appears on the Deployments screen once the panel has reached
it. The code works once and lasts a day. The site's `APP_URL` must be its public
address first.

Without a code, run `php artisan fleet:key` on the site, then choose Add site →
Enter a key instead, and paste the key it prints.

How the link is kept safe:
- The panel signs every request with the site's key. A site answers only a
  signature that is right, under five minutes old and not used before.
- Everything else gets a plain `404`, and a site with no key has no panel
  endpoints at all.
- The keys are stored encrypted in the panel's database.
- Open asks the site for a sign-in code that works once and lasts a minute.
  It travels in the address fragment, so it never reaches a server log.
- The first Open makes the overall admin's account (`TUXCMS_OWNER_EMAIL`) on
  that site if it is not there yet, with a password nobody knows.

To cut a site off from the panel, run `php artisan fleet:key --force` there (or
remove `TUXCMS_FLEET_KEY` from its `.env`) and run `config:cache` again.

Each release made by `bin/build-release.sh` carries a `RELEASE` file with its
commit and date.

### A new site in one command

On the server, with the domain connected (its folder made by Spaceship) and a
MySQL database created:

```bash
cd ~ && curl -fsSLO https://github.com/codejagaban/tuxcms/releases/latest/download/tuxcms.zip
unzip -q tuxcms.zip && rm tuxcms.zip && mv tuxcms newclient-app && cd newclient-app
/usr/local/bin/php -q artisan tuxcms:install --url=https://newclient.com \
    --db-name=acct_newclient --db-user=acct_newclient \
    --docroot=~/newclient.com --package=~/newclient-theme --seed=NewclientContentSeeder \
    --panel=https://tuxcms.com --code=join_…
```

It writes `.env`, makes the app key, migrates, links the uploads, installs the
theme package and its starting content, builds the site, points the domain's
folder at `public/`, adds the daily cron line, joins the panel with the code
from its Add site, and asks for the overall admin's password. The database
password is asked for when it is not given; add `--mail-host=mail.spacemail.com
--mail-user=website@newclient.com` for real mail. Leave out `--package` for the
stock Shopfront theme. Run `php artisan tuxcms:install --help` for every option.

### Client themes as packages

Every site runs the same TuxCMS. A client's own design lives in its own
repository as a theme package (like `horeb-theme` or `fine-flow-theme`): its
files sit at the paths they take inside TuxCMS (`resources/views/site/themes/<name>`,
`public/themes/<name>`, any helper under `app/`, seeders under `database/`).
Install one on a site with:

```bash
php artisan theme:install /path/to/package --name=<name>
```

The site keeps a copy under `storage/app/theme-packages/<name>` and puts it
back after every update. Run it again with a newer checkout to update the
theme; files the new version no longer has are removed.

### Releases and updates

Publish a release from a clean, pushed `main`:

```bash
bin/publish-release.sh
```

It builds the app and puts `tuxcms-<commit>.zip` and its SHA-256 on a GitHub
release tagged `release-<commit>`, marked latest. The Deployments screen then
shows which sites are behind, with an Update button for each and one for the
panel itself.

Update starts the work at once: the site runs `php artisan tuxcms:update --queued`
in a background process of its own, outside the web request and its time limit,
so the screen shows it starting within seconds. If a host will not let a web
request start a process, the update waits for the site's next
`schedule:run`, which picks it up:

1. download the latest release and check its SHA-256;
2. unpack it beside the app as `<app>.next`;
3. copy over `.env` and `storage/app` (uploads and theme packages), and put the
   theme packages back in;
4. check it boots, then swap: the app becomes `<app>.previous`;
5. migrate, cache and rebuild the site;
6. once all of that has passed, delete `<app>.previous`.

If anything after the swap fails, the old code is swapped back (a migration
that already ran is kept) and the new code is left as `<app>.failed` to look at. The site's status on the Deployments screen shows
how the last update went. `php artisan tuxcms:update` runs one by hand, and
`--check` says which release a site runs and which is the latest.

The web root must point at `<app>/public` by path (or a symlink to it), so the
swap needs no change to the domain. The Deployments screen shows each site's build and marks
those that differ from the panel's.

---

## Without SSH

Everything above except `composer`, `artisan` and `ln` can be done through
cPanel. To work around the rest:

- **Composer**: run `composer install --no-dev --optimize-autoloader` locally and
  upload `vendor/`.
- **`key:generate`**: generate a key locally with `php artisan key:generate
  --show` and paste it into the server's `.env` as `APP_KEY`.
- **`migrate`**: export your local schema with `mysqldump --no-data` and import
  it through phpMyAdmin. Import the `migrations` table's rows too, or a later
  `migrate` will try to re-run everything.
- **`storage:link`**: use layout (c) above and copy `storage/app/public` into
  `public_html/storage`.
- **`user:create`**: create the row by hand in phpMyAdmin with a bcrypt hash,
  then give it the admin role in `model_has_roles`. Using the overall admin's
  email (`TUXCMS_OWNER_EMAIL`) makes it an admin on the next `migrate`.
- **`site:build`**: this one you cannot avoid. Add it as a cron job set to run
  once, or use cPanel's "Terminal" if the plan includes it.

Without a shell, publishing depends entirely on cron, so confirm cron works
before relying on it.

---

## Reserved page slugs

`admin`, `api`, `build`, `storage` and `up` are real directories in the docroot,
so the CMS refuses them as top-level page slugs — a page at `/admin` would
otherwise overwrite the dashboard on the next publish. Nested pages are fine:
`/about/admin` is just a subdirectory. The list lives in `config/site.php`.
