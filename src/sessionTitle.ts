type AiTitleLine = {
  type?: string;
  aiTitle?: string;
};

/**
 * jsonlの"ai-title"行からClaude Codeが生成したセッションタイトルを抽出する。
 * 同種の行は複数回現れるため、最後に出現した値を最新として返す。
 */
export function extractSessionTitle(jsonlText: string): string | null {
  const lines = jsonlText.split("\n").filter((l) => l.trim().length > 0);

  let title: string | null = null;
  for (const line of lines) {
    let parsed: AiTitleLine;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    if (parsed.type === "ai-title" && typeof parsed.aiTitle === "string") {
      title = parsed.aiTitle;
    }
  }
  return title;
}
