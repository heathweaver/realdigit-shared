import { join } from "@std/path";
import type { AuditSidecar, BaselineEntry, Finding } from "./schema.ts";

export interface WriteSidecarArgs {
  /** Directory that holds raw per-run JSON (usually `tests/results`). */
  resultsDir: string;
  audit: string;
  rulesImplemented: readonly string[];
  findings: ReadonlyArray<Pick<Finding, "id" | "ruleId" | "severity" | "file">>;
  baseline: readonly BaselineEntry[];
  /** Optional prefix. Default `architecture` → `architecture-<audit>-findings-<iso>.json`. */
  prefix?: string;
  now?: Date;
}

/**
 * Write one architecture-audit sidecar. The Deno test runner only reports
 * `passed: 1` for the host `Deno.test` block; the sidecar is the real signal
 * (rules, findings, baseline depth).
 */
export async function writeAuditSidecar(
  args: WriteSidecarArgs,
): Promise<string> {
  const prefix = args.prefix ?? "architecture";
  const ranAt = (args.now ?? new Date()).toISOString();
  const baselineSet = new Set(
    args.baseline.map((b) => `${b.id}|${b.severity}`),
  );
  const sidecar: AuditSidecar = {
    audit: args.audit,
    ran_at: ranAt,
    rules_implemented: [...args.rulesImplemented].sort(),
    baseline_size: args.baseline.length,
    findings: args.findings.map((f) => ({
      id: f.id,
      rule: f.ruleId,
      severity: f.severity,
      file: f.file,
      baselined: baselineSet.has(`${f.id}|${f.severity}`),
    })),
    summary: summarize(args.findings, baselineSet),
  };

  await Deno.mkdir(args.resultsDir, { recursive: true });
  const fname = `${prefix}-${args.audit}-findings-${
    ranAt.replace(/[:.]/g, "-")
  }.json`;
  const out = join(args.resultsDir, fname);
  await Deno.writeTextFile(out, JSON.stringify(sidecar, null, 2) + "\n");
  return out;
}

function summarize(
  findings: ReadonlyArray<Pick<Finding, "id" | "ruleId" | "severity">>,
  baselineSet: Set<string>,
): AuditSidecar["summary"] {
  const bySeverity: Record<string, number> = {};
  const byRule: Record<string, number> = {};
  let baselined = 0;
  let review = 0;
  for (const f of findings) {
    bySeverity[f.severity] = (bySeverity[f.severity] ?? 0) + 1;
    byRule[f.ruleId] = (byRule[f.ruleId] ?? 0) + 1;
    if (f.severity === "REVIEW") review++;
    else if (baselineSet.has(`${f.id}|${f.severity}`)) baselined++;
  }
  const blocking = findings.filter((f) => f.severity !== "REVIEW");
  return {
    total: findings.length,
    baselined,
    unbaselined: blocking.length - baselined,
    review,
    by_severity: bySeverity,
    by_rule: byRule,
  };
}
