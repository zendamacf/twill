# twill

## 1.2.0

### Minor Changes

- b45432d: Adding clothes is quicker: "Save and add another" starts the next item with the same brand and category, and the size starts as the one you last used in that category.
- 518f3da: The brand field is now a dropdown of the brands you already have, which you can search or add to.
- 3588099: Import clothes from a CSV file with the same columns as an export. Rows that are invalid or that you already have are skipped, and can be downloaded to correct.

## 1.1.0

### Minor Changes

- 1ba3339: Report errors and performance traces to Sentry. The server and the browser send them to the maintainer's Sentry project, and they can include page addresses with their searches.
- 64480c6: Optional Umami analytics: set `UMAMI_WEBSITE_ID` and `UMAMI_HOST_URL` to turn it on. Docker Compose users also need the updated `docker-compose.yml`.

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
