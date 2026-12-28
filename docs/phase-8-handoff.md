# Handoff to a cloud session: phase 8

Read `CLAUDE.md` and `docs/Prompt Claude Code - application chaudières.md` first. Phases 1 to 7 are done, and the user approved phase 7. Do **phase 8 only**, then report in simple English and wait for approval.

## How to work
- Work on the branch `phase-8`. Commit and push often. Do not merge into `main`.
- There is no `.env` in Git. Create one from `.env.example` with throwaway values, and never commit it.
- If Docker is not available, install PostgreSQL locally and create the databases `chaudiere` and `chaudiere_test`. Install the Playwright browser.
- Before changing anything, run every check. Expected: 171 unit tests, 75 database tests, 22 browser tests, plus typecheck, lint and build.

## To deliver
1. **Backup button:** one file with all the data, from a route that starts with `await refuserSiAnonyme()`. Do not depend on `pg_dump` being on Render. Decide whether the login account is in the file, and tell the user.
2. **Restore:** check the file and its version before anything, ask for confirmation, replace everything in one transaction, and **reset the PostgreSQL id sequences**. Test the whole round trip: backup, empty, restore, compare every table, then create a new project.
3. **Render:** `render.yaml` and a step-by-step deployment guide, with no secret in them. Apply migrations during deployment. Never set `DATE_SIMULEE` online. Check Render's current documentation for what the plan supports.
4. **User guide in French**, short.
5. The "Also test" list of section 9 of the specification: check that each item has a test.

## Limits
- You cannot put the app online: that needs the user's own Render and database accounts. Do not create accounts or paid resources. The choice of database provider is the user's.
- `npm audit` reports problems that come with ExcelJS and Prisma. Do not run `npm audit fix --force`: Prisma is held at 7 on purpose.
