import { join } from "@std/path";
import type { SuiteRun, TestRow } from "./schema.ts";

export interface ParsedJUnit {
  passed: number;
  failed: number;
  skipped: number;
  durationMs: number;
  results: TestRow[];
}

/**
 * Tiny JUnit XML parser tailored to Deno's `--reporter=junit` output.
 * Regex-based to avoid an XML dependency.
 */
export function parseJUnit(xml: string): ParsedJUnit {
  const out: ParsedJUnit = {
    passed: 0,
    failed: 0,
    skipped: 0,
    durationMs: 0,
    results: [],
  };

  const tcRe =
    /<testcase\b([^>]*?)\s*\/>|<testcase\b([^>]*)>([\s\S]*?)<\/testcase>/g;
  let m: RegExpExecArray | null;
  while ((m = tcRe.exec(xml)) !== null) {
    const attrs = m[1] ?? m[2] ?? "";
    const inner = m[3] ?? "";
    const name = (attrs.match(/\bname="([^"]*)"/)?.[1] ?? "").trim();
    const classname = (attrs.match(/\bclassname="([^"]*)"/)?.[1] ?? "").trim();
    const timeStr = attrs.match(/\btime="([^"]*)"/)?.[1] ?? "0";
    const durationMs = Math.round(parseFloat(timeStr) * 1000);
    const fullName = classname && classname !== name
      ? `${classname} > ${name}`
      : name;

    let status: TestRow["status"] = "passed";
    let message: string | undefined;
    if (/<skipped\b/.test(inner)) {
      status = "skipped";
      out.skipped++;
    } else if (/<failure\b|<error\b/.test(inner)) {
      status = "failed";
      out.failed++;
      const body = inner.match(/<(?:failure|error)\b[^>]*>([\s\S]*?)<\//);
      message = decodeXml(body?.[1] ?? "").trim() || undefined;
    } else {
      out.passed++;
    }
    out.durationMs += durationMs;
    out.results.push({ name: fullName, status, durationMs, message });
  }

  const suiteTime = xml.match(/<testsuite\b[^>]*\btime="([^"]*)"/)?.[1];
  if (suiteTime) {
    out.durationMs = Math.round(parseFloat(suiteTime) * 1000);
  }
  return out;
}

function decodeXml(s: string): string {
  return s
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&");
}

export interface WriteSuiteRunArgs {
  resultsDir: string;
  suite: string;
  category: string;
  parsed: ParsedJUnit;
  now?: Date;
}

/** Persist a parsed JUnit run as `<suite>-<iso>.json` in the results folder. */
export async function writeSuiteRun(args: WriteSuiteRunArgs): Promise<string> {
  const timestamp = (args.now ?? new Date()).toISOString();
  const run: SuiteRun = {
    suite: args.suite,
    timestamp,
    category: args.category,
    passed: args.parsed.passed,
    failed: args.parsed.failed,
    skipped: args.parsed.skipped,
    durationMs: args.parsed.durationMs,
    results: args.parsed.results,
  };
  await Deno.mkdir(args.resultsDir, { recursive: true });
  const fname = `${args.suite}-${timestamp.replace(/[:.]/g, "-")}.json`;
  const out = join(args.resultsDir, fname);
  await Deno.writeTextFile(out, JSON.stringify(run, null, 2) + "\n");
  return out;
}
