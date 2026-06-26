import { describe, expect, it } from "vitest";
import { parseBashCommandForReads } from "./bashFileReadParser.js";

describe("parseBashCommandForReads", () => {
  it("sed -n の範囲指定をパースできる", () => {
    const result = parseBashCommandForReads("sed -n '10,50p' file.txt", () => null);
    expect(result).toEqual([{ tool: "Bash:sed", filePath: "file.txt", lineStart: 10, lineEnd: 50 }]);
  });

  it("sed -n の単一行指定をパースできる", () => {
    const result = parseBashCommandForReads("sed -n '5p' file.txt", () => null);
    expect(result).toEqual([{ tool: "Bash:sed", filePath: "file.txt", lineStart: 5, lineEnd: 5 }]);
  });

  it("head -n N をパースできる", () => {
    const result = parseBashCommandForReads("head -n 20 file.txt", () => null);
    expect(result).toEqual([{ tool: "Bash:head", filePath: "file.txt", lineStart: 1, lineEnd: 20 }]);
  });

  it("総行数を使って tail -n N をパースできる", () => {
    const result = parseBashCommandForReads("tail -n 20 file.txt", () => 100);
    expect(result).toEqual([{ tool: "Bash:tail", filePath: "file.txt", lineStart: 81, lineEnd: 100 }]);
  });

  it("総行数が取得できない場合は tail をスキップする", () => {
    const result = parseBashCommandForReads("tail -n 20 file.txt", () => null);
    expect(result).toEqual([]);
  });

  it("総行数を使って単純な cat をパースできる", () => {
    const result = parseBashCommandForReads("cat file.txt", () => 42);
    expect(result).toEqual([{ tool: "Bash:cat", filePath: "file.txt", lineStart: 1, lineEnd: 42 }]);
  });
});
