import { parseBashCommandForReads } from "./bashFileReadParser.js";

export type ToolCallEvent = {
  toolUseId: string;
  toolName: string;
  input: Record<string, unknown>;
  result: string | null;
  startTime: string;
  endTime: string | null;
  filePath?: string;
  lineStart?: number;
  lineEnd?: number;
};

type PendingToolUse = {
  name: string;
  input: Record<string, unknown>;
  timestamp: string;
};

type ToolUseContent = {
  type: "tool_use";
  id: string;
  name: string;
  input: Record<string, unknown>;
};

type ToolResultContent = {
  type: "tool_result";
  tool_use_id: string;
  content: unknown;
};

type LogLine = {
  timestamp?: string;
  message?: { content?: unknown };
};

const RESULT_MAX_LEN = 2000;

function rangeFromNumberedContent(content: string): { start: number; end: number } | null {
  const lines = content.split("\n").filter((l) => l.length > 0);
  if (lines.length === 0) return null;
  const firstMatch = lines[0]!.match(/^(\d+)\t/);
  const lastMatch = lines[lines.length - 1]!.match(/^(\d+)\t/);
  if (!firstMatch || !lastMatch) return null;
  return { start: Number(firstMatch[1]), end: Number(lastMatch[1]) };
}

export function parseAllEvents(jsonlText: string): ToolCallEvent[] {
  const pending = new Map<string, PendingToolUse>();
  const events: ToolCallEvent[] = [];

  for (const line of jsonlText.split("\n")) {
    if (!line.trim()) continue;
    let parsed: LogLine;
    try {
      parsed = JSON.parse(line) as LogLine;
    } catch {
      continue;
    }

    const timestamp = parsed.timestamp ?? "";
    const content = parsed.message?.content;
    if (!Array.isArray(content)) continue;

    for (const block of content as Array<Record<string, unknown>>) {
      if (!block || typeof block !== "object") continue;

      if (block["type"] === "tool_use") {
        const tu = block as unknown as ToolUseContent;
        pending.set(tu.id, { name: tu.name, input: tu.input, timestamp });
      }

      if (block["type"] === "tool_result") {
        const tr = block as unknown as ToolResultContent;
        const p = pending.get(tr.tool_use_id);
        if (!p) continue;
        pending.delete(tr.tool_use_id);

        const fullContent =
          typeof tr.content === "string"
            ? tr.content
            : tr.content != null
              ? JSON.stringify(tr.content)
              : null;

        const event: ToolCallEvent = {
          toolUseId: tr.tool_use_id,
          toolName: p.name,
          input: p.input,
          result: fullContent ? fullContent.slice(0, RESULT_MAX_LEN) : null,
          startTime: p.timestamp,
          endTime: timestamp || null,
        };

        if (p.name === "Read") {
          const filePath = p.input["file_path"] as string | undefined;
          if (filePath && fullContent) {
            const range = rangeFromNumberedContent(fullContent);
            if (range) {
              event.filePath = filePath;
              event.lineStart = range.start;
              event.lineEnd = range.end;
            }
          }
        } else if (p.name === "Edit" || p.name === "Write" || p.name === "MultiEdit") {
          const filePath = p.input["file_path"] as string | undefined;
          if (filePath) event.filePath = filePath;
        } else if (p.name === "Bash") {
          const command = p.input["command"] as string | undefined;
          if (command) {
            const reads = parseBashCommandForReads(command, () => null);
            const first = reads[0];
            if (first) {
              event.filePath = first.filePath;
              event.lineStart = first.lineStart;
              event.lineEnd = first.lineEnd;
            }
          }
        }

        events.push(event);
      }
    }
  }

  // tool_result 未到着のイベント（セッション中断等）
  for (const [id, p] of pending) {
    events.push({
      toolUseId: id,
      toolName: p.name,
      input: p.input,
      result: null,
      startTime: p.timestamp,
      endTime: null,
    });
  }

  return events.sort((a, b) => a.startTime.localeCompare(b.startTime));
}
