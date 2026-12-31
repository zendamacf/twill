---
"twill": minor
---

The app applies database migrations itself when it starts, replacing the `migrate` service. To update, run `docker compose up -d --build --remove-orphans`.
