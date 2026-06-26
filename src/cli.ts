#!/usr/bin/env -S npx tsx
import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { parseSessionJsonl } from "./jsonlParser.js";
import { buildFileReports } from "./overlap.js";
import { resolveSessionPath } from "./sessionLocator.js";
import type { ReadEvent, SessionReport } from "./types.js";

function parseArgs(argv: string[]): { sessionArg?: string; output?: string } {
  let sessionArg: string | undefined;
  let output: string | undefined;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--output" || arg === "-o") {
      output = argv[++i];
    } else if (arg && !arg.startsWith("-")) {
      sessionArg = arg;
    }
  }

  return { sessionArg, output };
}

function groupByFile(events: ReadEvent[]): Map<string, ReadEvent[]> {
  const map = new Map<string, ReadEvent[]>();
  for (const e of events) {
    const list = map.get(e.filePath) ?? [];
    list.push(e);
    map.set(e.filePath, list);
  }
  return map;
}

function main(): void {
  const { sessionArg, output } = parseArgs(process.argv.slice(2));
  const sessionPath = resolveSessionPath(sessionArg, process.cwd());

  const jsonlText = readFileSync(sessionPath, "utf8");
  const { readEvents, mutationEvents } = parseSessionJsonl(jsonlText);

  const files = buildFileReports(groupByFile(readEvents), mutationEvents).filter(
    (f) => f.duplicateOverlapLines > 0,
  );

  const report: SessionReport = {
    session: {
      path: sessionPath,
      id: basename(sessionPath, ".jsonl"),
    },
    files,
    summary: {
      totalFilesWithOverlap: files.length,
      totalOverlapLines: files.reduce((sum, f) => sum + f.duplicateOverlapLines, 0),
    },
  };

  const json = JSON.stringify(report, null, 2);
  if (output) {
    writeFileSync(output, json);
  } else {
    console.log(json);
  }
}

main();
