export type SessionInfo = {
  id: string;
  path: string;
  project: string;
  modifiedAt: string;
  name: string | null;
};

export type ToolCallEvent = {
  toolUseId: string;
  toolName: string;
  input: Record<string, unknown>;
  result: string | null;
  startTime: string;
  endTime: string | null;
  filePath?: string;
  lineStart?: number;
  lineEnd?: number;
};

export type SessionData = {
  session: SessionInfo;
  events: ToolCallEvent[];
  lanes: number[];
  overlapGroups: string[][];
};
