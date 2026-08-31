import type { BaselineEntry, Finding } from "./schema.ts";

export interface BaselineDiff {
  /** Current findings (every one is a hard failure under the strict gate). */
  findings: Finding[];
  /** Baseline rows that no longer match a current finding — prune them. */
  stale: BaselineEntry[];
}

/**
 * Strict architecture-audit gate: any finding fails, and leftover baseline
 * rows also fail so the baseline cannot rot.
 */
export function diffAgainstBaseline(
  findings: Finding[],
  baseline: readonly BaselineEntry[],
): BaselineDiff {
  const stale = baseline.filter((b) =>
    !findings.some((f) => f.id === b.id && f.severity === b.severity)
  );
  return { findings, stale };
}

export function formatFindings(findings: Finding[]): string {
  return findings.map((finding) => {
    const evidence = finding.evidence ? ` (${finding.evidence})` : "";
    return `- [${finding.severity}] ${finding.ruleId} ${finding.file}: ${finding.message}${evidence}`;
  }).join("\n");
}

/**
 * True when the audit is clean: no findings, no stale baseline rows.
 */
export function isAuditClean(diff: BaselineDiff): boolean {
  return diff.findings.length === 0 && diff.stale.length === 0;
}

export function formatBaselineFailure(diff: BaselineDiff): string {
  const sections: string[] = [];
  if (diff.findings.length > 0) {
    sections.push(
      "Findings (every one fails — fix them):\n" +
        formatFindings(diff.findings),
    );
  }
  if (diff.stale.length > 0) {
    sections.push(
      "Stale baseline entries; prune the baseline file:\n" +
        diff.stale.map((b) => `- [${b.severity}] ${b.id}`).join("\n"),
    );
  }
  return sections.join("\n\n");
}

/** Shared allow-marker: `// slop: allow <rule-id>` on this line or the previous. */
export function isAllowed(
  lines: string[],
  lineIndex: number,
  kind: "slop" | "hygiene",
  ruleId: string,
): boolean {
  const marker = `${kind}: allow ${ruleId}`;
  const current = lines[lineIndex] ?? "";
  const previous = lineIndex > 0 ? (lines[lineIndex - 1] ?? "") : "";
  return current.includes(marker) || previous.includes(marker);
}
