/**
 * `@realdigit/test-reporting` — shared test-report kernel for Deno projects.
 *
 * Audits write JSON sidecars into a results folder. `generate` turns those
 * (plus optional JUnit suite runs) into HTML for humans and `data/status.json`
 * + markdown for agents. Agents read `data/status.json` instead of rerunning
 * tests to ask whether the last run passed.
 *
 * Each consuming repo keeps a tiny `tests/reporting/generate.ts` that calls
 * {@linkcode generate} and {@linkcode gate}.
 *
 * @example
 * ```ts
 * import { join } from "@std/path";
 * import { generate, gate } from "@realdigit/test-reporting";
 *
 * const reportDir = import.meta.dirname!;
 * await generate({
 *   resultsDir: join(reportDir, "../results"),
 *   reportDir,
 *   title: "My App",
 * });
 * const verdict = await gate(join(reportDir, "data/status.json"));
 * if (!verdict.ready) Deno.exit(1);
 * ```
 *
 * @module
 */

export {
  type BaselineDiff,
  diffAgainstBaseline,
  formatBaselineFailure,
  formatFindings,
  isAllowed,
  isAuditClean,
} from "./baseline.ts";
export { gate, gateFromStatus, type GateResult, readStatus } from "./gate.ts";
export {
  generate,
  type GenerateOptions,
  type GenerateResult,
} from "./generate.ts";
export {
  type ParsedJUnit,
  parseJUnit,
  writeSuiteRun,
  type WriteSuiteRunArgs,
} from "./ingest.ts";
export type {
  AuditSidecar,
  BaselineEntry,
  BaselineFile,
  Finding,
  FindingSeverity,
  SidecarFinding,
  StatusArchitecture,
  StatusBlocker,
  StatusJson,
  SuiteRun,
  TestRow,
  TestStatus,
} from "./schema.ts";
export { writeAuditSidecar, type WriteSidecarArgs } from "./sidecar.ts";
