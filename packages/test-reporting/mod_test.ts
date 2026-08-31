import { assertEquals } from "@std/assert";
import {
  diffAgainstBaseline,
  gate,
  generate,
  parseJUnit,
  writeAuditSidecar,
  writeSuiteRun,
} from "./mod.ts";

Deno.test("public API is exported", () => {
  assertEquals(typeof writeAuditSidecar, "function");
  assertEquals(typeof generate, "function");
  assertEquals(typeof gate, "function");
  assertEquals(typeof diffAgainstBaseline, "function");
  assertEquals(typeof parseJUnit, "function");
  assertEquals(typeof writeSuiteRun, "function");
});
