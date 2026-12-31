# Twill

A catalog of the clothes you own. Add items by hand, browse them by category or brand, search, and export to CSV. Each user has a private account.

Built with Next.js, TypeScript, Postgres and Docker Compose.

## Run on a server

```sh
cp .env.example .env   # set PGPASSWORD
docker compose up -d --build
```

Point your HTTPS reverse proxy at `127.0.0.1:3000`, passing the original `Host` header. Create your account, then set `ALLOW_SIGNUPS=false` in `.env` and run `docker compose up -d`.

On a trusted home network without HTTPS, set `APP_PORT=3000` and `COOKIE_SECURE=false` instead of using a proxy. Passwords then travel unencrypted.

Updating an older install? Read [UPGRADING.md](UPGRADING.md) first.

## Develop

Needs Node 26 or later.

```sh
cp .env.example .env   # set PGPASSWORD
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db
npm install
npm run db:migrate
npm run dev
```

A pre-commit hook runs Biome on staged files. `npm install` sets it up. Run `npm run format` to fix what Biome can.

## Maintain

Back up the database:

```sh
docker compose exec -T db pg_dump -U twill twill > backup.sql
```

Give a user a new random password (the app does not send email):

```sh
docker compose exec app node scripts/reset-password.ts person@example.com
```
