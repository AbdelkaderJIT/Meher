# Put the app online

Three accounts, all yours: **GitHub** (holds the code), a **PostgreSQL database provider**, and **Render** (runs the app). Allow about 30 minutes.

Prices and limits below were read on 29/12/2026 on the providers' pages. Check them again before you choose.

## 1. Put the code on GitHub

Create an **empty, private** repository on github.com (no README). Then, in the project folder:

```
git checkout main
git remote add origin https://github.com/YOUR-NAME/YOUR-REPOSITORY.git
git push -u origin main
```

Keep it private: it contains the specification and the example workshop data.

## 2. Create the database

The app works with any recent PostgreSQL. This project uses [Neon](https://neon.com), whose free plan does not expire. **The database already exists** (Frankfurt, branch `production`): its tables and your account were created on 29/12/2026. You only need its connection string:

1. Open the project on neon.com.
2. Click **Connect**, leave **Connection pooling on** (the host name contains `-pooler`), and copy the connection string.

The app uses the pooled address. Table updates use the same address without `-pooler`, by themselves.

For a new database instead: create a project in **Europe (Frankfurt)**, the same region as the app, and copy its string the same way.

The string contains the database password. Never put it in a file that goes to GitHub.

Neon free plan: 1 GB of storage (far more than this app needs), sleeps after 5 minutes without use and wakes by itself, and only keeps 6 hours of history. **Your real backup is the button in the app.**

(Do not use Render's own free database: it is deleted after 30 days.)

## 3. Create the web service on Render

Render builds the app from the `Dockerfile`. Two ways, choose one.

**With the Blueprint:** on [render.com](https://render.com), choose **New → Blueprint**, connect your GitHub repository and pick the branch. Render reads `render.yaml` and asks for `DATABASE_URL`: paste the string of step 2.

**By hand:** choose **New → Web Service**, connect your GitHub repository, then set:

| Field | Value |
|---|---|
| Language | Docker |
| Branch | the version you want online |
| Region | Frankfurt |
| Health Check Path (under Advanced) | `/connexion` |
| Environment variable `DATABASE_URL` | the string of step 2 |

Leave **Docker Command** empty.

The first build takes a few minutes. At each start the app creates or updates the database tables.

Do **not** add `DATE_SIMULEE` online: it replaces today's date.

## 4. Create your account

Skip this step if the account already exists (see step 2). It is also how you change the password.

Do this from your computer, in the project folder (the free plan of Render has no terminal). Create a file named `.env.enligne` (Git ignores it) with:

```
DATABASE_URL="the string of step 2"
COMPTE_EMAIL="your@email"
COMPTE_MOT_DE_PASSE="12 characters or more"
```

Then run:

```
npm run compte:creer:enligne
```

It must answer `Compte créé dans la base …` followed by the address of your **online** database, not `localhost`. Then **delete `.env.enligne`**.

To change the password later, do the same again. It also closes all open sessions.

## 5. Open the app

The address is shown at the top of the service page on Render (`https://….onrender.com`). Log in.

## 6. Bring the data you already entered on your computer (optional)

Your computer and Render can use the same Neon database: then there is nothing to move. This step is only for data kept in the local Docker database.

1. On your computer: **Paramètres → Sauvegarde → Télécharger la sauvegarde**. Keep this first file as it is.
2. If the example is loaded on your computer, remove it: `npm run exemple:supprimer`. Then download a second backup.
3. Online, with the latest file: **Paramètres → Sauvegarde**, choose the file, **Vérifier le fichier**, then **Remplacer toutes les données**.

Both must run the same version of the code.

## Free or paid

| | Render free | Render paid (from $7 a month) |
|---|---|---|
| After 15 minutes without use | falls asleep; the next page takes about 1 minute | stays awake |
| Restarts | at any time | only when needed |
| Hours | 750 a month | no limit |

To change, edit `plan:` in `render.yaml` (`0.5c-512mb` is the smallest paid one) and push.

## Updating the app

1. Download a backup.
2. Merge the new version into the branch Render uses and run `git push`. Render builds it and, when it starts, updates the database by itself. If the build or the start fails, the previous version keeps running.
3. Download a new backup: a backup made before a change of the database structure cannot be restored after it.

## If something goes wrong

- **The service stops while starting, with a database error in the logs:** `DATABASE_URL` is wrong. Fix it in the service's **Environment** page, then **Manual Deploy**.
- **"Trop de tentatives":** wait 15 minutes. A browser where you have already logged in has its own limit: other people's attempts do not block it. A new browser can be refused while somebody else keeps trying.
- **Anything else:** open **Logs** on the service page.
