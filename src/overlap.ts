import type {
  FileEventReport,
  FileReport,
  MutationEvent,
  ReadEvent,
} from "./types.js";

type Range = { start: number; end: number };

function intersectionLength(a: Range, b: Range): number {
  const start = Math.max(a.start, b.start);
  const end = Math.min(a.end, b.end);
  return end >= start ? end - start + 1 : 0;
}

/** Merge ranges and return total covered line count intersecting `range`. */
function overlapAgainstUnion(range: Range, previous: Range[]): number {
  const merged: Range[] = [];
  for (const r of [...previous].sort((x, y) => x.start - y.start)) {
    const last = merged[merged.length - 1];
    if (last && r.start <= last.end + 1) {
      last.end = Math.max(last.end, r.end);
    } else {
      merged.push({ ...r });
    }
  }
  return merged.reduce((sum, r) => sum + intersectionLength(range, r), 0);
}

export function buildFileReports(
  readEventsByFile: Map<string, ReadEvent[]>,
  mutationEvents: MutationEvent[],
): FileReport[] {
  const mutationsByFile = new Map<string, MutationEvent[]>();
  for (const m of mutationEvents) {
    const list = mutationsByFile.get(m.filePath) ?? [];
    list.push(m);
    mutationsByFile.set(m.filePath, list);
  }

  const reports: FileReport[] = [];

  for (const [filePath, events] of readEventsByFile) {
    const sorted = [...events].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    const mutations = (mutationsByFile.get(filePath) ?? []).sort((a, b) =>
      a.timestamp.localeCompare(b.timestamp),
    );

    const eventReports: FileEventReport[] = [];
    let lastReadTimestamp: string | null = null;

    sorted.forEach((event, index) => {
      const previousRanges: Range[] = sorted
        .slice(0, index)
        .map((e) => ({ start: e.lineStart, end: e.lineEnd }));
      const currentRange: Range = { start: event.lineStart, end: event.lineEnd };

      const overlapsWithPreviousEventIndices = sorted
        .slice(0, index)
        .map((e, i) => ({ e, i }))
        .filter(({ e }) => intersectionLength(currentRange, { start: e.lineStart, end: e.lineEnd }) > 0)
        .map(({ i }) => i);

      const overlapLineCount = overlapAgainstUnion(currentRange, previousRanges);

      const interveningEditSinceLastRead = mutations.some(
        (m) =>
          (lastReadTimestamp === null || m.timestamp > lastReadTimestamp) &&
          m.timestamp < event.timestamp,
      );

      eventReports.push({
        ...event,
        overlapsWithPreviousEventIndices,
        overlapLineCount,
        interveningEditSinceLastRead,
      });

      lastReadTimestamp = event.timestamp;
    });

    reports.push({
      filePath,
      totalReads: sorted.length,
      duplicateOverlapLines: eventReports.reduce((sum, e) => sum + e.overlapLineCount, 0),
      events: eventReports,
    });
  }

  return reports.sort((a, b) => b.duplicateOverlapLines - a.duplicateOverlapLines);
}
