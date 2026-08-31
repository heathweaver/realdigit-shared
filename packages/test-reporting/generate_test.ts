import { assertEquals } from "@std/assert";
import { join } from "@std/path";
import { generate, writeAuditSidecar, writeSuiteRun } from "./mod.ts";

Deno.test("generate: empty results still writes HTML and ready status", async () => {
  const resultsDir = await Deno.makeTempDir();
  const reportDir = await Deno.makeTempDir();
  const { status } = await generate({
    resultsDir,
    reportDir,
    title: "Empty",
    now: new Date("2026-08-31T10:00:00.000Z"),
  });
  assertEquals(status.ready, true);
  assertEquals(status.blockers.length, 0);
  await Deno.stat(join(reportDir, "index.html"));
  await Deno.stat(join(reportDir, "architecture.html"));
  await Deno.stat(join(reportDir, "style.css"));
  const json = JSON.parse(
    await Deno.readTextFile(join(reportDir, "data/status.json")),
  );
  assertEquals(json.ready, true);
});

Deno.test("generate: unbaselined findings and failed suites block ready", async () => {
  const resultsDir = await Deno.makeTempDir();
  const reportDir = await Deno.makeTempDir();
  await writeAuditSidecar({
    resultsDir,
    audit: "slop",
    rulesImplemented: ["todo-in-prod"],
    findings: [{
      id: "todo-in-prod:src/a.ts",
      ruleId: "todo-in-prod",
      severity: "ERROR",
      file: "src/a.ts",
    }],
    baseline: [],
    now: new Date("2026-08-31T09:00:00.000Z"),
  });
  await writeSuiteRun({
    resultsDir,
    suite: "unit",
    category: "unit",
    parsed: {
      passed: 1,
      failed: 1,
      skipped: 0,
      durationMs: 10,
      results: [
        { name: "ok", status: "passed", durationMs: 5 },
        { name: "nope", status: "failed", durationMs: 5, message: "boom" },
      ],
    },
    now: new Date("2026-08-31T09:01:00.000Z"),
  });

  const { status } = await generate({
    resultsDir,
    reportDir,
    title: "Blocked",
    now: new Date("2026-08-31T10:00:00.000Z"),
  });
  assertEquals(status.ready, false);
  assertEquals(status.blockers.length, 2);
  const html = await Deno.readTextFile(join(reportDir, "index.html"));
  assertEquals(html.includes("NOT READY"), true);
  const arch = await Deno.readTextFile(join(reportDir, "architecture.html"));
  assertEquals(arch.includes("unbaselined"), true);
  const unitHtml = await Deno.readTextFile(join(reportDir, "unit.html"));
  assertEquals(unitHtml.includes("nope"), true);
  assertEquals(unitHtml.includes("ok"), true);
  assertEquals(unitHtml.includes("status-good"), true);
  const md = await Deno.readTextFile(join(reportDir, "data/architecture.md"));
  assertEquals(md.includes("todo-in-prod"), true);
});

Deno.test("generate: latest sidecar per audit wins", async () => {
  const resultsDir = await Deno.makeTempDir();
  const reportDir = await Deno.makeTempDir();
  await writeAuditSidecar({
    resultsDir,
    audit: "slop",
    rulesImplemented: ["todo-in-prod"],
    findings: [{
      id: "todo-in-prod:src/old.ts",
      ruleId: "todo-in-prod",
      severity: "ERROR",
      file: "src/old.ts",
    }],
    baseline: [],
    now: new Date("2026-08-31T08:00:00.000Z"),
  });
  await writeAuditSidecar({
    resultsDir,
    audit: "slop",
    rulesImplemented: ["todo-in-prod"],
    findings: [],
    baseline: [],
    now: new Date("2026-08-31T09:00:00.000Z"),
  });

  const { status } = await generate({ resultsDir, reportDir });
  assertEquals(status.ready, true);
  assertEquals(status.architecture[0]?.total, 0);
  assertEquals(status.architecture[0]?.unbaselined, 0);
});
