import type { ToolCallEvent } from "./eventModel.js";

function intersects(
  a: { lineStart: number; lineEnd: number },
  b: { lineStart: number; lineEnd: number },
): boolean {
  return Math.min(a.lineEnd, b.lineEnd) >= Math.max(a.lineStart, b.lineStart);
}

/**
 * ファイル×行範囲が重なるイベントのグループ（連結成分）を返す。
 * 各グループは toolUseId の配列で、2 件以上の場合のみ含まれる。
 */
export function buildOverlapGroups(events: ToolCallEvent[]): string[][] {
  const fileEvents = new Map<string, ToolCallEvent[]>();
  for (const e of events) {
    if (!e.filePath || e.lineStart == null || e.lineEnd == null) continue;
    const list = fileEvents.get(e.filePath) ?? [];
    list.push(e);
    fileEvents.set(e.filePath, list);
  }

  // Union-Find
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    if (parent.get(x) !== x) parent.set(x, find(parent.get(x)!));
    return parent.get(x)!;
  };
  const union = (x: string, y: string): void => {
    const px = find(x);
    const py = find(y);
    if (px !== py) parent.set(px, py);
  };

  for (const evts of fileEvents.values()) {
    for (const e of evts) {
      if (!parent.has(e.toolUseId)) parent.set(e.toolUseId, e.toolUseId);
    }
    for (let i = 0; i < evts.length; i++) {
      for (let j = i + 1; j < evts.length; j++) {
        const a = evts[i]!;
        const b = evts[j]!;
        if (
          intersects(
            { lineStart: a.lineStart!, lineEnd: a.lineEnd! },
            { lineStart: b.lineStart!, lineEnd: b.lineEnd! },
          )
        ) {
          union(a.toolUseId, b.toolUseId);
        }
      }
    }
  }

  const groups = new Map<string, string[]>();
  for (const id of parent.keys()) {
    const root = find(id);
    const g = groups.get(root) ?? [];
    g.push(id);
    groups.set(root, g);
  }

  return [...groups.values()].filter((g) => g.length > 1);
}
