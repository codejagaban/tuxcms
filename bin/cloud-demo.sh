#!/usr/bin/env bash
#
# Try TuxCMS Cloud on throwaway data: sign up, name a site, invite people and
# read its content through the API, the way a customer would.
#
# It runs with cloud mode on, on one port: the dashboard at /admin and the API
# at /api. It uses its own SQLite database and uploads directory, so the real
# content in .env's database and the other demo are left alone. Mail is
# written to storage/logs/laravel.log, so the sign-up confirmation link is
# there.
#
#   bin/cloud-demo.sh            start it
#   bin/cloud-demo.sh --fresh    wipe the cloud demo data and start again
#
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${DEMO_PORT:-8092}"
export APP_ENV=local
export APP_URL="http://127.0.0.1:${PORT}"
export SITE_URL="http://127.0.0.1:${PORT}"
export TUXCMS_CLOUD=true
export DB_CONNECTION=sqlite
export DB_DATABASE="$PWD/database/cloud-demo.sqlite"
export PUBLIC_DISK_ROOT="$PWD/storage/app/cloud-demo-public"
if grep -qE '^RESEND_API_KEY=.+' .env 2>/dev/null; then
    export MAIL_MAILER=resend
else
    export MAIL_MAILER=log
fi
export SESSION_DRIVER=file
export CACHE_STORE=file
export QUEUE_CONNECTION=sync

if [[ "${1:-}" == "--fresh" ]]; then
    rm -f "$DB_DATABASE"
    rm -rf "$PUBLIC_DISK_ROOT"
fi

if [[ ! -f public/admin/index.html ]]; then
    echo "Building the dashboard..."
    npm --prefix dashboard run build
fi

touch "$DB_DATABASE"
php artisan migrate --force

echo
echo "  Dashboard  http://127.0.0.1:${PORT}/admin  (create an account there)"
echo "  API        http://127.0.0.1:${PORT}/api/v1"
echo "  Mail       ${MAIL_MAILER/log/storage/logs/laravel.log}"
echo

exec php -S "127.0.0.1:${PORT}" -t public public/dev-router.php
