import { readFileSync } from "node:fs";
import { parseBashCommandForReads } from "./bashFileReadParser.js";
import type { MutationEvent, ReadEvent } from "./types.js";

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
  type?: string;
  timestamp?: string;
  message?: {
    content?: unknown;
  };
};

export type ParsedSession = {
  readEvents: ReadEvent[];
  mutationEvents: MutationEvent[];
};

function lineCountFromDisk(filePath: string): number | null {
  try {
    const text = readFileSync(filePath, "utf8");
    const lines = text.split("\n");
    return lines[lines.length - 1] === "" ? lines.length - 1 : lines.length;
  } catch {
    return null;
  }
}

function rangeFromNumberedContent(content: string): { start: number; end: number } | null {
  const lines = content.split("\n").filter((l) => l.length > 0);
  if (lines.length === 0) return null;
  const firstMatch = lines[0]!.match(/^(\d+)\t/);
  const lastMatch = lines[lines.length - 1]!.match(/^(\d+)\t/);
  if (!firstMatch || !lastMatch) return null;
  return { start: Number(firstMatch[1]), end: Number(lastMatch[1]) };
}

export function parseSessionJsonl(jsonlText: string): ParsedSession {
  const readEvents: ReadEvent[] = [];
  const mutationEvents: MutationEvent[] = [];

  const toolUseById = new Map<
    string,
    { name: string; input: Record<string, unknown>; timestamp: string }
  >();

  const lines = jsonlText.split("\n").filter((l) => l.trim().length > 0);

  for (const line of lines) {
    let parsed: LogLine;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    const timestamp = parsed.timestamp ?? "";
    const content = parsed.message?.content;
    if (!Array.isArray(content)) continue;

    for (const block of content as Array<ToolUseContent | ToolResultContent | Record<string, unknown>>) {
      if (!block || typeof block !== "object") continue;

      if ((block as ToolUseContent).type === "tool_use") {
        const tu = block as ToolUseContent;
        toolUseById.set(tu.id, { name: tu.name, input: tu.input, timestamp });

        if (tu.name === "Edit" || tu.name === "Write" || tu.name === "MultiEdit") {
          const filePath = tu.input.file_path as string | undefined;
          if (filePath) mutationEvents.push({ filePath, timestamp });
        }

        if (tu.name === "Bash") {
          const command = tu.input.command as string | undefined;
          if (command) {
            const candidates = parseBashCommandForReads(command, lineCountFromDisk);
            for (const c of candidates) {
              readEvents.push({
                tool: c.tool,
                filePath: c.filePath,
                lineStart: c.lineStart,
                lineEnd: c.lineEnd,
                timestamp,
                toolUseId: tu.id,
              });
            }
          }
        }
      }

      if ((block as ToolResultContent).type === "tool_result") {
        const tr = block as ToolResultContent;
        const toolUse = toolUseById.get(tr.tool_use_id);
        if (!toolUse || toolUse.name !== "Read") continue;
        if (typeof tr.content !== "string") continue;

        const range = rangeFromNumberedContent(tr.content);
        if (!range) continue;

        const filePath = toolUse.input.file_path as string | undefined;
        if (!filePath) continue;

        readEvents.push({
          tool: "Read",
          filePath,
          lineStart: range.start,
          lineEnd: range.end,
          timestamp: toolUse.timestamp,
          toolUseId: tr.tool_use_id,
        });
      }
    }
  }

  return { readEvents, mutationEvents };
}
