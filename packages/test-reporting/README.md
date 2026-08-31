# @realdigit/test-reporting

Shared test-report kernel for Deno projects. Architecture audits write JSON
sidecars; this package turns them (and optional JUnit suite runs) into:

- `tests/reporting/*.html` — humans
- `tests/reporting/data/status.json` + `data/*.md` — agents

Agents read `data/status.json`. They do not rerun tests to ask whether the last
run passed.

Rust rewrite comes later, once this Deno kernel is in place. Do not add this
package to a non-Deno app.

## Usage

`tests/reporting/generate.ts` in a consuming repo:

```ts
import { join } from "@std/path";
import { generate, gate } from "@realdigit/test-reporting";

const reportDir = import.meta.dirname!;
await generate({
  resultsDir: join(reportDir, "../results"),
  reportDir,
  title: "My App",
});
const { ready, blockers } = await gate(join(reportDir, "data/status.json"));
if (!ready) {
  console.error(blockers.join("\n"));
  Deno.exit(1);
}
```

An architecture audit writes a sidecar, then fails the Deno test if anything is
unbaselined:

```ts
import { join } from "@std/path";
import {
  diffAgainstBaseline,
  formatBaselineFailure,
  isAuditClean,
  writeAuditSidecar,
} from "@realdigit/test-reporting";

Deno.test("architecture: slop", async () => {
  const findings = []; // grep the tree, skip `// slop: allow <rule-id>`
  const baseline = JSON.parse(
    await Deno.readTextFile(new URL("./slop_baseline.json", import.meta.url)),
  );
  await writeAuditSidecar({
    resultsDir: join(import.meta.dirname!, "../results"),
    audit: "slop",
    rulesImplemented: ["todo-in-prod"],
    findings,
    baseline: baseline.findings,
  });
  const diff = diffAgainstBaseline(findings, baseline.findings);
  if (!isAuditClean(diff)) throw new Error(formatBaselineFailure(diff));
});
```

`deno.json`:

```jsonc
{
  "imports": { "@realdigit/test-reporting": "jsr:@realdigit/test-reporting@^0.1" },
  "tasks": {
    "report": "deno run --allow-read --allow-write tests/reporting/generate.ts"
  }
}
```

## Behaviour

- `writeAuditSidecar` drops `architecture-<audit>-findings-<iso>.json` into
  `resultsDir`. Latest sidecar per `audit` wins.
- `parseJUnit` + `writeSuiteRun` drop a suite JSON next to the sidecars. Failed
  tests in the latest run of a suite are blockers.
- `generate` reads every JSON under `resultsDir` and writes HTML + `data/`.
- Gate: `ready` is false when any sidecar has unbaselined findings or any latest
  suite run has `failed > 0`.

## Permissions

| Flag | Why |
|------|-----|
| `--allow-read=<resultsDir>,<package>` | sidecars in, `style.css` from the package |
| `--allow-write=<reportDir>` | HTML + `data/` out |
