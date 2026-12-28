# Build a production planning app for a boiler manufacturer

You are building a web app for me. I am the production manager in a company that makes boilers (chaudières), and I will be the only user. Build it completely, following this document.

**Language: everything the user sees is in French** (menus, forms, messages, errors, Excel files). Use the exact French labels given here. Code and code comments can be in English. When you talk to me, use simple English.

**Reference file:** `docs/modele-export.xlsx` is an example of one project, with the exact layout wanted for the Excel exports. It also contains the 45 operations used as demo data and in the tests. Read all its tabs before you start. If it is missing, stop and ask me for it.

---

## 1. What the app is for

I manage the whole production of a boiler. I split the product into parts, then pieces, then operations. I assign workers to each operation, with a time. The app must then tell me:

- when each project will finish, and whether it will be late;
- who does what, by day, week and month;
- the load of each worker and machine (tableau de charge);
- where time was lost (temps perdu), and why.

Any change to hours, workers, absences or priorities must update the dates immediately.

**I assign the workers. The app calculates the dates.** The app never chooses or changes a worker by itself.

## 2. Vocabulary

| French label | Meaning |
|---|---|
| Projet | One boiler to produce for a client |
| Modèle | A reusable boiler template (the same models are repeated often) |
| Ensemble | A main part, such as "Corps (viroles)" |
| Pièce | A piece within an ensemble |
| Opération | One job on a piece, such as rolling or welding |
| Métier | Trade: Découpeur, Chaudronnier, Soudeur, Perceur, Contrôleur, Peintre-calorifugeur, Tuyauteur, Électricien (editable list) |
| Heures prévues | Planned work, in person-hours |
| Heures réelles | Work really done, in person-hours |
| Temps perdu | Unplanned lost time, with its cause |
| Écart | Real hours minus planned hours, on a finished operation |
| Marge | How long an operation can slip without moving the project's end date |
| Charge | Hours of work compared with the hours available |

## 3. Data to store

- **Ouvrier:** name, métier (one main, others optional), active or not.
- **Machine:** name, active or not. A machine does one operation at a time.
- **Indisponibilité:** a worker or a machine, start date, end date, reason. Used for planned leave, known absences and machine maintenance.
- **Jour fermé:** date, reason. The whole workshop is closed.
- **Paramètres:** hours per day (default 8), working days (default Monday to Friday), company name, list of métiers, list of temps perdu causes, unplanned absence rate (default 0%).
- **Modèle:** name, technical characteristics (free list of name and value), ensembles, pièces, and operations with métier, planned hours, dependencies, usual machine and material.
- **Projet:** number (such as P-2027-001, generated but editable), client, order number, model used, priority (Urgente, Haute, Normale), status (Planifié, En cours, En pause, Livré), start date, promised delivery date, initial end date, remarks.
- **Opération:** order, ensemble, pièce, name, métier, planned hours, dependencies (any number of previous operations), assigned workers (none, one or several), machine (optional), status (À faire, En cours, Terminée, Bloquée), real start and end, remaining hours, drawing number (n° de plan), material, remarks.
- **Saisie du jour:** date, operation, worker, hours worked, hours lost, cause, remark. Real hours and temps perdu are always the sums of these entries, never typed twice.

Rules:

- Creating a project from a model **copies** everything. Changing a model later must not change existing projects.
- I can add, change or remove operations in a running project without changing the model, for example to add rework after a failed inspection.
- When a project is launched, its calculated end date is saved as **"Fin prévue au départ"** and stays fixed. The current forecast is **"Fin prévue aujourd'hui"**.
- Refuse circular dependencies, and say clearly in French which operations cause the loop.
- Some operations have a machine and no worker (heat treatment). Others have neither (delivery, subcontractor, drying): they only last their planned hours.
- Never delete a worker, machine or model that is already used. Deactivate it.

## 4. Planning rules (the heart of the app)

Write the planning engine as a **pure function**, separate from the screens and the database: it receives the data and a reference date, and returns the schedule. It covers **all active projects together**, because they share workers and machines.

1. Time is counted in working hours. Closed days and non-working days do not count.
2. An operation is ready when all its dependencies are finished and its project has started.
3. It starts only when all its assigned workers and its machine are free and available at the same moment.
4. Its duration is the remaining person-hours divided by the number of workers. Two workers halve the time.
5. **A worker always finishes his current operation.** It is never interrupted for another project.
6. **Then he takes the ready operation from the highest-priority project** among those I assigned to him. An urgent project therefore comes first as soon as he finishes his current task.
7. **A worker is never kept waiting for an urgent project.** If it has nothing ready for him, he continues with another project.
8. For equal priority, use this order: earliest promised delivery date, then project creation order, then operation order.
9. A worker or machine cannot start work while unavailable. If the unavailability falls during an operation, the operation pauses, keeps its worker and machine, and continues afterwards.
10. A project "En pause" starts no new operation. Operations already in progress are finished first. This is my manual way of stopping one project for another.
11. A "Bloquée" operation does not start, and neither do those that depend on it, until I unblock it. Show the project's end date as "à confirmer" while this lasts.
12. Finished operations keep their real dates. The app plans only the remaining work, from the reference date.
13. An operation with no worker, no machine and a métier that needs one is shown as **"Non affectée"**. Plan it as if one worker were free, and show a warning that the date is not reliable.
14. The unplanned absence rate lengthens future work only: duration / (1 − rate). At 0% it has no effect.
15. The same data must always give the same result.

**Marge:** calculate it backwards from each project's end date, following both the dependencies and the order of work on each worker and machine. An operation with margin 0 is critical.

Each result must be explainable. When I click on an operation, show why it starts at that time: "Attend l'opération 60", "Soudeur 1 est occupé sur P-2027-002", "Rouleuse occupée", or "Ouvrier absent".

## 5. Temps perdu, overrun and priority change

Never mix these three:

| Situation | How it is recorded |
|---|---|
| Absence known in advance | An **indisponibilité**. The worker cannot be assigned on those days. This is not temps perdu |
| Absence, sickness, breakdown or missing material discovered on the day or afterwards | **Temps perdu**, with hours and cause |
| The job took longer than planned, without stoppage | **Écart** (overrun). The planned time was too short |
| Worker moved to a more urgent project after finishing his operation | A priority change. Neither temps perdu nor écart |

Default causes: Absence, Maladie, Panne machine, Matière manquante, Reprise, Autre.

## 6. Screens

**1. Tableau de bord:** all projects with priority, status, progress, end date forecast, promised delivery date, days late or in advance, and temps perdu. Late projects stand out. Show today's work and the alerts.

**2. Projets:** list with search and filters, creation from a model or from zero. One project has these tabs:
- *Fiche:* project information and results (initial end, current end, delay, margin before delivery, progress, planned hours, real hours, overrun, temps perdu, temps perdu by cause).
- *Opérations:* editable table grouped by ensemble and pièce, with fast entry, assignment of workers and machine, and drag to reorder.
- *Gantt:* one column per working day. Green = finished, orange = no margin, blue = some margin, grey = blocked.

**3. Suivi du jour:** the screen I use every day, so it must be fast. For the chosen date it lists each worker with his planned operation and hours. The app assumes that the day went as planned. One button, **"Valider la journée"**, confirms everything, and I only correct the exceptions: different hours, hours lost with cause, operation finished, remaining hours. I can correct a past day. If the planned hours are used up and the operation is not finished, ask for the remaining hours. Show a reminder if past working days are not validated.

**4. Charge:** the tableau de charge, for all projects or one project.
- Hours per worker and machine by week, compared with the hours really available (after leave and closed days), with a percentage and a color.
- A total per métier.
- A **"Qui fait quoi"** view by day, week and month, showing the project and operation of each worker.

**5. Paramètres:** workers, leave and absences, machines, closed days, models, métiers, causes, hours per day and working days.

**Alerts** (they warn, they never block me):
- assigned worker is unavailable on the planned dates;
- assigned worker does not have the operation's métier;
- worker is overloaded: his remaining work for projects due by a date is more than his available hours until that date;
- project forecast after its promised delivery date;
- operation without a worker;
- operation with several workers that has waited more than 2 working days because they are never free together.

**Preview before confirming.** Before a change of priority, a pause, or the launch of a new project, show a comparison for every affected project: current end date, new end date, difference in working days. Then "Confirmer" or "Annuler". This matters: with rules 5 to 7, marking a project urgent sometimes changes little or even delays it, and I must see that before I confirm.

**Learning from real times:** in each model, show for every operation the planned time and the average real time on finished projects, with a button to update the standard time. Never update it automatically.

## 7. Excel reports

These reports are essential.

**Project report:** a button "Exporter en Excel" on each project creates an .xlsx file with the same tabs, columns, colors and order as `docs/modele-export.xlsx`:
1. *Projet:* information, results, temps perdu by cause
2. *Opérations:* all columns, without the hidden calculation columns
3. *Charge:* hours by worker, machine and week for this project
4. *Gantt:* one column per working day, colored cells
5. *Jours fermés*
6. *Modèle:* technical characteristics

**Global load report:** a button on the Charge screen exports the load of all projects, by worker, machine and week, plus the "Qui fait quoi" list for the chosen period.

Rules for both:
- Write **values, not formulas**. The app does the calculations.
- Real Excel dates in dd/mm/yyyy format, real numbers, French labels, frozen headers, filters, readable column widths, landscape printing fitted to the page width.
- File name such as `Projet P-2027-001 - 2027-01-08.xlsx`.
- The numbers must be identical to those on screen.
- Do not copy the example's "fictif" note, the "Hypothèses à vérifier" section, the sources or the "Origine du temps" column.

## 8. Technical choices

- **Next.js with TypeScript** (strict), one single application.
- **PostgreSQL** with **Prisma** and migrations. The database is hosted by another provider than the app and reached through `DATABASE_URL`.
- App hosting: **Render** (web service). Provide `render.yaml` and a deployment guide.
- **ExcelJS** for the exports, generated on the server and not stored on disk.
- **Tailwind CSS** for the design. For the Gantt, use a maintained library with a permissive license, or a simple custom component if that is cleaner.
- **Vitest** for the engine, **Playwright** for the main user paths.
- Check the current documentation and stable versions before installing anything.

Security and reliability:
- One account with email and password, created by a command from environment variables. No public sign-up. Every page and every API route requires login. Hash the password and limit login attempts.
- No secret in the code or in Git. Provide `.env.example`.
- Validate all input on the server, and save related changes in one transaction.
- Dates use the Africa/Tunis time zone. Store calendar days as dates without a time, so that a day never shifts.
- Ask for confirmation before any deletion. Archive projects instead of deleting them.
- Provide a full data backup button (one file) and a tested way to restore it.

Design: clean and professional, readable on a workshop computer, usable on a tablet. Status must never be shown by color alone. Provide helpful empty states and clear messages in French.

## 9. Demo data and required tests

Create a seed command that loads the example project from `docs/modele-export.xlsx`: the model, 12 workers, 4 machines and 45 operations. The hours in it are mostly estimates, so mark this data as an example. Provide a command to remove it.

Hidden columns Y to AB of the *Opérations* tab give the start and end of each operation in working hours since the project start (hour 0 = 04/01/2027 in the morning, 8 h a day, Monday to Friday). Hour 40 is the end of 08/01/2027.

The engine must pass these tests. The expected values were calculated separately with the rules above:

| Test | Expected end of project |
|---|---|
| A. Project alone, start 04/01/2027, nothing done yet, statuses and real hours ignored | 261 h, day 33, **17/02/2027** |
| B. Tracking from the file, planned from the morning of 11/01/2027 | 270 h, day 34, **18/02/2027** |
| C. As B, with Soudeur 1 absent on 12/01/2027 | 278 h, **19/02/2027** |
| D. As B, with Soudeur 2 absent on 11/01/2027 | 270 h, **18/02/2027** (absorbed by the margin) |
| E. As B, with Soudeur 2 absent from 11 to 13/01/2027 | 273 h, **19/02/2027** |
| F. As B, with the workshop closed on 20/01/2027 | 270 h, **19/02/2027** |
| G. As A, with Soudeur 1 on leave on 12 and 13/01/2027 | 277 h, **19/02/2027** |
| H. Two identical projects from 04/01/2027, P1 Normale and P2 Urgente, same workers and machines, nothing done | P1 328 h, **01/03/2027**; P2 295 h, **23/02/2027** |
| I. As H, but P2 (Urgente) starts on 11/01/2027 | P1 299 h, **24/02/2027**; P2 332 h, **02/03/2027** |

In test B, operation 380 is in progress: 3 of its 10 hours are done. Also check in test B:
- totals: 466 planned hours, 156 real hours, 2 h overrun, 8 h temps perdu (Maladie), progress 32% (planned hours of finished operations / total planned hours);
- margins: 21 h for operation 150, 22 h for 190 and 200, 21 h for 210, 147 h for 380, and 0 h for all other unfinished operations.

Do not change an expected value to make a test pass. If one fails and you believe the value is wrong, stop and explain why.

Also test: circular dependencies, an operation with no worker, a paused project, a blocked operation, a corrected past day, an Excel export reopened and compared with the screen, and the backup and restore.

## 10. How to work with me

I understand how software works, but I will not read all the code. So:

1. First read the reference file, then show me a short plan. Ask me only the questions that would really change the result, then wait for my approval.
2. Work **one phase at a time**. At the end of each phase, run the tests, tell me in simple words what works, how I can try it, and what is not done yet. Then wait for my approval.
3. Never tell me that something works if you have not run it.
4. Save the rules of this document in `CLAUDE.md` so that they are respected in future sessions. Commit after each phase.

Phases:
1. Project setup, database, login, French layout
2. Planning engine and all its tests, with no screens
3. Paramètres and Modèles
4. Projets: creation, operations, assignment, Gantt
5. Suivi du jour and temps perdu
6. Charge, "Qui fait quoi", Tableau de bord, alerts, preview of changes
7. Excel exports
8. Backup, final checks, deployment on Render, short user guide in French

**Not in this version:** stock, purchasing, invoicing, accounts for workers, automatic choice of workers. Do not build them.

Start with step 1 of section 10.
