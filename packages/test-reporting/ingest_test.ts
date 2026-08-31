import { assertEquals } from "@std/assert";
import { parseJUnit, writeSuiteRun } from "./mod.ts";

const xml = `<?xml version="1.0"?>
<testsuites>
  <testsuite name="unit" time="1.25" tests="3" failures="1" skipped="1">
    <testcase name="ok" classname="a_test.ts" time="0.1"/>
    <testcase name="nope" classname="a_test.ts" time="0.2">
      <failure message="boom">expected 1 to equal 2</failure>
    </testcase>
    <testcase name="later" classname="a_test.ts" time="0.05">
      <skipped/>
    </testcase>
  </testsuite>
</testsuites>
`;

Deno.test("parseJUnit counts passed, failed, skipped", () => {
  const parsed = parseJUnit(xml);
  assertEquals(parsed.passed, 1);
  assertEquals(parsed.failed, 1);
  assertEquals(parsed.skipped, 1);
  assertEquals(parsed.durationMs, 1250);
  assertEquals(parsed.results[1]?.status, "failed");
  assertEquals(parsed.results[1]?.name, "a_test.ts > nope");
  assertEquals(parsed.results[1]?.message, "expected 1 to equal 2");
});

Deno.test("writeSuiteRun persists parsed JUnit as JSON", async () => {
  const dir = await Deno.makeTempDir();
  const parsed = parseJUnit(xml);
  const out = await writeSuiteRun({
    resultsDir: dir,
    suite: "unit",
    category: "unit",
    parsed,
    now: new Date("2026-08-31T09:00:00.000Z"),
  });
  const run = JSON.parse(await Deno.readTextFile(out));
  assertEquals(run.suite, "unit");
  assertEquals(run.failed, 1);
  assertEquals(run.results.length, 3);
});
