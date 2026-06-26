export type BashReadCandidate = {
  tool: "Bash:cat" | "Bash:sed" | "Bash:head" | "Bash:tail";
  filePath: string;
  lineStart: number;
  lineEnd: number;
};

/**
 * Best-effort extraction of file read ranges from a Bash command string.
 * `countLines` resolves the total line count of a file (e.g. by reading it
 * from disk); it returns null if the file can't be read, in which case
 * cat/head/tail candidates that need the total are skipped.
 */
export function parseBashCommandForReads(
  command: string,
  countLines: (filePath: string) => number | null,
): BashReadCandidate[] {
  const candidates: BashReadCandidate[] = [];

  for (const m of command.matchAll(/\bsed\s+-n\s+'?(\d+)\s*,\s*(\d+)\s*p'?\s+(\S+)/g)) {
    candidates.push({
      tool: "Bash:sed",
      filePath: stripQuotes(m[3]!),
      lineStart: Number(m[1]),
      lineEnd: Number(m[2]),
    });
  }

  for (const m of command.matchAll(/\bsed\s+-n\s+'?(\d+)p'?\s+(\S+)/g)) {
    candidates.push({
      tool: "Bash:sed",
      filePath: stripQuotes(m[2]!),
      lineStart: Number(m[1]),
      lineEnd: Number(m[1]),
    });
  }

  for (const m of command.matchAll(/\bhead\s+(?:-n\s*(\d+)|-(\d+))\s+(\S+)/g)) {
    const n = Number(m[1] ?? m[2]);
    candidates.push({
      tool: "Bash:head",
      filePath: stripQuotes(m[3]!),
      lineStart: 1,
      lineEnd: n,
    });
  }

  for (const m of command.matchAll(/\bhead\s+(\S+)(?!.*-)/g)) {
    const filePath = stripQuotes(m[1]!);
    if (filePath.startsWith("-")) continue;
    candidates.push({ tool: "Bash:head", filePath, lineStart: 1, lineEnd: 10 });
  }

  for (const m of command.matchAll(/\btail\s+(?:-n\s*(\d+)|-(\d+))\s+(\S+)/g)) {
    const n = Number(m[1] ?? m[2]);
    const filePath = stripQuotes(m[3]!);
    const total = countLines(filePath);
    if (total === null) continue;
    candidates.push({
      tool: "Bash:tail",
      filePath,
      lineStart: Math.max(1, total - n + 1),
      lineEnd: total,
    });
  }

  for (const m of command.matchAll(/\bcat\s+(?:-n\s+)?(\S+)/g)) {
    const filePath = stripQuotes(m[1]!);
    if (filePath.startsWith("-")) continue;
    const total = countLines(filePath);
    if (total === null) continue;
    candidates.push({ tool: "Bash:cat", filePath, lineStart: 1, lineEnd: total });
  }

  return candidates;
}

function stripQuotes(s: string): string {
  return s.replace(/^['"]|['"]$/g, "");
}
