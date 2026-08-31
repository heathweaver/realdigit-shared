import { assertEquals } from "@std/assert";
import {
  diffAgainstBaseline,
  formatBaselineFailure,
  isAllowed,
  isAuditClean,
} from "./mod.ts";
import type { Finding } from "./mod.ts";

const finding: Finding = {
  id: "todo-in-prod:src/a.ts",
  severity: "ERROR",
  ruleId: "todo-in-prod",
  file: "src/a.ts",
  message: "TODO in production",
};

Deno.test("isAuditClean is true only with no findings and no stale rows", () => {
  assertEquals(isAuditClean(diffAgainstBaseline([], [])), true);
  assertEquals(
    isAuditClean(diffAgainstBaseline([finding], [])),
    false,
  );
  assertEquals(
    isAuditClean(
      diffAgainstBaseline([], [{ id: finding.id, severity: finding.severity }]),
    ),
    false,
  );
});

Deno.test("stale baseline rows are listed so they can be pruned", () => {
  const diff = diffAgainstBaseline([], [
    { id: "gone:src/old.ts", severity: "WARN" },
  ]);
  const text = formatBaselineFailure(diff);
  assertEquals(diff.stale.length, 1);
  assertEquals(text.includes("gone:src/old.ts"), true);
});

Deno.test("isAllowed matches slop/hygiene markers on this or previous line", () => {
  const lines = [
    "const x = 1;",
    "// slop: allow todo-in-prod — tracked",
    "throw new Error('TODO');",
    "const y = 2; // hygiene: allow unused-local",
  ];
  assertEquals(isAllowed(lines, 2, "slop", "todo-in-prod"), true);
  assertEquals(isAllowed(lines, 3, "hygiene", "unused-local"), true);
  assertEquals(isAllowed(lines, 0, "slop", "todo-in-prod"), false);
});
