import type postgres from "postgres";
import { buildMigrateClient, type MigrateClientOptions } from "./client.ts";

/** Options for {@linkcode runMigrations}. */
export interface MigrateOptions {
  /** Directory holding the `*.sql` migration files (a `file:` URL). */
  migrationsDir: URL;
  /**
   * Filenames already applied before this runner existed. Recorded as applied
   * without being executed (so legacy, non-idempotent migrations don't re-run).
   */
  baseline?: string[];
  /** Pre-built client. When omitted, one is built from `connection`/env. */
  client?: postgres.Sql;
  /** Connection options when `client` is not supplied. */
  connection?: MigrateClientOptions;
}

/** Result of {@linkcode runMigrations}. */
export interface MigrateResult {
  /** Filenames applied during this run, in order. */
  applied: string[];
}

/**
 * Forward-only SQL migration runner with a `schema_migrations` ledger.
 *
 * Applies every `*.sql` in `migrationsDir` not yet recorded, in filename
 * order, each inside its own transaction (a failure rolls back and is not
 * recorded). Adding a migration = drop a `.sql` file in the directory.
 *
 * Requires Deno permissions: `--allow-env`, `--allow-read=<migrationsDir>`,
 * `--allow-net=<host>:<port>`.
 */
export async function runMigrations(
  opts: MigrateOptions,
): Promise<MigrateResult> {
  const ownsClient = !opts.client;
  const sql = opts.client ?? buildMigrateClient(opts.connection);

  try {
    await sql`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `;

    for (const version of opts.baseline ?? []) {
      await sql`
        INSERT INTO schema_migrations (version) VALUES (${version})
        ON CONFLICT (version) DO NOTHING
      `;
    }

    const files: string[] = [];
    for await (const entry of Deno.readDir(opts.migrationsDir)) {
      if (entry.isFile && entry.name.endsWith(".sql")) files.push(entry.name);
    }
    files.sort();

    const appliedRows = await sql<{ version: string }[]>`
      SELECT version FROM schema_migrations
    `;
    const already = new Set(appliedRows.map((r) => r.version));
    const pending = files.filter((f) => !already.has(f));

    if (pending.length === 0) {
      console.log("✓ No pending migrations.");
      return { applied: [] };
    }

    for (const file of pending) {
      const ddl = await Deno.readTextFile(new URL(file, opts.migrationsDir));
      console.log(`Applying ${file} …`);
      await sql.begin(async (tx) => {
        await tx.unsafe(ddl);
        await tx`INSERT INTO schema_migrations (version) VALUES (${file})`;
      });
      console.log(`  ✓ ${file}`);
    }

    console.log(`Done — applied ${pending.length} migration(s).`);
    return { applied: pending };
  } finally {
    if (ownsClient) await sql.end();
  }
}
