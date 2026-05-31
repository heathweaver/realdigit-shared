# @realdigit/db

Shared Postgres migration tooling for Deno projects: a forward-only SQL
migration runner with a `schema_migrations` ledger, plus an
admin-creds-with-app-fallback connection builder.

## Usage

`db/migrate.ts` in a consuming repo:

```ts
import { runMigrations } from "@realdigit/db";

await runMigrations({
  migrationsDir: new URL("./migrations/", import.meta.url),
  // Migrations already applied before adopting the runner (recorded, not re-run):
  baseline: [
    "20240320000000_create_cvs.sql",
    "20240321000000_add_user_id_to_cvs.sql",
  ],
});
```

`deno.json`:

```jsonc
{
  "imports": { "@realdigit/db": "jsr:@realdigit/db@^0.1" },
  "tasks": {
    // DDL needs an owner/superuser role — see POSTGRES_ADMIN_* below.
    "migrate": "deno run --allow-env --allow-read=db/migrations --allow-net=<host>:<port> --env-file=.env db/migrate.ts"
  }
}
```

## Behaviour

- Applies every `*.sql` in `migrationsDir` not yet in `schema_migrations`, in
  filename order, **each in its own transaction** (failure rolls back and is
  not recorded). Add a migration by dropping a `.sql` file in the directory.
- Connects via `buildMigrateClient`, which prefers `POSTGRES_ADMIN_USER` /
  `POSTGRES_ADMIN_PASSWORD` (DDL rights) and falls back to `POSTGRES_USER` /
  `POSTGRES_PASSWORD`.

## Permissions

Minimal Deno permissions (no blanket `-A`):

| Flag | Why |
|------|-----|
| `--allow-env` | broad — npm:`postgres` probes `PG*` vars at connect |
| `--allow-read=<migrationsDir>` | read the `.sql` files |
| `--allow-net=<host>:<port>` | the DB connection |
