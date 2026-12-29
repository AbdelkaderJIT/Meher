# Planification de production : fabricant de chaudières

Web app for one user, the production manager of a boiler workshop. They assign the workers; **the app calculates the dates and never chooses or changes a worker by itself.**

The full specification is `docs/Prompt Claude Code - application chaudières.md`. This file keeps its rules plus the decisions taken since. If they differ, this file wins.

## Working with the user
- Talk in **simple English**. Everything visible in the app is in **French**, with the exact labels of the specification. Code comments are in English.
- **One phase at a time.** At the end of each: run all tests, commit, say in simple words what works, how to try it and what is missing, then **wait for approval**.
- Never say something works without having run it. Never change an expected test value to make a test pass: stop and explain.
- Not in this version: stock, purchasing, invoicing, worker accounts, automatic choice of workers.

Phases: 1 base, login, layout · 2 planning engine and tests, no screens · 3 Paramètres and Modèles · 4 Projets, assignment, Gantt · 5 Suivi du jour, temps perdu · 6 Charge, Qui fait quoi, Tableau de bord, alerts, preview · 7 Excel · 8 backup, Render, French guide.

## Commands
`npm run db:up` (local PostgreSQL in Docker, port 5433) · `db:deploy` (apply migrations) · `compte:creer` · `exemple:charger` / `exemple:supprimer` / `exemple:supprimer-projet` · `dev` · `typecheck` · `lint` · `test` (Vitest) · `test:db` (database rules, on `chaudiere_test`) · `build` then `test:e2e` (Playwright, port 4300, database `chaudiere_test`)

## Technical rules
- Next.js App Router, strict TypeScript, PostgreSQL, Prisma 7 with migrations, Tailwind, ExcelJS on the server (never stored on disk). Host: Render; database on Neon (Frankfurt) through `DATABASE_URL`, pooled address, standard `pg` driver (long-running server). Table changes use the address without `-pooler`, derived in `src/lib/url-base.ts`: never read a second variable for it, or tests would change the Neon database. Tests stay on the local Docker database. `.env.local-docker` holds the local settings used before Neon.
- Next.js documentation of the installed version: `node_modules/next/dist/docs/`. Read it before using an API you are not sure of.
- Versions held back on purpose: Prisma 7 (8 has no matching stable `@prisma/client` and a new query API), TypeScript 6 and ESLint 9 (lint plugins do not support newer ones yet).
- **Login:** every page and server action starts with `await exigerUtilisateur()`, every API route with `await refuserSiAnonyme()`. `src/proxy.ts` is only a first barrier. `tests/unit/acces.test.ts` checks this.
- Validate all input on the server (Zod). Save related changes in one transaction. A typed date must be between 2000 and 2049 (`estJourSaisi`). A field that may stay empty uses `facultatif` (a Zod union would replace our message by an English one).
- On the screen, call server actions through `appeler` (`src/components/appeler.ts`): a failure shows a message and keeps what was typed.
- A browser that has logged in keeps a mark signed with the password hash (cookie `appareil`): it has its own limit and is not stopped by the site-wide one.
- **Days** are `"YYYY-MM-DD"` text in the code and `@db.Date` in the database, converted only by `src/lib/dates.ts`. "Today" is the day in Africa/Tunis.
- No secret in Git. Confirm before any deletion. Archive projects; a project can be deleted only when **no work was recorded** on it (no hours, no operation started, finished or re-estimated; decided by the user 29/12/2026). Deactivate workers, machines and models that are used.
- Status is never shown by color alone. Helpful empty states and clear French messages. Usable on a tablet.
- Example data has `exemple = true`, including validated days, so that one command can remove it.

## Screens (phase 3)
- Database logic lives in `src/lib/gestion/` (no `server-only`: scripts use it). `schemas.ts` checks input, `ErreurMetier` carries a French message. Server actions in `actions.ts` only check the login, parse and call `executer` (`src/lib/resultat.ts`).
- Use `Formulaire` and `BoutonAction` (`src/components/formulaire.tsx`): they keep typed values after an error and confirm deletions. `<form action>` would empty the fields.
- Selects offer active items **plus the current value**, so editing never changes it silently.
- Operations are shown strictly by `ordre` (a piece can come back later in the list). Moving changes `ordre`, never `numero`.
- "Temps réel moyen" per model operation: finished operations of **delivered** projects only; the standard time changes only when the user clicks "Utiliser".

## Projects (phase 4)
- `gestion/projets.ts` (rules), `gestion/planning.ts` (database → engine, nothing stored), `gestion/vue.ts`. Pages under `src/app/(app)/projets/`.
- Changing an operation keeps the assignment day of the workers and machine that stay: the planning never goes back before that day.
- Lancer, priority and pause go through `apercu` (effect on the end dates) and are confirmed.
- Gantt grid: `src/lib/gantt.ts`. Drag to reorder uses pointer events (`PoigneeGlisser`): HTML drag and drop does not work by touch.
- Only unplanned or delivered projects can be archived. Delivery needs every operation finished.
- Delivered and archived projects: operations, assignments and priority are refused (`verrouille`). The project sheet stays editable.
- Operations are started and finished in "Suivi du jour" only.
- The example project has fixed dates and five validated days (04–08/01/2027): while it is loaded, **all** projects are planned from 11/01/2027.

## Daily tracking (phase 5)
- `src/lib/journee.ts` (what a day proposes, pure), `gestion/journee.ts` (read and save a day). Page `src/app/(app)/suivi/`.
- One save for "Valider la journée" and for correcting a validated day: it replaces the day's `Saisie` lines and recalculates status, real dates and remaining hours of the operations concerned. A validated day is read from `Saisie`, not from the planning.
- Only the first day not validated can be validated, never a future one. Delivered and archived projects are never changed.
- Proposed hours are the planned ones, capped at the work left. An operation nobody is assigned to proposes **0 h** until a worker is picked; worked hours without a worker are refused when the métier needs one.
- A line with a remark and no hours is kept; it is not work (no load, no start, does not block a deletion).
- `Saisie.machineId` is the machine when the day was first recorded: changing the operation later does not move past hours.
- Lost hours need a cause, do not start an operation and do not reduce its remaining work. Hours used up without "Terminée" require the remaining hours.
- A day validated while only the example project is launched is marked `exemple`.
- `DATE_SIMULEE` in `.env` (YYYY-MM-DD) replaces today, **only** to try the example or in tests; a banner shows it. Browser tests use 2027-01-13.

## Charge, dashboard and alerts (phase 6)
- `src/lib/charge.ts` (pure): `tableauCharge` and `quiFaitQuoi`; recorded hours (lost included) on validated days, planned after. `gestion/charge.ts` (`lireAtelier`) reads it all with one planning calculation. **The Excel export (phase 7) must use these**, so the numbers match the screens.
- Weeks are keyed by their Monday. Available hours = working days minus closed days and leave; the absence rate is already in the planned hours.
- A team keeps each worker busy for the whole duration; a machine is counted once. Métier totals use the main métier; work nobody is assigned to is shown apart.
- A deactivated worker or machine gives available hours only in weeks with recorded work; still assigned to unfinished work, it raises an alert.
- "All projects" leaves out estimations of Planifié projects; a selected project shows them, labelled. Archived projects keep their past hours.
- `src/lib/alertes.ts` (pure): launched projects only, never blocking. They never warn about the past. "Surcharge" compares each worker's remaining work for projects due by a date (planned work on unvalidated past days counted as done) with the hours from today to that date. "Équipe" uses `pretDepuis` from the engine (ready day, not moved by validated days).

## Excel reports (phase 7)
- `gestion/export.ts` builds both workbooks from the screens' calculations (`vueProjet`, `gestion/lignes.ts`, `bilanProjet`, `grille`, `lireAtelier`, `tableauCharge`, `quiFaitQuoi`); `src/lib/excel.ts` lays them out. Routes `projets/[id]/export` and `charge/export`; the buttons are plain `<a>` links.
- "Situation au" and the file name use today's date. At least 10 week columns, as in the model. Weeks show their Monday above "Sem. n".
- The global report always covers all projects, from the week and for the period shown on screen.
- `tests/fixtures/valeurs-modele-export.json` holds the values stored in `docs/modele-export.xlsx` (ExcelJS cannot open that file).
- ExcelJS needs `horizontalDpi`/`verticalDpi` in the page setup, or Excel does not fit the pages.

## Backup and deployment (phase 8)
- `gestion/sauvegarde.ts`: gzip JSON written by PostgreSQL, **without** account, sessions and failed logins. Restore checks version (format and last migration), tables and columns, then replaces everything in one transaction and resets the id sequences. A new table goes in `TABLES` (parents first); a test fails otherwise. A new migration makes older backups refused.
- Screen: `parametres/sauvegarde`. Upload limit 8 MB (`next.config.ts`, under the 10 MB of the proxy).
- Render builds the `Dockerfile` (`render.yaml`: free plan, Frankfurt); migrations are applied each time the container starts. Guides: `docs/deployment.md`, `docs/guide-utilisateur.md`. Online account: `npm run compte:creer:enligne` with a temporary `.env.enligne`.

## Design (decided 29/12/2026)
- The user's mockup: a Design canvas, "https://claude.ai/artifact/MoKDfy4tqPxL1oiqDerUWR". Theme tokens in `src/app/globals.css`, shared classes in `src/components/styles.ts` (one class per property: adding a second one to a finished string does not override it).
- Where the mockup and the specification use different labels ("Accueil", "À surveiller"), the mockup wins.
- Menu: Accueil, Projets, Charge, Suivi du jour, Paramètres. Dates read as "26 février" with the full date for screen readers (`components/date-lisible.tsx`).
- Gantt and Opérations group by ensemble (Opérations: **consecutive** rows only, the order is never changed). Suivi shows one block per worker; closed lines are still submitted.
- Kept although the mockup does not show them: filters, exports, settings sub-menu, "Métier" and "Total" in the load table, every action button.
- Usable from 820px: the page never scrolls sideways; wide grids scroll inside their own box.

## Data rules
- Creating a project from a model copies everything; later changes to the model do not touch projects, and the reverse.
- Real hours and temps perdu are always sums of `Saisie` lines, never typed twice. `ouvrierId` is empty for operations without a worker.
- `heuresRestantes` is the remaining work at the end of the day `heuresRestantesAu`; later entries are subtracted from it.
- Refuse circular dependencies and name the operations of the loop in French.
- Métier has **"Nécessite un ouvrier"** (oui/non). "Machine seule" is "non", so heat treatment (operation 290) shows no warning.

## Planning engine
A **pure function**, separate from screens and database: data + reference date in, schedule out. It covers all active projects together. Same data, same result.

1. Time is counted in working hours; closed and non-working days do not count.
2. An operation is ready when its dependencies are finished and its project has started.
3. It starts only when all its workers and its machine are free and available at the same moment.
4. Duration = remaining person-hours / number of workers.
5. A worker always finishes the current operation. It is never interrupted for another project.
6. Then they take the ready operation of the highest-priority project among those assigned to them.
7. A worker is never kept waiting for an urgent project.
8. Equal priority: earliest promised delivery, then project creation order, then operation order.
9. No start while a worker or machine is unavailable. An unavailability during an operation pauses it; it keeps its worker and machine.
10. Project "En pause": starts nothing new, operations in progress are finished first. Its end date shows "à confirmer".
11. "Bloquée": does not start, nor do operations that depend on it. End date "à confirmer". If it was in progress, its worker and machine become free.
12. Finished operations keep their real dates. Only the remaining work is planned, from the reference date.
13. No worker and a métier that needs one, **even if a machine is assigned**: "Non affectée". Reserve the machine, plan as if one worker were free, warn that the date is not reliable.
14. The unplanned absence rate lengthens future work done by people only: duration / (1 − rate).
15. Every start is explained: "Attend l'opération 60", "Soudeur 1 est occupé sur P-2027-002", "Rouleuse occupée", "Ouvrier absent".

**Marge:** calculated backwards from each project's end date, through the dependencies and the order of work on each worker and machine. 0 = critical.

### Code (`src/lib/planning/`)
- `moteur.ts`: `planifier(donnees)`, the only entry point. `types.ts`: its input and output. `raisons.ts`: the French sentences. `calendrier.ts`: working days.
- `suivi.ts`: `heuresRestantes` (use it to fill the engine's input) and `bilanProjet` (totals, overrun, progress). `dependances.ts`: finds a loop and names it; use it before saving a dependency.
- Hours in the result count from `Planning.origine`, the same for all projects. Only days are shown to the user.
- The 45 example operations are in `donnees-exemple/`, extracted from the Excel file. The seed command must use them.
- Machine reasons read "Machine occupée (Rouleuse)", because the gender of a machine name is unknown (accepted by the user).

### Decided by the user after phase 2
- ~~Past days had to be validated before a priority change, pause, block or reassignment.~~ Replaced, see below.
- The absence rate lengthens only work done by people (a "Non affectée" operation included), never an operation without a worker whose métier needs none, such as heat treatment.
- A worker added to an operation in progress takes effect immediately.

### Validation is optional (decided by the user after phase 3)
- **Validation never blocks a change.** Priority, pause, blocking, assignments and settings can always be changed. The app may remind, and always lets the user continue. Accepted effect: a change can also rearrange past days that are not validated.

### Where planning starts (decided 28/12/2026)
- The first working day after the last validated day (`JourValide`). If no day is validated, the earliest start date among the active projects.
- When the user does validate, days are validated **in order** (never required).
- Correcting a past day recalculates everything after it.
- Past days not validated yet are assumed to have gone as planned, shown as **"à valider"**, and the dates are **provisional** until then.
- A newly launched project, a new operation or a new assignment is **never planned before the day it was created** (`Projet.lanceLe`, `Operation.creeeLe`, `OperationOuvrier.affecteLe`, `Operation.machineAffecteeLe`), even when earlier days are not validated.

### "Planifié" projects (decided 28/12/2026)
- They occupy no worker or machine. Their dates are calculated as if they were launched now, alongside the active projects, and labelled **"estimation"**.
- "Lancer" first shows the effect on the other projects. Confirming saves "Fin prévue au départ" (fixed for ever) and sets "En cours", even with a later start date.
- No operation starts before the project's start date.

### Expected results
Tests A to I of the specification (section 9), with the totals and margins of test B. A throwaway script reproduced them all from the rules above on 28/12/2026, so the expected values are consistent with the rules.

## Never mix
- **Indisponibilité:** absence known in advance. Not temps perdu.
- **Temps perdu:** stoppage found on the day or later, with hours and cause.
- **Écart:** real minus planned hours on a finished operation. The planned time was wrong.
- **Priority change:** neither temps perdu nor écart.

## Excel
- Same tabs, columns, colors and order as `docs/modele-export.xlsx`, without the "fictif" note, "Hypothèses à vérifier", the sources, "Origine du temps" and the hidden columns.
- Values, not formulas. Real dates (dd/mm/yyyy) and numbers, frozen headers, filters, landscape fitted to the page width. Same numbers as on screen.
- 3 "Après" and 2 "Ouvrier" columns, more only when an operation needs them.
- Load is by **calendar week** (the example uses blocks of 5 working days from the project start; same result when the project starts on a Monday and there are no closed days).
