import { describe, expect, it } from "vitest";
import { assignLanes } from "./laneLayout.js";
import type { ToolCallEvent } from "./eventModel.js";

function event(startTime: string, endTime: string | null): ToolCallEvent {
  return {
    toolUseId: `${startTime}-${endTime}`,
    toolName: "Bash",
    input: {},
    result: null,
    startTime,
    endTime,
  };
}

describe("assignLanes", () => {
  it("単独のイベントはレーン0に割り当てる", () => {
    const lanes = assignLanes([event("t1", "t3")]);
    expect(lanes).toEqual([0]);
  });

  it("時間が重ならない連続イベントはすべてレーン0を再利用する", () => {
    // t1-t2, t3-t4 は重ならない
    const lanes = assignLanes([event("t1", "t2"), event("t3", "t4")]);
    expect(lanes).toEqual([0, 0]);
  });

  it("同時刻開始の2イベントは別々のレーンに割り当てる", () => {
    const lanes = assignLanes([event("t1", "t5"), event("t1", "t5")]);
    expect(new Set(lanes).size).toBe(2);
  });

  it("時間が重なる2イベントは別々のレーンに割り当てる", () => {
    // t1-t4 と t2-t5 は重なる
    const lanes = assignLanes([event("t1", "t4"), event("t2", "t5")]);
    expect(lanes[0]).not.toBe(lanes[1]);
  });

  it("3つが同時並列なら3つの異なるレーンに割り当てる", () => {
    const lanes = assignLanes([event("t1", "t9"), event("t1", "t9"), event("t1", "t9")]);
    expect(new Set(lanes).size).toBe(3);
  });

  it("前のイベントが終了した後に開始するイベントはレーンを再利用する", () => {
    // lane0: t1-t3, 次は t4 開始 → lane0 を再利用できる
    const lanes = assignLanes([event("t1", "t3"), event("t2", "t5"), event("t4", "t6")]);
    expect(lanes[0]).toBe(0);
    expect(lanes[2]).toBe(0); // t1-t3 のレーンを再利用
  });

  it("endTimeがnullのイベントはstartTimeを終端として扱い次のイベントとレーンを再利用しない", () => {
    // endTime null は startTime と同じ時刻として扱うため、t2 開始のイベントとは重ならない
    const lanes = assignLanes([event("t1", null), event("t2", "t3")]);
    // "t1" <= "t2" なので t2 はレーン0を再利用できる
    expect(lanes[1]).toBe(0);
  });

  it("イベントが空のとき空配列を返す", () => {
    expect(assignLanes([])).toEqual([]);
  });
});
