import { describe, expect, it } from "vitest";
import { parseAllEvents } from "./eventModel.js";

function line(obj: unknown): string {
  return JSON.stringify(obj);
}

function toolUse(id: string, name: string, input: Record<string, unknown>, timestamp = "t1"): string {
  return line({ timestamp, message: { content: [{ type: "tool_use", id, name, input }] } });
}

function toolResult(toolUseId: string, content: unknown, timestamp = "t2"): string {
  return line({ timestamp, message: { content: [{ type: "tool_result", tool_use_id: toolUseId, content }] } });
}

describe("parseAllEvents", () => {
  it("ReadツールのtoolUseとtoolResultからToolCallEventを生成し行範囲を抽出する", () => {
    const jsonl = [
      toolUse("tu1", "Read", { file_path: "/a.ts" }, "t1"),
      toolResult("tu1", "10\tfoo\n11\tbar\n20\tbaz", "t2"),
    ].join("\n");

    const events = parseAllEvents(jsonl);

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      toolUseId: "tu1",
      toolName: "Read",
      filePath: "/a.ts",
      lineStart: 10,
      lineEnd: 20,
      startTime: "t1",
      endTime: "t2",
    });
  });

  it("EditツールはfilePathを抽出するが行範囲は持たない", () => {
    const jsonl = [
      toolUse("tu1", "Edit", { file_path: "/a.ts", old_string: "x", new_string: "y" }, "t1"),
      toolResult("tu1", "", "t2"),
    ].join("\n");

    const [event] = parseAllEvents(jsonl);

    expect(event).toMatchObject({ toolName: "Edit", filePath: "/a.ts" });
    expect(event!.lineStart).toBeUndefined();
    expect(event!.lineEnd).toBeUndefined();
  });

  it("WriteツールはfilePathを抽出するが行範囲は持たない", () => {
    const jsonl = [
      toolUse("tu1", "Write", { file_path: "/b.ts", content: "hello" }, "t1"),
      toolResult("tu1", "", "t2"),
    ].join("\n");

    const [event] = parseAllEvents(jsonl);

    expect(event).toMatchObject({ toolName: "Write", filePath: "/b.ts" });
    expect(event!.lineStart).toBeUndefined();
  });

  it("Bashのsedコマンドからファイルパスと行範囲を抽出する", () => {
    const jsonl = [
      toolUse("tu1", "Bash", { command: "sed -n '5,15p' /src/foo.ts" }, "t1"),
      toolResult("tu1", "output", "t2"),
    ].join("\n");

    const [event] = parseAllEvents(jsonl);

    expect(event).toMatchObject({
      toolName: "Bash",
      filePath: "/src/foo.ts",
      lineStart: 5,
      lineEnd: 15,
    });
  });

  it("ファイル操作を持たないツール（Grep等）はfilePathなしでイベントを生成する", () => {
    const jsonl = [
      toolUse("tu1", "Grep", { pattern: "foo", path: "." }, "t1"),
      toolResult("tu1", "match result", "t2"),
    ].join("\n");

    const [event] = parseAllEvents(jsonl);

    expect(event).toMatchObject({ toolName: "Grep" });
    expect(event!.filePath).toBeUndefined();
  });

  it("tool_resultのタイムスタンプをendTimeとして使用する", () => {
    const jsonl = [
      toolUse("tu1", "Bash", { command: "ls" }, "2026-01-01T00:00:00.000Z"),
      toolResult("tu1", "a.ts", "2026-01-01T00:00:01.500Z"),
    ].join("\n");

    const [event] = parseAllEvents(jsonl);

    expect(event!.startTime).toBe("2026-01-01T00:00:00.000Z");
    expect(event!.endTime).toBe("2026-01-01T00:00:01.500Z");
  });

  it("tool_resultが存在しないイベントはendTimeがnullになる", () => {
    const jsonl = toolUse("tu1", "Read", { file_path: "/a.ts" }, "t1");

    const [event] = parseAllEvents(jsonl);

    expect(event!.endTime).toBeNull();
  });

  it("resultが2000文字を超える場合に先頭2000文字に切り詰める", () => {
    const longContent = "1\t" + "x".repeat(3000);
    const jsonl = [
      toolUse("tu1", "Read", { file_path: "/a.ts" }, "t1"),
      toolResult("tu1", longContent, "t2"),
    ].join("\n");

    const [event] = parseAllEvents(jsonl);

    expect(event!.result).toHaveLength(2000);
  });

  it("resultが文字列でない場合はJSONシリアライズして格納する", () => {
    const jsonl = [
      toolUse("tu1", "Grep", { pattern: "x" }, "t1"),
      toolResult("tu1", [{ file: "a.ts", match: "foo" }], "t2"),
    ].join("\n");

    const [event] = parseAllEvents(jsonl);

    expect(typeof event!.result).toBe("string");
    expect(event!.result).toContain("a.ts");
  });

  it("同一メッセージ内の並列ツール呼び出しをすべて抽出する", () => {
    const jsonl = [
      line({
        timestamp: "t1",
        message: {
          content: [
            { type: "tool_use", id: "tu1", name: "Read", input: { file_path: "/a.ts" } },
            { type: "tool_use", id: "tu2", name: "Read", input: { file_path: "/b.ts" } },
          ],
        },
      }),
      line({
        timestamp: "t2",
        message: {
          content: [
            { type: "tool_result", tool_use_id: "tu1", content: "1\tfoo" },
            { type: "tool_result", tool_use_id: "tu2", content: "1\tbar" },
          ],
        },
      }),
    ].join("\n");

    const events = parseAllEvents(jsonl);

    expect(events).toHaveLength(2);
    expect(events.map((e) => e.filePath).sort()).toEqual(["/a.ts", "/b.ts"]);
  });

  it("startTime順にソートして返す", () => {
    const jsonl = [
      toolUse("tu1", "Bash", { command: "ls" }, "t2"),
      toolResult("tu1", "", "t3"),
      toolUse("tu2", "Bash", { command: "pwd" }, "t1"),
      toolResult("tu2", "", "t2"),
    ].join("\n");

    const events = parseAllEvents(jsonl);

    expect(events[0]!.toolUseId).toBe("tu2");
    expect(events[1]!.toolUseId).toBe("tu1");
  });

  it("不正なJSON行を無視する", () => {
    const jsonl = ["not json", toolUse("tu1", "Bash", { command: "ls" }), toolResult("tu1", "")].join("\n");

    expect(() => parseAllEvents(jsonl)).not.toThrow();
    expect(parseAllEvents(jsonl)).toHaveLength(1);
  });
});
