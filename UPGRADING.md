# Upgrading an older install

A new install does not need any of this.

## Give the app its own database password

Add `APP_DB_PASSWORD` to `.env`, with a value that differs from `PGPASSWORD` (`openssl rand -hex 24`). Then run `docker compose up -d --build`.

## Upgrade from Postgres 17

Postgres 18 cannot read Postgres 17 data, so move it with a dump. Do this with the old version still running, before you update the Compose file:

```sh
docker compose stop app
docker compose exec -T db pg_dump -U twill twill > backup.sql
```

Check that `backup.sql` holds your data, because the next step deletes the old database. Then update the files and run:

```sh
docker compose down -v --remove-orphans
docker compose up -d --wait db
docker compose exec -T db psql -U twill -d twill -v ON_ERROR_STOP=1 < backup.sql
```

If the database was also created before Drizzle, follow the next section now. Then start the app with `docker compose up -d --build`.

## Upgrade a database created before Drizzle

Run this once, before you start the new version. It records the first migration as applied, so that Drizzle does not try to create the tables again.

```sh
docker compose exec -T db psql -U twill twill <<'SQL'
BEGIN;
CREATE SCHEMA drizzle;
CREATE TABLE drizzle.__drizzle_migrations (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at bigint);
INSERT INTO drizzle.__drizzle_migrations (hash, created_at) VALUES ('5b133b4a5b470e342d0441f674bde322ec2c49b18ab53acd87842ae24f7e1cad', 1798705449759);
DROP TABLE schema_migrations;
COMMIT;
SQL
```
