/// <reference lib="dom" />
import type { ToolCallEvent } from "./types.ts";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function durationLabel(e: ToolCallEvent): string {
  if (!e.endTime) return "—";
  const ms = new Date(e.endTime).getTime() - new Date(e.startTime).getTime();
  return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(2)}s`;
}

function row(label: string, value: string, pre = false): string {
  const valueHtml = pre
    ? `<pre class="result">${esc(value)}</pre>`
    : `<span class="detail-value">${esc(value)}</span>`;
  return `<div class="detail-row"><div class="detail-label">${label}</div>${valueHtml}</div>`;
}

function renderRead(e: ToolCallEvent): string {
  const filePath = (e.input["file_path"] as string | undefined) ?? "—";
  const range =
    e.lineStart != null && e.lineEnd != null ? `L${e.lineStart}–${e.lineEnd}` : "—";
  return [
    row("ファイル", filePath),
    row("行範囲", range),
    row("実行時間", durationLabel(e)),
    e.result ? row("内容", e.result, true) : "",
  ].join("");
}

function renderEdit(e: ToolCallEvent): string {
  const filePath = (e.input["file_path"] as string | undefined) ?? "—";
  const oldStr = (e.input["old_string"] as string | undefined) ?? "";
  const newStr = (e.input["new_string"] as string | undefined) ?? "";
  const edits = e.input["edits"];
  let diffHtml = "";
  if (e.toolName === "MultiEdit" && Array.isArray(edits)) {
    diffHtml = (edits as Array<{ old_string?: string; new_string?: string }>)
      .map((ed, i) =>
        `<div class="detail-label">編集 ${i + 1}</div>` +
        row("削除", ed.old_string ?? "", true) +
        row("追加", ed.new_string ?? "", true),
      )
      .join("");
  } else {
    diffHtml = row("削除", oldStr, true) + row("追加", newStr, true);
  }
  return row("ファイル", filePath) + row("実行時間", durationLabel(e)) + diffHtml;
}

function renderBash(e: ToolCallEvent): string {
  const command = (e.input["command"] as string | undefined) ?? "—";
  return [
    row("コマンド", command, true),
    row("実行時間", durationLabel(e)),
    e.result ? row("出力", e.result, true) : "",
  ].join("");
}

function renderGrep(e: ToolCallEvent): string {
  const pattern = (e.input["pattern"] as string | undefined) ?? "—";
  const path = (e.input["path"] as string | undefined) ?? "—";
  return [
    row("パターン", pattern),
    row("パス", path),
    row("実行時間", durationLabel(e)),
    e.result ? row("結果", e.result, true) : "",
  ].join("");
}

function renderAgent(e: ToolCallEvent): string {
  const desc = (e.input["description"] as string | undefined) ?? "";
  const prompt = (e.input["prompt"] as string | undefined) ?? "";
  const text = (desc + "\n" + prompt).trim().slice(0, 500);
  return [
    row("実行時間", durationLabel(e)),
    text ? row("内容", text, true) : "",
  ].join("");
}

function renderGeneric(e: ToolCallEvent): string {
  return [
    row("実行時間", durationLabel(e)),
    row("input", JSON.stringify(e.input, null, 2), true),
    e.result ? row("result", e.result, true) : "",
  ].join("");
}

export function renderDetail(panel: HTMLElement, e: ToolCallEvent): void {
  const startStr = new Date(e.startTime).toLocaleTimeString("ja-JP", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    fractionalSecondDigits: 3,
  });

  let body: string;
  switch (e.toolName) {
    case "Read":
      body = renderRead(e);
      break;
    case "Edit":
    case "Write":
    case "MultiEdit":
      body = renderEdit(e);
      break;
    case "Bash":
      body = renderBash(e);
      break;
    case "Grep":
      body = renderGrep(e);
      break;
    case "Task":
    case "Agent":
      body = renderAgent(e);
      break;
    default:
      body = renderGeneric(e);
  }

  panel.innerHTML = `<h3>${esc(e.toolName)}</h3><div class="detail-row"><div class="detail-label">開始</div><span class="detail-value">${startStr}</span></div>${body}`;
}
