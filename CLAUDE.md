# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

ETL backend for **Deputedex**: downloads, parses, and loads French National Assembly (Assemblée nationale) open data into PostgreSQL via Prisma. This repo owns the database schema and migrations. A separate frontend repo (`deputedex`) consumes the generated Prisma client read-only and must never run migrations.

The repo lives in a small monorepo layout: sibling directories include a `data/` folder (outside this repo, used for downloaded/parsed files — see path resolution below) and the `deputedex` frontend repo.

## Commands

```bash
npm run first-setup          # full bootstrap: build db image, start docker, migrate, generate, seed
npm run docker-image:build   # docker build -t deputydex-db-image . (Dockerfile just COPYs src/sql/scripts into the image)
npm run docker:db            # ts-node local/local-db-init.ts — starts docker compose, waits for pg, creates writer/reader roles+grants
npm run prisma:generate      # prisma generate -> output goes to ./generated/prisma
npm run prisma:migrate-dev   # dotenv -e .env.local -- npx prisma migrate dev (also regenerates client)
npm run prisma:migrate-prod  # prisma migrate deploy (CI/CD only)
npm run prisma:seed          # ts-node prisma/seed.ts -- executes src/sql/data/seed.sql via prisma.$executeRawUnsafe
npm run prisma:pull          # introspect existing DB
npm run drop-views           # ts-node prisma/drop-views.ts
npm run prisma:reset         # drop-views + prisma migrate reset (⚠️ destructive, drops all tables)
```

```bash
npm run build              # tsc --noEmit type-check (no dist/ is actually consumed anywhere; this is a compile-safety gate, not a bundler)
npm test                   # = test:unit, jest --selectProjects unit — no external dependencies required
npm run test:unit          # same as `npm test`
npm run test:integration   # jest --selectProjects integration --runInBand — needs a real Postgres reachable via DB_URL
npm run test:all           # both projects, --runInBand
```

Jest (`jest.config.js`) defines two projects: `unit` matches `**/*.spec.ts` under `src/`, `local/`, `prisma/` (explicitly excludes `*.it.spec.ts`); `integration` matches only `**/*.it.spec.ts`. `forceExit: true` is set globally because the Prisma driver adapter used by integration tests wraps a manually-created `pg` `Pool` (see `prisma/prisma.ts`) whose lifecycle `prisma.$disconnect()` doesn't fully own — otherwise the process hangs after a successful integration run.

There is no lint config configured in this repo currently. CI (`.github/workflows/ci.yml`) runs on push/PR to `master`: `test` (unit) → `test-integration` (spins up a `postgres:16` service, `prisma migrate deploy`, then `npm run test:integration`) → `build` (`tsc --noEmit`); on a push to `master` only, two more jobs then run: `sync-schema` (copies `prisma/schema.prisma` to `deputydex-api` if it changed) → `trigger-deploy` (fires a `repository_dispatch` to `deputydex-infrastructure`).

### Running the ETL workflows

`src/menu.sh` is the interactive entry point (must be run from inside `src/`, it uses relative paths like `./workflow/...`). Every job it wraps is a `ts-node`-executed TypeScript file (there are no `.sh` job scripts anymore — `download`, `parser`, `import`, `referentials`, `enrichment`, and `aggregat` are all plain TypeScript, run against Postgres via a `pg` `Pool`, not via `docker exec ... psql`):

```bash
npx ts-node ./workflow/download/job/trtCollecteData.ts                    # download all sources
npx ts-node ./workflow/parser/job/trtCheckCollecte.ts                     # parse all
npx ts-node ./workflow/parser/job/unit-parser/parse<Domain>.ts            # parse one domain (Acteurs/Scrutins/Amendements/Dossiers/Documents)
npx ts-node ./workflow/import/job/trtImportCollecte.ts [--auto-cleanup]   # import all (calls unit-import/import<Domain>.ts per domain)
npx ts-node ./workflow/import/job/unit-import/import<Domain>.ts [--auto-cleanup]  # import one domain (Acteurs/Scrutins/Mandats/Amendements/Dossiers/Documents)
npx ts-node ./workflow/referentials/job/trtUpdateReferentials.ts          # (re)build referential tables
npx ts-node ./workflow/enrichment/job/trtEnrichmentCollecte.ts            # enrichment pass
npx ts-node ./workflow/aggregat/job/trtAggregatCollecte.ts                # refresh aggregate materialized views (all domains)
npx ts-node ./workflow/aggregat/job/trtAggregatCollecte-oneshot.ts        # create aggregate materialized views (run once only)
npx ts-node ./workflow/aggregat/job/<domain>/aggregation.ts               # refresh one domain (acteurs/groups/calendar/deputes)
npx ts-node ./workflow/aggregat/job/<domain>/aggregation-oneshot.ts       # create one domain (run once only)
npx ts-node ./workflow/_common/job/logDatasetUpdate.ts                    # record dataset update monitoring row
```

The two composite workflows in `menu.sh` (`workflow_init`, `workflow_update`) chain: download → parse → import (`--auto-cleanup`) → referentials → enrichment → aggregate → monitor log. `init` uses the one-shot aggregate creation; `update` uses the refresh variant. Aggregate "one-shot" jobs `CREATE MATERIALIZED VIEW`, are not idempotent, and prompt for confirmation in the menu — don't invoke them as part of a routine update, only at first initialization.

## Architecture

### Layout

```
src/
  config/env.ts        # loads .env.local if DB_URL isn't already set
  utils/                # logger, hash, confirm, unzip, generic utils shared across workflows
  sql/
    schema/*.schema.sql       # base table DDL per domain
    scripts/<domain>/         # per-domain SQL, grouped by pipeline stage (see below)
    scripts/_shared/          # cross-domain SQL (e.g. verification)
    scripts/scripts/          # copied into the Postgres docker image at build time (Dockerfile)
    data/seed.sql             # reference/static seed data
    queries/*.queries.sql     # ad hoc query files
  workflow/<stage>/     # one directory per pipeline stage: download, parser, import, referentials, enrichment, aggregat, _common
prisma/
  schema.prisma         # single source of truth for DB schema; migrations/seed live here
  prisma.ts             # shared Prisma client (wraps a pg Pool via @prisma/adapter-pg)
  seed.ts
  drop-views.ts
generated/prisma/       # prisma client output (gitignored, regenerated via prisma:generate)
local/local-db-init.ts  # local docker bootstrap (creates writer/reader roles + grants)
```

Each SQL domain folder (`acteurs`, `amendements`, `calendar`, `deputes`, `documents`, `dossiers`, `groups`, `mandats`, `scrutins`) follows the same stage subfolders where applicable: `sync/` (raw → snapshot), `projections/` (snapshot → final tables), `cleanup/` (drop raw/snapshot tables), `verify/` (row-count sanity checks), `referentials/` (lookup tables), `aggregations/` (materialized-view SQL, `agg_*`/`mv_*`), `enrichment/`. Not every domain has every stage.

### TypeScript workflow modules (download, parser)

`download` and `parser` follow a light hexagonal/clean-architecture split:

- `domain/models/` — core logic (e.g. `DownloadItemProcessor`, `ActeursExtractor`)
- `domain/models/entities/` — typed entities per data type
- `domain/usecases/` — orchestration (`DownloadFilesUsecase`, `ParseFilesUseCase`)
- `infrastructure/I*.ts` + `infrastructure/impl/*` — interface/implementation pairs for side-effecting concerns (file download, extraction, verification, directory sourcing, JSON writing) — swap implementations behind the interface rather than reaching into concrete classes
- `job/*.ts` — thin composition root: wires concrete infra + usecase, calls `.run()`, exposed as both an importable `main()` and a `require.main === module` CLI entry point

`workflow/_common/` holds cross-workflow infrastructure reused by multiple stages: `repositories/` (data access, e.g. `ParamDataSource`, `MonitorDataDownload`, `ParamCurrentLegislature`) each with an `I*.repository.ts` interface and `impl/`, plus `services/` wrapping those repositories the same interface/impl way. `workflow/_common/infrastructure/db/pool.ts` exposes the shared writer `Pool`; `sqlRunner.ts` runs `.sql` files and `REFRESH MATERIALIZED VIEW`s; `copyJsonLinesToRaw.ts` streams a JSON-lines file into a `raw(data JSONB)` table via `COPY`, chunked (125MB default — Postgres JSONB has a ~268MB limit) with a projection SQL step + `TRUNCATE` between chunks.

### `import`, `referentials`, `enrichment`, `aggregat` — declarative pipeline jobs

These stages are plain TypeScript too, built on `workflow/_common/job/PipelineJob.ts`: a job constructs an array of declarative `Step`s (`sqlFile`, `createView`, `refreshView`, `importRaw`) and hands them to `PipelineJob.run()`, which executes them sequentially against the shared writer `Pool` and logs progress. Import jobs (`unit-import/import<Domain>.ts`) go schema DDL → `importRaw` per legislature/file → sync snapshot→final SQL → cleanup snapshots (always) → cleanup raw tables (interactive `confirm()`, or automatic with `--auto-cleanup`) → verify row counts. Aggregat jobs list the materialized views for a domain and either `createView` (one-shot, from `sql/scripts/<domain>/aggregations/<view>.sql`) or `refreshView` (idempotent) each one — see `src/workflow/aggregat/repo.md` for the full domain/view inventory. `unit-import/json-splitter.ts` is a standalone CLI utility for manually pre-splitting a JSON file; it is not part of the automatic import path (splitting there happens transparently inside `copyJsonLinesToRaw.ts`).

### Database access model

Two DB roles are used everywhere, provisioned by `local/local-db-init.ts`:
- `DB_USER_WRITER` (`user_etl_writer`) — used by this repo for all ETL writes/migrations
- `DB_USER_READER` (`user_app_reader`) — read-only, used by the frontend

`.env.local` (gitignored) holds `DB_URL`, `DB_HOST/PORT/NAME`, and the writer/reader credentials — see README.md for the required keys.

### Schema change workflow

1. Edit `prisma/schema.prisma`.
2. `npm run prisma:migrate-dev` — generates the migration SQL in `prisma/migrations/` and regenerates the client.
3. Push to `master`: the `sync-schema` job in `.github/workflows/ci.yml` detects a diff on `prisma/schema.prisma` and commits it straight to `main` of `deputydex-api` (path `src/infrastructure/db/prisma/schema.prisma`) after `test`/`test-integration`/`build` pass. It only copies the file — `prisma generate` in the API repo still needs to run there (normally as part of its own build). `trigger-deploy` runs right after and dispatches a deploy event to `deputydex-infrastructure`.
4. Never run `prisma migrate` from the frontend repo — migrations are owned exclusively by this repo.
