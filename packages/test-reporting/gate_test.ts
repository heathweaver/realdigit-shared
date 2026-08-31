import { assertEquals } from "@std/assert";
import { join } from "@std/path";
import { gate, gateFromStatus } from "./mod.ts";
import type { StatusJson } from "./mod.ts";

const ready: StatusJson = {
  generated_at: "2026-08-31T10:00:00.000Z",
  ready: true,
  last_run: "2026-08-31T10:00:00.000Z",
  suites_recorded: 0,
  counts: {},
  blockers: [],
  architecture: [],
};

Deno.test("gateFromStatus echoes ready", () => {
  assertEquals(gateFromStatus(ready).ready, true);
  assertEquals(
    gateFromStatus({
      ...ready,
      ready: false,
      blockers: [{
        page: "architecture",
        severity: "blocker",
        message: "slop: 1 unbaselined finding",
      }],
    }).blockers,
    ["architecture: slop: 1 unbaselined finding"],
  );
});

Deno.test("gate reads data/status.json", async () => {
  const dir = await Deno.makeTempDir();
  const path = join(dir, "status.json");
  await Deno.writeTextFile(path, JSON.stringify(ready) + "\n");
  const verdict = await gate(path);
  assertEquals(verdict.ready, true);
});
