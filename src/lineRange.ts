export type LineRange = { start: number; end: number };

/** 2つの行範囲が重なる行数を返す（重ならない場合は0）。 */
export function intersectionLength(a: LineRange, b: LineRange): number {
  const start = Math.max(a.start, b.start);
  const end = Math.min(a.end, b.end);
  return end >= start ? end - start + 1 : 0;
}

/** 2つの行範囲が1行以上重なるかどうかを返す。 */
export function rangesIntersect(a: LineRange, b: LineRange): boolean {
  return intersectionLength(a, b) > 0;
}
