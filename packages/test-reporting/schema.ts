/**
 * Shared JSON shapes for architecture-audit sidecars, suite runs, and the
 * machine-readable status file agents read instead of rerunning tests.
 *
 * @module
 */

export type FindingSeverity = "ERROR" | "WARN" | "REVIEW";

/** One architecture-audit hit. `id` is stable per `(rule, file)`. */
export interface Finding {
  id: string;
  severity: FindingSeverity;
  ruleId: string;
  file: string;
  message: string;
  evidence?: string;
}

export interface SidecarFinding {
  id: string;
  rule: string;
  severity: string;
  file: string;
  baselined: boolean;
}

export interface AuditSidecar {
  audit: string;
  ran_at: string;
  rules_implemented: string[];
  baseline_size: number;
  findings: SidecarFinding[];
  summary: {
    total: number;
    baselined: number;
    unbaselined: number;
    review: number;
    by_severity: Record<string, number>;
    by_rule: Record<string, number>;
  };
}

export interface BaselineEntry {
  id: string;
  severity: string;
}

export interface BaselineFile {
  version: number;
  findings: BaselineEntry[];
}

export type TestStatus = "passed" | "failed" | "skipped";

export interface TestRow {
  name: string;
  status: TestStatus;
  durationMs: number;
  message?: string;
}

/** JUnit-shaped suite summary dropped into the results folder. */
export interface SuiteRun {
  suite: string;
  timestamp: string;
  category: string;
  passed: number;
  failed: number;
  skipped: number;
  durationMs: number;
  results: TestRow[];
}

export interface StatusBlocker {
  page: string;
  severity: "blocker";
  message: string;
}

export interface StatusArchitecture {
  audit: string;
  ran_at: string;
  rules_implemented: number;
  total: number;
  baselined: number;
  unbaselined: number;
  review: number;
}

/** `data/status.json` — the file an agent should read first. */
export interface StatusJson {
  generated_at: string;
  ready: boolean;
  last_run: string;
  suites_recorded: number;
  counts: Record<string, number>;
  blockers: StatusBlocker[];
  architecture: StatusArchitecture[];
}
