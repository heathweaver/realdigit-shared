import { assertEquals, assertStringIncludes } from "@std/assert";
import { writeAuditSidecar } from "./mod.ts";

Deno.test("writeAuditSidecar records baselined vs unbaselined", async () => {
  const dir = await Deno.makeTempDir();
  const out = await writeAuditSidecar({
    resultsDir: dir,
    audit: "slop",
    rulesImplemented: ["todo-in-prod", "unwrap-in-prod"],
    findings: [
      {
        id: "todo-in-prod:src/a.ts",
        ruleId: "todo-in-prod",
        severity: "ERROR",
        file: "src/a.ts",
      },
      {
        id: "unwrap-in-prod:src/b.ts",
        ruleId: "unwrap-in-prod",
        severity: "ERROR",
        file: "src/b.ts",
      },
    ],
    baseline: [{ id: "todo-in-prod:src/a.ts", severity: "ERROR" }],
    now: new Date("2026-08-31T09:00:00.000Z"),
  });

  assertStringIncludes(out, "architecture-slop-findings-");
  const sidecar = JSON.parse(await Deno.readTextFile(out));
  assertEquals(sidecar.audit, "slop");
  assertEquals(sidecar.rules_implemented, ["todo-in-prod", "unwrap-in-prod"]);
  assertEquals(sidecar.summary.total, 2);
  assertEquals(sidecar.summary.baselined, 1);
  assertEquals(sidecar.summary.unbaselined, 1);
  assertEquals(sidecar.findings[0].baselined, true);
  assertEquals(sidecar.findings[1].baselined, false);
});
