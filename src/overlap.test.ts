import { describe, expect, it } from "vitest";
import { buildFileReports } from "./overlap.js";
import type { MutationEvent, ReadEvent } from "./types.js";

function read(lineStart: number, lineEnd: number, timestamp: string, filePath = "/a.ts"): ReadEvent {
  return { tool: "Read", filePath, lineStart, lineEnd, timestamp, toolUseId: `t-${timestamp}` };
}

describe("buildFileReports", () => {
  it("単一の読み込みではオーバーラップが発生しない", () => {
    const [report] = buildFileReports(new Map([["/a.ts", [read(1, 50, "t1")]]]), []);
    expect(report!.duplicateOverlapLines).toBe(0);
    expect(report!.events[0]!.overlapLineCount).toBe(0);
  });

  it("複数の読み込み間で重複する行範囲を検出する", () => {
    const events = [read(1, 50, "t1"), read(30, 80, "t2")];
    const [report] = buildFileReports(new Map([["/a.ts", events]]), []);
    expect(report!.events[1]!.overlapLineCount).toBe(21); // 30〜50行目
    expect(report!.events[1]!.overlapsWithPreviousEventIndices).toEqual([0]);
    expect(report!.duplicateOverlapLines).toBe(21);
  });

  it("複数の過去の範囲でカバーされる重複を二重に数えない", () => {
    const events = [read(1, 10, "t1"), read(5, 20, "t2"), read(1, 20, "t3")];
    const [report] = buildFileReports(new Map([["/a.ts", events]]), []);
    // [1,10]と[5,20]の和集合は[1,20]であり、3回目の読み込みはその和集合全体と重複する
    expect(report!.events[2]!.overlapLineCount).toBe(20);
  });

  it("読み込みの間に編集が挟まったことを検出する", () => {
    const events = [read(1, 50, "t1"), read(1, 50, "t3")];
    const mutations: MutationEvent[] = [{ filePath: "/a.ts", timestamp: "t2" }];
    const [report] = buildFileReports(new Map([["/a.ts", events]]), mutations);
    expect(report!.events[0]!.interveningEditSinceLastRead).toBe(false);
    expect(report!.events[1]!.interveningEditSinceLastRead).toBe(true);
  });

  it("重複オーバーラップ行数の降順でファイルレポートを並べる", () => {
    const map = new Map([
      ["/small.ts", [read(1, 10, "t1"), read(1, 10, "t2")]],
      ["/big.ts", [read(1, 100, "t1"), read(1, 100, "t2")]],
    ]);
    const reports = buildFileReports(map, []);
    expect(reports[0]!.filePath).toBe("/big.ts");
  });

  it("オーバーラップがゼロのファイルを除外する（呼び出し側で別途フィルタする）", () => {
    const [report] = buildFileReports(new Map([["/a.ts", [read(1, 10, "t1"), read(20, 30, "t2")]]]), []);
    expect(report!.duplicateOverlapLines).toBe(0);
  });
});
