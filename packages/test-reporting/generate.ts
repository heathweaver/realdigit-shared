import { join } from "@std/path";
import { walk } from "@std/fs/walk";
import type {
  AuditSidecar,
  StatusArchitecture,
  StatusBlocker,
  StatusJson,
  SuiteRun,
} from "./schema.ts";

export interface GenerateOptions {
  /** Raw per-run JSON (tests/results). */
  resultsDir: string;
  /** HTML + data/ output (tests/reporting). */
  reportDir: string;
  /** Shown in the sidebar brand. */
  title?: string;
  now?: Date;
}

export interface GenerateResult {
  status: StatusJson;
  statusPath: string;
  pages: string[];
}

/**
 * Read every JSON file under `resultsDir` and emit:
 * - `reportDir/*.html` — human report
 * - `reportDir/data/status.json` + `data/*.md` — cheap agent reads
 *
 * Do not rerun tests to ask whether the last run passed. Read `data/status.json`.
 */
export async function generate(opts: GenerateOptions): Promise<GenerateResult> {
  const title = opts.title ?? "Tests";
  const generatedAt = (opts.now ?? new Date()).toISOString();
  const { sidecars, runs } = await loadResults(opts.resultsDir);
  const status = buildStatus(sidecars, runs, generatedAt);

  const dataDir = join(opts.reportDir, "data");
  await Deno.mkdir(dataDir, { recursive: true });
  await Deno.mkdir(opts.reportDir, { recursive: true });

  const css = await Deno.readTextFile(new URL("./style.css", import.meta.url));
  await Deno.writeTextFile(join(opts.reportDir, "style.css"), css);

  const indexPath = join(opts.reportDir, "index.html");
  const architecturePath = join(opts.reportDir, "architecture.html");
  const pages = [indexPath, architecturePath];
  await Deno.writeTextFile(indexPath, pageIndex(title, status, sidecars, runs));
  await Deno.writeTextFile(
    architecturePath,
    pageArchitecture(title, sidecars, runs),
  );

  const categories = [...new Set(runs.map((r) => r.category))].sort();
  for (const cat of categories) {
    const path = join(opts.reportDir, `${cat}.html`);
    await Deno.writeTextFile(path, pageCategory(title, cat, runs));
    pages.push(path);
    await Deno.writeTextFile(
      join(dataDir, `${cat}.md`),
      markdownCategory(cat, runs),
    );
  }

  await Deno.writeTextFile(
    join(dataDir, "architecture.md"),
    markdownArchitecture(sidecars),
  );
  await Deno.writeTextFile(join(dataDir, "status.md"), markdownStatus(status));
  const statusPath = join(dataDir, "status.json");
  await Deno.writeTextFile(statusPath, JSON.stringify(status, null, 2) + "\n");

  return { status, statusPath, pages };
}

async function loadResults(
  resultsDir: string,
): Promise<{ sidecars: AuditSidecar[]; runs: SuiteRun[] }> {
  const latest = new Map<string, AuditSidecar>();
  const runs: SuiteRun[] = [];
  try {
    await Deno.stat(resultsDir);
  } catch {
    return { sidecars: [], runs: [] };
  }
  for await (
    const entry of walk(resultsDir, { exts: [".json"], includeDirs: false })
  ) {
    let raw: unknown;
    try {
      raw = JSON.parse(await Deno.readTextFile(entry.path));
    } catch {
      continue;
    }
    if (!raw || typeof raw !== "object") continue;
    const obj = raw as Record<string, unknown>;
    if (
      typeof obj.audit === "string" && Array.isArray(obj.rules_implemented)
    ) {
      const sc = obj as unknown as AuditSidecar;
      const prior = latest.get(sc.audit);
      if (!prior || prior.ran_at < sc.ran_at) latest.set(sc.audit, sc);
      continue;
    }
    if (
      typeof obj.suite === "string" && typeof obj.category === "string" &&
      Array.isArray(obj.results)
    ) {
      runs.push(obj as unknown as SuiteRun);
    }
  }
  return {
    sidecars: [...latest.values()].sort((a, b) =>
      a.audit.localeCompare(b.audit)
    ),
    runs: runs.sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
  };
}

function buildStatus(
  sidecars: AuditSidecar[],
  runs: SuiteRun[],
  generatedAt: string,
): StatusJson {
  const blockers: StatusBlocker[] = [];
  const counts: Record<string, number> = {};
  const latestBySuite = new Map<string, SuiteRun>();
  for (const run of runs) {
    const prior = latestBySuite.get(run.suite);
    if (!prior || prior.timestamp < run.timestamp) {
      latestBySuite.set(run.suite, run);
    }
  }
  for (const run of latestBySuite.values()) {
    counts[run.category] = (counts[run.category] ?? 0) + 1;
    if (run.failed > 0) {
      blockers.push({
        page: run.category,
        severity: "blocker",
        message: `${run.suite}: ${run.failed} failed`,
      });
    }
  }
  counts.architecture = sidecars.length;
  for (const sc of sidecars) {
    if (sc.summary.unbaselined > 0) {
      blockers.push({
        page: "architecture",
        severity: "blocker",
        message: `${sc.audit}: ${sc.summary.unbaselined} unbaselined finding${
          sc.summary.unbaselined === 1 ? "" : "s"
        }`,
      });
    }
  }
  const timestamps = [
    ...sidecars.map((s) => s.ran_at),
    ...runs.map((r) => r.timestamp),
    generatedAt,
  ].sort();
  const architecture: StatusArchitecture[] = sidecars.map((sc) => ({
    audit: sc.audit,
    ran_at: sc.ran_at,
    rules_implemented: sc.rules_implemented.length,
    total: sc.summary.total,
    baselined: sc.summary.baselined,
    unbaselined: sc.summary.unbaselined,
    review: sc.summary.review,
  }));
  return {
    generated_at: generatedAt,
    ready: blockers.length === 0,
    last_run: timestamps[timestamps.length - 1] ?? generatedAt,
    suites_recorded: latestBySuite.size + sidecars.length,
    counts,
    blockers,
    architecture,
  };
}

function esc(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function layout(
  title: string,
  active: string,
  body: string,
  nav: Array<{ href: string; label: string }>,
): string {
  const links = nav.map((n) =>
    `<a class="nav-link${
      n.label === active ? " active" : ""
    }" href="${n.href}">${esc(n.label)}</a>`
  ).join("\n");
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>${esc(active)} — ${esc(title)}</title>
  <link rel="stylesheet" href="style.css"/>
</head>
<body>
  <nav class="sidenav">
    <div class="brand">${esc(title)}</div>
    <div class="nav">${links}</div>
    <div class="meta">Read data/status.json first. Do not rerun to ask if it passed.</div>
  </nav>
  <main>${body}</main>
</body>
</html>
`;
}

function navFor(runs: SuiteRun[]): Array<{ href: string; label: string }> {
  const cats = [...new Set(runs.map((r) => r.category))].sort();
  return [
    { href: "index.html", label: "Overview" },
    { href: "architecture.html", label: "Architecture" },
    ...cats.map((c) => ({
      href: `${c}.html`,
      label: c.charAt(0).toUpperCase() + c.slice(1),
    })),
  ];
}

function pageIndex(
  title: string,
  status: StatusJson,
  sidecars: AuditSidecar[],
  runs: SuiteRun[],
): string {
  const banner = status.ready
    ? `<section class="ship-banner ready"><div class="ship-status">READY</div><div class="ship-detail">No blockers · last run ${
      esc(status.last_run)
    }</div></section>`
    : `<section class="ship-banner blocked"><div class="ship-status">NOT READY · ${status.blockers.length} blocker${
      status.blockers.length === 1 ? "" : "s"
    }</div><div class="ship-detail">${
      status.blockers.map((b) => esc(b.message)).join(" · ")
    }</div></section>`;
  const auditCards = sidecars.map((sc) =>
    `<div class="stat"><div class="n">${sc.summary.unbaselined}</div><div class="l">${
      esc(sc.audit)
    } unbaselined</div></div>`
  ).join("");
  const latestByCat = new Map<string, SuiteRun>();
  for (const run of runs) {
    if (!latestByCat.has(run.category)) latestByCat.set(run.category, run);
  }
  const suiteCards = [...latestByCat.entries()].map(([cat, run]) =>
    `<div class="stat"><div class="n">${run.passed}/${
      run.passed + run.failed + run.skipped
    }</div><div class="l">${esc(cat)} passed</div></div>`
  ).join("");
  const body = `
    <div class="hero">
      <h1>Overview</h1>
      <p class="muted">Agents: read <code>data/status.json</code>. Humans: these pages.</p>
    </div>
    ${banner}
    <div class="quick-stats">${auditCards}${suiteCards}</div>
  `;
  return layout(title, "Overview", body, navFor(runs));
}

function pageArchitecture(
  title: string,
  sidecars: AuditSidecar[],
  runs: SuiteRun[],
): string {
  const sections = sidecars.length === 0
    ? `<p class="empty">No audit sidecars. Each audit should call <code>writeAuditSidecar</code>.</p>`
    : sidecars.map(renderSidecar).join("\n");
  const body = `
    <div class="hero">
      <h1>Architecture</h1>
      <p class="muted">One sidecar per audit. Unbaselined findings are blockers.</p>
    </div>
    ${sections}
  `;
  return layout(title, "Architecture", body, navFor(runs));
}

function renderSidecar(sc: AuditSidecar): string {
  const s = sc.summary;
  const ruleRows = sc.rules_implemented.map((rule) => {
    const count = s.by_rule[rule] ?? 0;
    return `<tr><td><code>${
      esc(rule)
    }</code></td><td class="num">${count}</td></tr>`;
  }).join("");
  const findingRows = sc.findings.map((f) => {
    const flag = f.baselined
      ? '<span class="muted">baselined</span>'
      : '<span class="status-bad">unbaselined</span>';
    return `<tr><td><span class="badge">${
      esc(f.severity)
    }</span></td><td><code>${esc(f.rule)}</code></td><td><code>${
      esc(f.file)
    }</code></td><td>${flag}</td></tr>`;
  }).join("");
  return `<section>
    <h2>${
    esc(sc.audit)
  } <span class="muted">(${sc.rules_implemented.length} rules · ${s.total} findings)</span></h2>
    <div class="quick-stats">
      <div class="stat"><div class="n">${s.unbaselined}</div><div class="l">Unbaselined</div></div>
      <div class="stat"><div class="n">${s.baselined}</div><div class="l">Baselined</div></div>
      <div class="stat"><div class="n">${s.review}</div><div class="l">Review</div></div>
    </div>
    <table class="wide"><thead><tr><th>rule</th><th class="num">findings</th></tr></thead><tbody>${ruleRows}</tbody></table>
    <table class="wide"><thead><tr><th>severity</th><th>rule</th><th>file</th><th>baseline</th></tr></thead><tbody>${findingRows}</tbody></table>
  </section>`;
}

function pageCategory(title: string, cat: string, runs: SuiteRun[]): string {
  const mine = runs.filter((r) => r.category === cat);
  const latest = mine[0];
  const rows = (latest?.results ?? []).map((row) => {
    const cls = row.status === "failed"
      ? "status-bad"
      : row.status === "skipped"
      ? "muted"
      : "status-good";
    const msg = row.message ? esc(row.message) : "";
    return `<tr><td class="${cls}">${esc(row.status)}</td><td><code>${
      esc(row.name)
    }</code></td><td>${msg}</td></tr>`;
  }).join("");
  const label = cat.charAt(0).toUpperCase() + cat.slice(1);
  const table = rows
    ? `<section><h2>Tests</h2><table class="wide"><thead><tr><th>status</th><th>test</th><th>message</th></tr></thead><tbody>${rows}</tbody></table></section>`
    : `<p class="empty">No tests in the latest run.</p>`;
  const body = `
    <div class="hero">
      <h1>${esc(label)}</h1>
      <p class="muted">${
    latest
      ? `${latest.passed} passed · ${latest.failed} failed · ${latest.skipped} skipped`
      : "No runs yet."
  }</p>
    </div>
    ${table}
  `;
  return layout(title, label, body, navFor(runs));
}

function markdownArchitecture(sidecars: AuditSidecar[]): string {
  const parts = [
    `# Architecture\n`,
    `**Audits:** ${sidecars.length}\n`,
  ];
  for (const sc of sidecars) {
    parts.push(`## \`${sc.audit}\`\n`);
    parts.push(
      `- Rules implemented: **${sc.rules_implemented.length}**\n- Findings total: **${sc.summary.total}**\n- Baselined: **${sc.summary.baselined}** · Unbaselined: **${sc.summary.unbaselined}**\n- Last run: ${sc.ran_at}\n`,
    );
    parts.push(
      `| severity | rule | file | baseline |\n| --- | --- | --- | --- |\n`,
    );
    for (const f of sc.findings) {
      parts.push(
        `| ${f.severity} | \`${f.rule}\` | \`${f.file}\` | ${
          f.baselined ? "baselined" : "unbaselined"
        } |\n`,
      );
    }
    parts.push("\n");
  }
  return parts.join("");
}

function markdownCategory(cat: string, runs: SuiteRun[]): string {
  const mine = runs.filter((r) => r.category === cat);
  const latest = mine[0];
  const lines = [
    `# ${cat}\n`,
    latest
      ? `**Last run:** ${latest.timestamp} · ${latest.passed} passed · ${latest.failed} failed · ${latest.skipped} skipped\n`
      : "No runs.\n",
  ];
  if (latest) {
    const fails = latest.results.filter((r) => r.status === "failed");
    if (fails.length > 0) {
      lines.push(`\n## Failures\n`);
      for (const f of fails) {
        lines.push(`- \`${f.name}\`${f.message ? `: ${f.message}` : ""}\n`);
      }
    }
  }
  return lines.join("");
}

function markdownStatus(status: StatusJson): string {
  const lines = [
    `# Status — ${status.ready ? "READY" : "NOT READY"}`,
    status.blockers.length ? ` · ${status.blockers.length} blockers` : "",
    `\n\n**Last run:** ${status.last_run}\n`,
  ];
  if (status.blockers.length > 0) {
    lines.push(`\n## Blockers\n`);
    for (const b of status.blockers) {
      lines.push(`- **${b.page}** — ${b.message}\n`);
    }
  }
  lines.push(`\n## Architecture\n`);
  for (const a of status.architecture) {
    lines.push(
      `- \`${a.audit}\`: ${a.rules_implemented} rules, ${a.total} findings, ${a.unbaselined} unbaselined\n`,
    );
  }
  lines.push(
    `\nRead \`data/status.json\` instead of rerunning tests.\n`,
  );
  return lines.join("");
}
