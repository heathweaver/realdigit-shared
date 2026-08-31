import type { StatusJson } from "./schema.ts";

export interface GateResult {
  ready: boolean;
  blockers: string[];
  status: StatusJson;
}

/**
 * Read `data/status.json` and decide ready / not ready.
 * Exit code is the caller's job — this returns the verdict.
 */
export async function readStatus(statusPath: string): Promise<StatusJson> {
  const raw = await Deno.readTextFile(statusPath);
  return JSON.parse(raw) as StatusJson;
}

export function gateFromStatus(status: StatusJson): GateResult {
  return {
    ready: status.ready,
    blockers: status.blockers.map((b) => `${b.page}: ${b.message}`),
    status,
  };
}

/** Convenience: load status.json and return the gate verdict. */
export async function gate(statusPath: string): Promise<GateResult> {
  return gateFromStatus(await readStatus(statusPath));
}
