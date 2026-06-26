import type { ToolCallEvent } from "./eventModel.js";

/** startTime 順でソート済みの events 配列を受け取り、各 event のレーン番号を返す。 */
export function assignLanes(events: ToolCallEvent[]): number[] {
  // 各レーンの終了時刻（ISO 文字列比較で判定）
  const laneEndTimes: string[] = [];

  return events.map((event) => {
    const effectiveEnd = event.endTime ?? event.startTime;
    const lane = laneEndTimes.findIndex((endTime) => endTime <= event.startTime);

    if (lane === -1) {
      laneEndTimes.push(effectiveEnd);
      return laneEndTimes.length - 1;
    }

    laneEndTimes[lane] = effectiveEnd;
    return lane;
  });
}
