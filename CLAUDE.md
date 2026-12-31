# Twill

A catalog of the clothes you own, with a private account per user. Next.js, TypeScript, Postgres, Drizzle. Setup and deployment are in `README.md`.

## Commands

Use Node 26 or later (`nvm use`).

- `npm run dev`: start the app (needs Postgres and `.env`)
- `npm run typecheck`: check types
- `npm run lint`: check lint and formatting with Biome
- `npm run format`: apply Biome's safe fixes and formatting
- `npm test`: run the unit tests (no database needed)
- `npm run test:coverage`: run them with a coverage report in `coverage/`
- `npm run test:db`: run the tests that need Postgres and the `PG*` variables (`*.db.test.ts`)
- `npm run build`: production build
- `npm run db:generate`: create a migration from `lib/schema.ts`
- `npm run db:migrate`: apply migrations
- `npm run changeset`: describe a change for the changelog (interactive)
- `npm run changeset:version`: update `CHANGELOG.md` and the version from the pending changesets

## Conventions

- This Next.js version may differ from what you know. Read the relevant guide in `node_modules/next/dist/docs/` before writing Next.js code.
- Every item query filters by `userId`. This keeps accounts private.
- `lib/schema.ts`, `lib/password.ts` and `lib/items.ts` are loaded directly by Node in scripts: import only from packages (types can come from anywhere), and use no TypeScript that needs compiling.
- Read each generated migration before committing it, and never edit one that has already run.
- Add a changeset in `.changeset/` for each change that users or server operators will notice. Don't edit `CHANGELOG.md` by hand.

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org/): `type(optional scope): description`, such as `feat: add colour to items` or `fix(export): quote line breaks`.

Common types: `feat`, `fix`, `docs`, `refactor`, `test`, `build`, `ci`, `chore`. Mark a breaking change with `!` after the type or scope, or with a `BREAKING CHANGE:` footer.
