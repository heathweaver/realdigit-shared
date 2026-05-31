import { assertEquals } from "@std/assert";
import { buildMigrateClient, runMigrations } from "./mod.ts";

// Smoke test: the public API loads and is shaped as expected. DB-backed
// behaviour is covered by consumer integration runs against a real Postgres.
Deno.test("public API is exported", () => {
  assertEquals(typeof runMigrations, "function");
  assertEquals(typeof buildMigrateClient, "function");
});
