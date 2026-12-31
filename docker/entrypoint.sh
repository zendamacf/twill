#!/bin/sh
set -eu

# Migrations and the app's role need the database owner, which the server itself must not use.
if [ -n "${DB_OWNER_PASSWORD:-}" ]; then
  echo "Running database migrations..."
  (
    export APP_DB_PASSWORD="$PGPASSWORD" PGUSER=twill PGPASSWORD="$DB_OWNER_PASSWORD"
    node scripts/migrate.ts
    node scripts/create-app-role.ts
  )
fi

# The command that follows does not get the owner's password.
unset DB_OWNER_PASSWORD
exec "$@"
