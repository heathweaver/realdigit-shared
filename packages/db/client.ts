import postgres from "postgres";

/**
 * Options for {@linkcode buildMigrateClient}. Anything omitted falls back to
 * the standard `POSTGRES_*` / `POSTGRES_ADMIN_*` environment variables.
 */
export interface MigrateClientOptions {
  host?: string;
  port?: number;
  database?: string;
  /** App role. Used for DDL only when no admin role is configured. */
  user?: string;
  password?: string;
  /**
   * Admin role with DDL rights. Migrations prefer this; the app role
   * (`user`) usually can't ALTER/DROP. Falls back to `user` when unset.
   */
  adminUser?: string;
  adminPassword?: string;
  /** `application_name` shown in pg_stat_activity. Defaults to "migrate". */
  applicationName?: string;
}

/**
 * Build a postgres client for running migrations.
 *
 * Prefers admin creds (`adminUser`/`adminPassword`, or `POSTGRES_ADMIN_USER`/
 * `POSTGRES_ADMIN_PASSWORD`) so DDL succeeds, falling back to the app role
 * (`user`/`password` or `POSTGRES_USER`/`POSTGRES_PASSWORD`) for fresh-DB
 * setups where the dev owns the schema.
 *
 * Requires Deno permissions: `--allow-env`, `--allow-net=<host>:<port>`.
 */
export function buildMigrateClient(
  opts: MigrateClientOptions = {},
): postgres.Sql {
  const adminUser = (opts.adminUser ?? Deno.env.get("POSTGRES_ADMIN_USER"))
    ?.trim();
  const adminPassword = opts.adminPassword ??
    Deno.env.get("POSTGRES_ADMIN_PASSWORD") ?? "";
  const appUser = opts.user ?? Deno.env.get("POSTGRES_USER");
  const appPassword = opts.password ?? Deno.env.get("POSTGRES_PASSWORD");

  const username = adminUser || appUser;
  const password = adminUser ? adminPassword : appPassword;
  const host = opts.host ?? Deno.env.get("POSTGRES_HOST") ?? "localhost";
  const port = opts.port ?? Number(Deno.env.get("POSTGRES_PORT") ?? "5432");
  const database = opts.database ?? Deno.env.get("POSTGRES_DB") ?? "postgres";

  console.log(
    `[db] migrate host=${host}:${port} db=${database} user=${username} role=${
      adminUser ? "admin" : "app"
    }`,
  );

  return postgres({
    host,
    port,
    database,
    username,
    password,
    max: 1,
    connection: { application_name: opts.applicationName ?? "migrate" },
  });
}
