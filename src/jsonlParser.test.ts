import { describe, expect, it } from "vitest";
import { parseSessionJsonl } from "./jsonlParser.js";

function line(obj: unknown): string {
  return JSON.stringify(obj);
}

describe("parseSessionJsonl", () => {
  it("番号付きtool_result内容からReadイベントの行範囲を抽出する", () => {
    const jsonl = [
      line({
        timestamp: "t1",
        message: {
          content: [
            { type: "tool_use", id: "tu1", name: "Read", input: { file_path: "/a.ts" } },
          ],
        },
      }),
      line({
        timestamp: "t1-result",
        message: {
          content: [{ type: "tool_result", tool_use_id: "tu1", content: "10\tfoo\n11\tbar\n12\tbaz" }],
        },
      }),
    ].join("\n");

    const { readEvents } = parseSessionJsonl(jsonl);
    expect(readEvents).toEqual([
      { tool: "Read", filePath: "/a.ts", lineStart: 10, lineEnd: 12, timestamp: "t1", toolUseId: "tu1" },
    ]);
  });

  it("Edit/Writeを変更イベントとして抽出する", () => {
    const jsonl = line({
      timestamp: "t1",
      message: {
        content: [{ type: "tool_use", id: "tu1", name: "Edit", input: { file_path: "/a.ts" } }],
      },
    });

    const { mutationEvents } = parseSessionJsonl(jsonl);
    expect(mutationEvents).toEqual([{ filePath: "/a.ts", timestamp: "t1" }]);
  });

  it("Bashのsedによる読み取りをReadイベントとして抽出する", () => {
    const jsonl = line({
      timestamp: "t1",
      message: {
        content: [
          {
            type: "tool_use",
            id: "tu1",
            name: "Bash",
            input: { command: "sed -n '1,5p' /a.ts" },
          },
        ],
      },
    });

    const { readEvents } = parseSessionJsonl(jsonl);
    expect(readEvents).toEqual([
      { tool: "Bash:sed", filePath: "/a.ts", lineStart: 1, lineEnd: 5, timestamp: "t1", toolUseId: "tu1" },
    ]);
  });

  it("不正な形式の行を無視する", () => {
    const jsonl = ["not json", line({ timestamp: "t1", message: {} })].join("\n");
    const result = parseSessionJsonl(jsonl);
    expect(result.readEvents).toEqual([]);
    expect(result.mutationEvents).toEqual([]);
  });
});
