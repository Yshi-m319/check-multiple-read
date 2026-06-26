export type ReadEvent = {
  tool: "Read" | "Bash:cat" | "Bash:sed" | "Bash:head" | "Bash:tail";
  filePath: string;
  lineStart: number;
  lineEnd: number;
  timestamp: string;
  toolUseId: string;
};

export type MutationEvent = {
  filePath: string;
  timestamp: string;
};

export type OverlapInfo = {
  overlapsWithPreviousEventIndices: number[];
  overlapLineCount: number;
};

export type FileEventReport = ReadEvent &
  OverlapInfo & {
    interveningEditSinceLastRead: boolean;
  };

export type FileReport = {
  filePath: string;
  totalReads: number;
  duplicateOverlapLines: number;
  events: FileEventReport[];
};

export type SessionReport = {
  session: {
    path: string;
    id: string;
  };
  files: FileReport[];
  summary: {
    totalFilesWithOverlap: number;
    totalOverlapLines: number;
  };
};
