#!/usr/bin/env -S npx tsx
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { readFileSync } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import { join, basename } from "node:path";
import { homedir } from "node:os";
import { build } from "esbuild";
import { parseAllEvents } from "./eventModel.js";
import { assignLanes } from "./laneLayout.js";
import { buildOverlapGroups } from "./highlightEngine.js";
import { extractSessionTitle } from "./sessionTitle.js";

const PORT = 3000;

async function buildFrontend(): Promise<string> {
  const entryPoint = new URL("./frontend/app.ts", import.meta.url).pathname;
  const result = await build({
    entryPoints: [entryPoint],
    bundle: true,
    write: false,
    format: "esm",
    target: "es2022",
    logLevel: "silent",
  });
  return result.outputFiles[0]!.text;
}

type SessionInfo = {
  id: string;
  path: string;
  project: string;
  modifiedAt: string;
  name: string | null;
};

async function listSessions(): Promise<SessionInfo[]> {
  const projectsDir = join(homedir(), ".claude", "projects");
  const sessions: SessionInfo[] = [];

  let projectDirs: string[];
  try {
    projectDirs = await readdir(projectsDir);
  } catch {
    return sessions;
  }

  for (const project of projectDirs) {
    const projectPath = join(projectsDir, project);
    let files: string[];
    try {
      files = await readdir(projectPath);
    } catch {
      continue;
    }
    for (const file of files) {
      if (!file.endsWith(".jsonl")) continue;
      const filePath = join(projectPath, file);
      const s = await stat(filePath).catch(() => null);
      if (!s) continue;
      const jsonlText = await readFile(filePath, "utf8").catch(() => "");
      sessions.push({
        id: basename(file, ".jsonl"),
        path: filePath,
        project,
        modifiedAt: s.mtime.toISOString(),
        name: extractSessionTitle(jsonlText),
      });
    }
  }

  return sessions.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
}

async function getSessionData(id: string): Promise<object | null> {
  const sessions = await listSessions();
  const session = sessions.find((s) => s.id === id);
  if (!session) return null;

  const jsonlText = readFileSync(session.path, "utf8");
  const events = parseAllEvents(jsonlText);
  const lanes = assignLanes(events);
  const overlapGroups = buildOverlapGroups(events);

  return { session, events, lanes, overlapGroups };
}

const INDEX_HTML = `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Session Visualizer</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: monospace; background: #1a1a1a; color: #e0e0e0; height: 100vh; display: flex; flex-direction: column; overflow: hidden; }
    #toolbar { padding: 8px 12px; background: #252525; border-bottom: 1px solid #333; display: flex; align-items: center; gap: 12px; flex-shrink: 0; }
    #toolbar select { background: #333; color: #e0e0e0; border: 1px solid #555; padding: 4px 8px; font-family: monospace; font-size: 12px; max-width: 600px; }
    #toolbar .legend { display: flex; gap: 10px; align-items: center; font-size: 11px; color: #888; }
    .legend-item { display: flex; align-items: center; gap: 4px; }
    .legend-swatch { width: 12px; height: 12px; border-radius: 2px; }
    #main { display: flex; flex: 1; overflow: hidden; }
    #gantt-container { flex: 1; overflow: auto; position: relative; }
    #gantt-svg { width: 100%; display: block; user-select: none; }
    #detail-panel { width: 380px; border-left: 1px solid #333; overflow-y: auto; background: #1e1e1e; padding: 12px; font-size: 12px; flex-shrink: 0; }
    #detail-panel h3 { color: #9cdcfe; margin-bottom: 10px; font-size: 14px; }
    .detail-row { margin-bottom: 8px; }
    .detail-label { color: #888; font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 2px; }
    .detail-value { color: #d4d4d4; white-space: pre-wrap; word-break: break-all; }
    pre.result { background: #252525; padding: 8px; border-radius: 3px; overflow-x: auto; max-height: 320px; font-size: 11px; line-height: 1.5; color: #ce9178; }
  </style>
</head>
<body>
  <div id="toolbar">
    <span style="color:#9cdcfe;font-weight:bold;white-space:nowrap">Session Visualizer</span>
    <select id="session-select"><option value="">-- セッションを選択 --</option></select>
    <div class="legend">
      <div class="legend-item"><div class="legend-swatch" style="background:#4fc3f7"></div>Read</div>
      <div class="legend-item"><div class="legend-swatch" style="background:#ffb74d"></div>Edit/Write</div>
      <div class="legend-item"><div class="legend-swatch" style="background:#81c784"></div>Bash</div>
      <div class="legend-item"><div class="legend-swatch" style="background:#4db6ac"></div>Grep</div>
      <div class="legend-item"><div class="legend-swatch" style="background:#ce93d8"></div>Task/Agent</div>
      <div class="legend-item"><div class="legend-swatch" style="background:#90a4ae"></div>その他</div>
    </div>
  </div>
  <div id="main">
    <div id="gantt-container"><svg id="gantt-svg"></svg></div>
    <div id="detail-panel"><p style="color:#555">セルをクリックすると詳細を表示します</p></div>
  </div>
  <script type="module" src="/app.js"></script>
</body>
</html>`;

async function handleRequest(req: IncomingMessage, res: ServerResponse, frontendJs: string): Promise<void> {
  const url = req.url ?? "/";

  if (url === "/" || url === "/index.html") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(INDEX_HTML);
    return;
  }

  if (url === "/app.js") {
    res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
    res.end(frontendJs);
    return;
  }

  if (url === "/api/sessions") {
    const sessions = await listSessions();
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(sessions));
    return;
  }

  const sessionMatch = url.match(/^\/api\/sessions\/([^/?]+)/);
  if (sessionMatch) {
    const id = decodeURIComponent(sessionMatch[1]!);
    const data = await getSessionData(id).catch(() => null);
    if (!data) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("Not found");
      return;
    }
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(data));
    return;
  }

  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("Not found");
}

async function main(): Promise<void> {
  console.log("フロントエンドをビルド中…");
  const frontendJs = await buildFrontend();

  const server = createServer((req, res) => {
    handleRequest(req, res, frontendJs).catch((err: unknown) => {
      console.error(err);
      if (!res.headersSent) {
        res.writeHead(500, { "Content-Type": "text/plain" });
        res.end("Internal server error");
      }
    });
  });

  server.listen(PORT, () => {
    console.log(`http://localhost:${PORT}`);
  });
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
