/// <reference lib="dom" />
import type { ToolCallEvent, SessionData } from "./types.ts";

const LANE_H = 30;
const MIN_CELL_W = 2;
const DRAG_THRESHOLD = 5;

const TOOL_COLORS: Record<string, string> = {
  Read: "#4fc3f7",
  Edit: "#ffb74d",
  Write: "#ffb74d",
  MultiEdit: "#ffb74d",
  Bash: "#81c784",
  Grep: "#4db6ac",
  Task: "#ce93d8",
  Agent: "#ce93d8",
};
const DEFAULT_COLOR = "#90a4ae";

function toolColor(name: string): string {
  return TOOL_COLORS[name] ?? DEFAULT_COLOR;
}

type GanttState = {
  viewX: number;
  viewW: number;
  svgW: number;
  svgH: number;
  sessionStartMs: number;
  totalDurationMs: number;
  events: ToolCallEvent[];
  lanes: number[];
  maxLane: number;
  selected: string | null;
  highlighted: Set<string>;
  overlapMap: Map<string, string[]>;
};

let state: GanttState | null = null;
let svg: SVGSVGElement | null = null;
let chartGroup: SVGGElement | null = null;
let abortCtrl: AbortController | null = null;

let isPanning = false;
let panStartX = 0;
let panStartViewX = 0;
let didDrag = false;

export type SelectHandler = (event: ToolCallEvent) => void;
let onSelect: SelectHandler | null = null;

function render(): void {
  if (!state || !chartGroup) return;
  const { viewX, viewW, svgW, svgH, events, lanes, maxLane, sessionStartMs, selected, highlighted } = state;
  const scale = svgW / viewW;

  let html = "";

  // レーン背景
  for (let i = 0; i <= maxLane; i++) {
    const y = i * LANE_H;
    const bg = i % 2 === 0 ? "#1e1e1e" : "#242424";
    html += `<rect x="0" y="${y}" width="${svgW}" height="${LANE_H}" fill="${bg}"/>`;
  }

  // 時刻グリッド
  const gridCount = Math.min(10, Math.ceil(svgW / 100));
  const gridStep = viewW / gridCount;
  for (let i = 0; i <= gridCount; i++) {
    const t = viewX + i * gridStep;
    const x = (t - viewX) * scale;
    html += `<line x1="${x.toFixed(1)}" y1="0" x2="${x.toFixed(1)}" y2="${svgH}" stroke="#333" stroke-width="1"/>`;
    const label = `+${(t / 1000).toFixed(1)}s`;
    html += `<text x="${(x + 3).toFixed(1)}" y="10" font-size="9" fill="#555">${label}</text>`;
  }

  // イベントセル
  for (let i = 0; i < events.length; i++) {
    const e = events[i]!;
    const lane = lanes[i]!;
    const startMs = new Date(e.startTime).getTime() - sessionStartMs;
    const endMs = e.endTime ? new Date(e.endTime).getTime() - sessionStartMs : startMs + 20;
    const x = (startMs - viewX) * scale;
    const w = Math.max(MIN_CELL_W, (endMs - startMs) * scale);

    if (x + w < 0 || x > svgW) continue;

    const y = lane * LANE_H + 2;
    const h = LANE_H - 4;
    const color = toolColor(e.toolName);
    const isSelected = e.toolUseId === selected;
    const isHighlighted = highlighted.has(e.toolUseId);
    const dimmed = selected !== null && !isSelected && !isHighlighted ? 0.3 : 1;
    const stroke = isSelected ? "#ffffff" : isHighlighted ? "#ffeb3b" : "none";
    const strokeW = isSelected || isHighlighted ? 2 : 0;

    html += `<rect data-id="${e.toolUseId}" x="${x.toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="${h}" fill="${color}" opacity="${dimmed}" stroke="${stroke}" stroke-width="${strokeW}" rx="2" cursor="pointer"/>`;

    if (w > 36) {
      const maxChars = Math.floor((w - 6) / 7);
      const label = e.toolName.length <= maxChars ? e.toolName : e.toolName.slice(0, maxChars);
      html += `<text x="${(x + 4).toFixed(1)}" y="${y + h / 2 + 4}" font-size="11" fill="#fff" fill-opacity="0.9" pointer-events="none">${label}</text>`;
    }
  }

  chartGroup.innerHTML = html;
}

function clampViewX(vx: number): number {
  if (!state) return 0;
  // 左端: セッション開始より前には行かない
  // 右端: データの末端より viewW の半分以上は見せない（blank space 制限）
  const maxX = state.totalDurationMs - state.viewW * 0.5;
  return Math.max(0, Math.min(Math.max(0, maxX), vx));
}

function handleClick(e: MouseEvent): void {
  // ドラッグ後のクリックは選択操作として扱わない
  if (didDrag) return;
  if (!state) return;
  const target = e.target as SVGElement | null;
  const id = target?.dataset?.["id"];
  if (!id) {
    state.selected = null;
    state.highlighted = new Set();
    render();
    return;
  }

  state.selected = id;
  const group = state.overlapMap.get(id);
  state.highlighted = new Set(group ?? []);
  render();

  const idx = state.events.findIndex((ev) => ev.toolUseId === id);
  if (idx !== -1 && onSelect) onSelect(state.events[idx]!);
}

function handleWheel(e: WheelEvent): void {
  if (!state || !svg) return;
  e.preventDefault();
  const rect = svg.getBoundingClientRect();
  const cursorX = e.clientX - rect.left;
  const cursorT = state.viewX + (cursorX / state.svgW) * state.viewW;
  const factor = e.deltaY > 0 ? 1.2 : 1 / 1.2;
  const newViewW = Math.min(state.totalDurationMs * 2, Math.max(10, state.viewW * factor));
  const newViewX = cursorT - (cursorX / state.svgW) * newViewW;
  state.viewW = newViewW;
  state.viewX = clampViewX(newViewX);
  render();
}

function handleMouseDown(e: MouseEvent): void {
  if (e.button !== 0) return;
  e.preventDefault();
  isPanning = true;
  didDrag = false;
  panStartX = e.clientX;
  panStartViewX = state?.viewX ?? 0;
}

function handleMouseMove(e: MouseEvent): void {
  if (!isPanning || !state) return;
  const deltaX = e.clientX - panStartX;
  if (!didDrag && Math.abs(deltaX) > DRAG_THRESHOLD) didDrag = true;
  if (!didDrag) return;
  const deltaT = (deltaX / state.svgW) * state.viewW;
  state.viewX = clampViewX(panStartViewX - deltaT);
  render();
}

function handleMouseUp(): void {
  isPanning = false;
}

function updateSize(): void {
  if (!state || !svg) return;
  const rect = svg.getBoundingClientRect();
  state.svgW = rect.width || 800;
  state.svgH = Math.max((state.maxLane + 1) * LANE_H, rect.height || 400);
  svg.setAttribute("height", String(state.svgH));
}

export function initGantt(
  svgEl: SVGSVGElement,
  data: SessionData,
  selectHandler: SelectHandler,
): void {
  // 前回のセッションのリスナーを全解除
  abortCtrl?.abort();
  abortCtrl = new AbortController();
  const { signal } = abortCtrl;

  svg = svgEl;
  onSelect = selectHandler;

  // チャートグループをリセット
  svg.innerHTML = "";
  chartGroup = document.createElementNS("http://www.w3.org/2000/svg", "g") as SVGGElement;
  svg.appendChild(chartGroup);

  const { events, lanes, overlapGroups } = data;
  const maxLane = lanes.length > 0 ? Math.max(...lanes) : 0;

  const times = events.map((e) => new Date(e.startTime).getTime());
  const sessionStartMs = times.length > 0 ? Math.min(...times) : 0;
  const ends = events.map((e) =>
    e.endTime ? new Date(e.endTime).getTime() : new Date(e.startTime).getTime(),
  );
  const sessionEndMs = ends.length > 0 ? Math.max(...ends) : sessionStartMs + 1;
  const totalDurationMs = Math.max(1, sessionEndMs - sessionStartMs);

  const overlapMap = new Map<string, string[]>();
  for (const group of overlapGroups) {
    for (const id of group) {
      overlapMap.set(id, group);
    }
  }

  const rect = svg.getBoundingClientRect();
  const svgW = rect.width || 800;
  const svgH = Math.max((maxLane + 1) * LANE_H, rect.height || 400);
  svg.setAttribute("height", String(svgH));

  state = {
    viewX: 0,
    viewW: totalDurationMs,
    svgW,
    svgH,
    sessionStartMs,
    totalDurationMs,
    events,
    lanes,
    maxLane,
    selected: null,
    highlighted: new Set(),
    overlapMap,
  };

  svg.addEventListener("click", handleClick, { signal });
  svg.addEventListener("wheel", handleWheel, { passive: false, signal } as AddEventListenerOptions);
  svg.addEventListener("mousedown", handleMouseDown, { signal });
  window.addEventListener("mousemove", handleMouseMove, { signal });
  window.addEventListener("mouseup", handleMouseUp, { signal });
  window.addEventListener("resize", () => { updateSize(); render(); }, { signal });

  render();
}
