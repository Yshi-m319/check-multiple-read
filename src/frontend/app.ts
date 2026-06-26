/// <reference lib="dom" />
import type { SessionInfo, SessionData, ToolCallEvent } from "./types.ts";
import { initGantt } from "./gantt.ts";
import { renderDetail } from "./detail.ts";

async function loadSessions(): Promise<SessionInfo[]> {
  const res = await fetch("/api/sessions");
  return res.json() as Promise<SessionInfo[]>;
}

async function loadSession(id: string): Promise<SessionData> {
  const res = await fetch(`/api/sessions/${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error(`Session not found: ${id}`);
  return res.json() as Promise<SessionData>;
}

async function main(): Promise<void> {
  const selectEl = document.getElementById("session-select") as HTMLSelectElement;
  const detailPanel = document.getElementById("detail-panel") as HTMLDivElement;

  const sessions = await loadSessions().catch(() => [] as SessionInfo[]);
  for (const s of sessions) {
    const opt = document.createElement("option");
    opt.value = s.id;
    const label = s.name ? s.name : `${s.id.slice(0, 8)}…`;
    opt.textContent = `${s.project} / ${label} (${new Date(s.modifiedAt).toLocaleString("ja-JP")})`;
    selectEl.appendChild(opt);
  }

  selectEl.addEventListener("change", async () => {
    const id = selectEl.value;
    if (!id) return;

    detailPanel.innerHTML = `<p style="color:#888">読み込み中…</p>`;

    const data = await loadSession(id).catch((err: unknown) => {
      detailPanel.innerHTML = `<p style="color:#f88">エラー: ${String(err)}</p>`;
      return null;
    });
    if (!data) return;

    const onSelect = (event: ToolCallEvent): void => {
      renderDetail(detailPanel, event);
    };

    // セッション切替後も最新の SVG 要素を参照する
    const ganttSvg = document.getElementById("gantt-svg") as unknown as SVGSVGElement;
    initGantt(ganttSvg, data, onSelect);
    detailPanel.innerHTML = `<p style="color:#666">セルをクリックすると詳細を表示します</p>`;
  });
}

main().catch(console.error);
