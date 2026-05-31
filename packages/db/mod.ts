/**
 * `@realdigit/db` — shared Postgres migration tooling for Deno projects.
 *
 * A forward-only SQL migration runner with a `schema_migrations` ledger and an
 * admin-creds-with-app-fallback connection builder. Each consuming repo keeps a
 * tiny `db/migrate.ts` that calls {@linkcode runMigrations}.
 *
 * @example
 * ```ts
 * import { runMigrations } from "@realdigit/db";
 *
 * await runMigrations({
 *   migrationsDir: new URL("./migrations/", import.meta.url),
 *   baseline: ["20240320000000_create_cvs.sql"],
 * });
 * ```
 *
 * @module
 */
export { buildMigrateClient, type MigrateClientOptions } from "./client.ts";
export {
  type MigrateOptions,
  type MigrateResult,
  runMigrations,
} from "./migrate.ts";
