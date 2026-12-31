# Twill

[![Coverage](https://codecov.io/gh/zendamacf/twill/graph/badge.svg)](https://codecov.io/gh/zendamacf/twill)

A catalog of the clothes you own. Add items with up to six photos each, uploaded or copied from a product page. Browse them by category or brand, search, and import or export CSV. Each user has a private account.

![The catalog, grouped by category](docs/catalog.png)

![The page to edit an item](docs/item.png)

Built with Next.js, TypeScript, Postgres and Docker Compose.

## Run on a server

```sh
cp .env.example .env   # set PGPASSWORD, APP_DB_PASSWORD and ALLOW_SIGNUPS=true
docker compose up -d --build
```

Point your HTTPS reverse proxy at `127.0.0.1:3000`, passing the original `Host` header and allowing request bodies of 10 MB (nginx allows only 1 MB unless you set `client_max_body_size 10m`). Create your account, then set `ALLOW_SIGNUPS=false` in `.env` and run `docker compose up -d`. Sign-ups are closed unless it is `true`.

Login and sign-up are rate-limited by client address, taken from the last entry of `X-Forwarded-For`. Have the proxy set it (nginx: `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`), or all users share one limit. With several proxies in a row, the last one must pass on the client's address. Without a proxy, a client can forge the header and get around the limits.

The app connects to Postgres as `twill_app`, which can read and write rows but not change the database. Each time it starts, it first applies migrations as the owner, `twill`, and removes the owner's password from the server's environment.

To count page views with [Umami](https://umami.is), set `UMAMI_WEBSITE_ID` to the website's ID and `UMAMI_HOST_URL` to the address Umami is served from, such as `https://stats.example.com`, then run `docker compose up -d`. Analytics are off unless both are set. Query strings, which hold catalog searches, are not sent.

Twill reports errors and performance traces from the server and the browser to the maintainer's [Sentry](https://sentry.io) project, including from the published Docker image. These can include page addresses with their searches, and error messages that quote data. To use your own project, change the DSN in `sentry.server.config.ts` and `instrumentation-client.ts`, and the `org` and `project` in `next.config.ts`, then build the image yourself.

To install Twill as an app, open it in the browser and choose "Install" or "Add to Home Screen". This needs HTTPS. The app needs a connection to the server, and keeps nothing for use offline.

Each user can keep up to 5000 items and 1 GB of photos.

On a trusted home network without HTTPS, set `APP_PORT=3000` and `COOKIE_SECURE=false` instead of using a proxy. Passwords then travel unencrypted.

Updating an older install? Read [UPGRADING.md](UPGRADING.md) first.

## Develop

Needs Node 26 or later.

```sh
cp .env.example .env   # set PGPASSWORD and ALLOW_SIGNUPS=true
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db
npm install
npm run db:migrate
npm run dev
```

A pre-commit hook runs Biome on staged files. `npm install` sets it up. Run `npm run format` to fix what Biome can.

## Test

```sh
npm test               # run the unit tests once
npm run test:watch     # run them again as files change
npm run test:coverage  # also report coverage
```

These tests need no database or network. Test files sit next to the code they cover, as `*.test.ts` or `*.test.tsx`. The coverage report prints in the terminal, and `coverage/index.html` shows it line by line. CI sends this report and the one from the database tests to [Codecov](https://codecov.io/gh/zendamacf/twill), which the badge at the top shows.

`npm run test:db` checks against a real database that logging in works and that one account cannot reach another's data. It reads the `PG*` variables, needs the migrations applied, and deletes the users it creates:

```sh
set -a && . ./.env && set +a
npm run test:db
```

## Release

[Changesets](https://changesets.dev) builds `CHANGELOG.md` and sets the version number. With each change that users or whoever runs the server will notice, run `npm run changeset`, pick the bump, describe the change, and commit the file it writes to `.changeset/` along with the code.

To release, run `npm run changeset:version`. It moves those descriptions into `CHANGELOG.md`, deletes the files and updates the version. Commit the result. Nothing is published to npm.

Then tag that commit with the new version and push the tag:

```sh
git tag v1.2.3
git push origin v1.2.3
```

For readable stack traces in Sentry, the repository needs a `SENTRY_AUTH_TOKEN` secret, which lets the build upload source maps.

GitHub Actions builds the Docker image and publishes it to `ghcr.io/zendamacf/twill`, tagged `v1.2.3` and `latest`. A pre-release tag such as `v1.2.3-rc.1` leaves `latest` alone.

## Maintain

Back up the database, which includes the photos, so the file grows as you add them:

```sh
docker compose exec -T db pg_dump -U twill -Fc twill > backup.dump
```

Restore a backup, replacing what is in the database. On a new server, run `docker compose up -d --build` first, so that the `twill_app` role exists:

```sh
docker compose stop app
docker compose exec -T db pg_restore -U twill -d twill --clean --if-exists --exit-on-error --single-transaction < backup.dump
docker compose up -d
```

Photos are stored at up to 800 pixels. Versions up to 1.2.0 stored up to 1200. To shrink the older ones, back up the database first, because this can't be undone:

```sh
docker compose exec app node scripts/shrink-photos.ts
```

Postgres uses the freed space again for new photos. To return it to the disk instead, run this at a quiet time, because it stops the app from reading photos until it ends:

```sh
docker compose exec db psql -U twill -d twill -c 'VACUUM FULL item_photos'
```

Give a user a new random password (the app does not send email):

```sh
docker compose exec app node scripts/reset-password.ts person@example.com
```

## Licence

Twill is available under the [MIT License](LICENSE).
