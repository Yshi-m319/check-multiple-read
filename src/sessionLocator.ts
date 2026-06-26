import { existsSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

function encodeProjectDir(cwd: string): string {
  return resolve(cwd).replace(/[/.]/g, "-");
}

/**
 * Resolves a session jsonl path from a CLI argument that may be:
 * - a path ending in .jsonl
 * - a bare session id (looked up under the current project's log dir)
 * - undefined (falls back to the most recently modified session for cwd)
 */
export function resolveSessionPath(arg: string | undefined, cwd: string): string {
  if (arg && arg.endsWith(".jsonl")) {
    if (!existsSync(arg)) throw new Error(`session file not found: ${arg}`);
    return arg;
  }

  const projectDir = join(homedir(), ".claude", "projects", encodeProjectDir(cwd));
  if (!existsSync(projectDir)) {
    throw new Error(`no Claude Code session logs found for ${cwd} (expected ${projectDir})`);
  }

  if (arg) {
    const candidate = join(projectDir, `${arg}.jsonl`);
    if (!existsSync(candidate)) throw new Error(`session not found: ${candidate}`);
    return candidate;
  }

  const entries = readdirSync(projectDir).filter((f) => f.endsWith(".jsonl"));
  if (entries.length === 0) {
    throw new Error(`no session logs found in ${projectDir}`);
  }

  const withMtime = entries.map((f) => {
    const full = join(projectDir, f);
    return { full, mtime: statSync(full).mtimeMs };
  });
  withMtime.sort((a, b) => b.mtime - a.mtime);
  return withMtime[0]!.full;
}
