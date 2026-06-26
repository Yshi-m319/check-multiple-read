import { describe, expect, it } from "vitest";
import { extractSessionTitle } from "./sessionTitle.js";

function line(obj: unknown): string {
  return JSON.stringify(obj);
}

describe("extractSessionTitle", () => {
  it("ai-title行からタイトルを抽出する", () => {
    const jsonl = [
      line({ type: "user", message: { content: "hi" } }),
      line({ type: "ai-title", aiTitle: "claude-code-session-visualizer", sessionId: "s1" }),
    ].join("\n");

    expect(extractSessionTitle(jsonl)).toBe("claude-code-session-visualizer");
  });

  it("ai-title行が複数ある場合は最後の値を返す", () => {
    const jsonl = [
      line({ type: "ai-title", aiTitle: "old-title", sessionId: "s1" }),
      line({ type: "ai-title", aiTitle: "new-title", sessionId: "s1" }),
    ].join("\n");

    expect(extractSessionTitle(jsonl)).toBe("new-title");
  });

  it("ai-title行が存在しない場合はnullを返す", () => {
    const jsonl = line({ type: "user", message: { content: "hi" } });
    expect(extractSessionTitle(jsonl)).toBeNull();
  });

  it("不正な形式の行を無視する", () => {
    const jsonl = ["not json", line({ type: "ai-title", aiTitle: "ok", sessionId: "s1" })].join("\n");
    expect(extractSessionTitle(jsonl)).toBe("ok");
  });

  it("空文字列の場合はnullを返す", () => {
    expect(extractSessionTitle("")).toBeNull();
  });
});
