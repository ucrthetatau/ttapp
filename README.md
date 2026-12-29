# Theta Tau Hub

The chapter's app: announcements, votes, dues and requirements, events, links and the internship leaderboard. Members install it on their phones from https://thetatauucr.vercel.app.

**New here?** Set the app up on your computer (below), then read [Ship a change](docs/ship-a-change.md). That is enough to be useful.

## Which guide do I need?

| I want to...                                 | Read                                             |
| -------------------------------------------- | ------------------------------------------------ |
| Change something and get it live             | [Ship a change](docs/ship-a-change.md)           |
| Fix it: the app broke, or a release went red | [Undo a release](docs/undo-a-release.md)         |
| Know how the live app is run, and every key  | [HANDOVER.md](HANDOVER.md)                       |
| Bring in, or become, the next maintainer     | [New maintainer](docs/new-maintainer.md)         |
| Turn on backups and automatic releases       | [Pipeline setup](docs/pipeline-setup.md)         |
| Know why the pipeline is built this way      | [Pipeline design](docs/ci-cd-pipeline-design.md) |

## How it fits together

```
phone ── website (React, on Vercel) ── /api ── backend (Express, on Render) ── database (Postgres, on Supabase)
```

| Folder             | What is in it                                                          |
| ------------------ | ---------------------------------------------------------------------- |
| `frontend/`        | The website. One folder per feature in `frontend/src/`.                |
| `backend/`         | The server. One folder per feature in `backend/src/features/`.         |
| `shared/`          | Types and rules both sides use, such as the voting math.               |
| `backend/drizzle/` | Migrations: every change ever made to the database's tables, in order. |
| `tools/`           | Scripts for backups and releases.                                      |

The backend decides what each person may do ([permissions.ts](backend/src/common/permissions.ts)). The website only hides buttons.

## Set it up on your computer

You need [Node 22](https://nodejs.org) and Git, plus access to the chapter's password manager.

1. Get the code and its packages:

   ```sh
   git clone https://github.com/ucrthetatau/ttapp.git
   cd ttapp
   npm ci
   ```

2. Copy `backend/.env.example` to `backend/.env`, and `frontend/.env.example` to `frontend/.env.local`. The comments say where each value comes from. Only `DATABASE_URL` and the Google sign-in values are needed to start. **Use the `ttapp-dev` database, never `ttapp-prod`.**
3. Start both halves, each in its own terminal:

   ```sh
   npm run dev:backend
   npm run dev:frontend
   ```

4. Open http://localhost:5173 and sign in. Your email must be on the member list in `ttapp-dev`; ask the current maintainer to add you.

## Checks and tests

```sh
npm run format   # fixes formatting
npm run check    # formatting, lint and types
npm test         # needs a Postgres on your computer, see below
```

The tests make their own temporary databases and refuse to run on a database that isn't on your computer. The easiest Postgres is Docker:

```sh
docker run --name ttapp-tests -e POSTGRES_PASSWORD=postgres -p 5432:5432 -d postgres:17
```

If yours has another address or password, set `TEST_DATABASE_URL`. If you'd rather not install one, open a pull request: GitHub runs the same tests.
