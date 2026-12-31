# twill

## 1.0.1

### Patch Changes

- 402e19b: The app applies database migrations itself when it starts, replacing the `migrate` service. To update, run `docker compose up -d --build --remove-orphans`.

## 1.0.0

### Major Changes

- First release of Twill, a catalog of the clothes you own.
  - A private account for each user. Sign-ups are closed unless `ALLOW_SIGNUPS` is `true`.
  - Record each item's brand, name, category, colour, size, fit, purchase date and notes.
  - Add up to six photos per item, uploaded or imported from a product page or image link.
  - Browse by category or brand, search, and export to CSV.
  - Up to 5000 items and 1 GB of photos per user.
  - Run it with Docker Compose behind an HTTPS reverse proxy. See the README for setup. The published Docker image can't yet set up or migrate a database by itself.
  - If you ran Twill before this release, read UPGRADING.md first. You need a new `APP_DB_PASSWORD` setting.
