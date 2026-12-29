# Planification des chaudières

Production planning for a boiler workshop. The rules are in `CLAUDE.md`.

- Put it online: `docs/deployment.md`
- Guide for the user (French): `docs/guide-utilisateur.md`

## Start on this computer

Needs Node.js 24 and Docker Desktop (running).

```
npm install
copy .env.example .env      (first time only: then fill in the email and password)
npm run db:up               starts the local database
npm run db:deploy           creates or updates the tables
npm run compte:creer        creates the account, or changes its password
npm run exemple:charger     optional: 12 workers, 4 machines, the model and the tracked project P-2027-001
npm run exemple:supprimer   removes that example
npm run exemple:supprimer-projet   removes only the example project and its validated days
npm run dev                 opens the app on http://localhost:3000
```

To try "Suivi du jour" on the example (tracked in January 2027), add `DATE_SIMULEE="2027-01-13"` to `.env`, restart `npm run dev`, and remove the line afterwards.

## Checks

```
npm run typecheck
npm run lint
npm test                    unit tests
npm run test:db             database tests (needs "npm run db:up" and the chaudiere_test database)
npm run build
npm run test:e2e            browser tests, on a separate database (needs the build)
```

The browser tests need, once: `npx playwright install chromium` and
`docker compose exec db createdb -U chaudiere chaudiere_test`.
