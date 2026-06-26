import { describe, expect, it } from "vitest";
import { buildOverlapGroups } from "./highlightEngine.js";
import type { ToolCallEvent } from "./eventModel.js";

function event(
  id: string,
  filePath: string,
  lineStart: number,
  lineEnd: number,
): ToolCallEvent {
  return {
    toolUseId: id,
    toolName: "Read",
    input: {},
    result: null,
    startTime: "t1",
    endTime: "t2",
    filePath,
    lineStart,
    lineEnd,
  };
}

function noFileEvent(id: string): ToolCallEvent {
  return { toolUseId: id, toolName: "Bash", input: {}, result: null, startTime: "t1", endTime: "t2" };
}

describe("buildOverlapGroups", () => {
  it("行範囲が重なる2つのイベントをひとつのグループにまとめる", () => {
    const events = [event("a", "/f.ts", 1, 50), event("b", "/f.ts", 30, 80)];
    const groups = buildOverlapGroups(events);

    expect(groups).toHaveLength(1);
    expect(groups[0]!.sort()).toEqual(["a", "b"]);
  });

  it("行範囲が重ならないイベントはグループを作らない", () => {
    const events = [event("a", "/f.ts", 1, 10), event("b", "/f.ts", 20, 30)];
    const groups = buildOverlapGroups(events);

    expect(groups).toHaveLength(0);
  });

  it("ファイルパスが異なるイベントは重なっていてもグループ化しない", () => {
    const events = [event("a", "/f.ts", 1, 50), event("b", "/g.ts", 1, 50)];
    const groups = buildOverlapGroups(events);

    expect(groups).toHaveLength(0);
  });

  it("filePathやlineStartを持たないイベントは無視する", () => {
    const events = [noFileEvent("a"), noFileEvent("b")];
    const groups = buildOverlapGroups(events);

    expect(groups).toHaveLength(0);
  });

  it("A-B、B-C が重なる場合はA-B-Cをひとつのグループにまとめる（連鎖結合）", () => {
    const events = [
      event("a", "/f.ts", 1, 30),
      event("b", "/f.ts", 20, 60), // a と重なる
      event("c", "/f.ts", 50, 80), // b と重なる（a とは重ならない）
    ];
    const groups = buildOverlapGroups(events);

    expect(groups).toHaveLength(1);
    expect(groups[0]!.sort()).toEqual(["a", "b", "c"]);
  });

  it("境界の1行だけ重なる場合もグループ化する", () => {
    const events = [event("a", "/f.ts", 1, 10), event("b", "/f.ts", 10, 20)];
    const groups = buildOverlapGroups(events);

    expect(groups).toHaveLength(1);
  });

  it("ツール種別（Read/Edit/Write等）を問わずfilePathと行範囲で判定する", () => {
    const readEvent: ToolCallEvent = {
      ...event("a", "/f.ts", 1, 50),
      toolName: "Read",
    };
    const editEvent: ToolCallEvent = {
      ...event("b", "/f.ts", 30, 60),
      toolName: "Edit",
    };
    const groups = buildOverlapGroups([readEvent, editEvent]);

    expect(groups).toHaveLength(1);
    expect(groups[0]!.sort()).toEqual(["a", "b"]);
  });

  it("重複しないイベントと重複するイベントが混在する場合、重複するペアのみグループ化する", () => {
    const events = [
      event("a", "/f.ts", 1, 10),
      event("b", "/f.ts", 5, 20), // a と重なる
      event("c", "/f.ts", 50, 60), // 誰とも重ならない
    ];
    const groups = buildOverlapGroups(events);

    expect(groups).toHaveLength(1);
    expect(groups[0]!.sort()).toEqual(["a", "b"]);
  });

  it("イベントが空のとき空配列を返す", () => {
    expect(buildOverlapGroups([])).toEqual([]);
  });
});
