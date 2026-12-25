import React, { useMemo, useState } from 'react';
import { GitFork, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import type { EventData } from '@shared/types';
import { buildEventFlowEdges, type EventFlowEdge } from '../utils/ck3Constants';

interface EventFlowGraphProps {
  events: EventData[];
  locZh: Record<string, string>;
  selectedEventId?: string;
  onSelectEvent: (eventId: string) => void;
}

interface PositionedNode {
  id: string;
  title: string;
  subtitle: string;
  external: boolean;
  hidden: boolean;
  x: number;
  y: number;
  optionCount: number;
}

const NODE_W = 190;
const NODE_H = 66;
const COL_GAP = 72;
const ROW_GAP = 42;

export const EventFlowGraph: React.FC<EventFlowGraphProps> = ({
  events,
  locZh,
  selectedEventId,
  onSelectEvent,
}) => {
  const [zoom, setZoom] = useState(1);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const { nodes, edges, canvasW, canvasH } = useMemo(() => {
    const internalIds = new Set(events.map((e) => e.id));
    const flowEdges: EventFlowEdge[] = buildEventFlowEdges(events);

    // Build adjacency for layered layout (BFS levels from roots)
    const incoming = new Map<string, number>();
    const outgoing = new Map<string, string[]>();
    const allIds: string[] = events.map((e) => e.id);
    for (const id of allIds) {
      incoming.set(id, 0);
      outgoing.set(id, []);
    }
    for (const edge of flowEdges) {
      if (!allIds.includes(edge.toId)) {
        allIds.push(edge.toId);
        incoming.set(edge.toId, 0);
        outgoing.set(edge.toId, []);
      }
      incoming.set(edge.toId, (incoming.get(edge.toId) ?? 0) + 1);
      outgoing.get(edge.fromId)?.push(edge.toId);
    }

    // Assign column/layer using BFS from roots (nodes with 0 incoming)
    const levelMap = new Map<string, number>();
    const roots = allIds.filter((id) => (incoming.get(id) ?? 0) === 0);
    const queue = roots.length > 0 ? [...roots] : allIds.slice(0, 1);
    for (const r of queue) levelMap.set(r, 0);

    let guard = 0;
    while (queue.length > 0 && guard < 1000) {
      guard++;
      const cur = queue.shift()!;
      const curLvl = levelMap.get(cur) ?? 0;
      for (const next of outgoing.get(cur) ?? []) {
        if (!levelMap.has(next) && curLvl < 12) {
          levelMap.set(next, curLvl + 1);
          queue.push(next);
        }
      }
    }
    for (const id of allIds) {
      if (!levelMap.has(id)) levelMap.set(id, 0);
    }

    // Group by layer
    const layers = new Map<number, string[]>();
    let maxLvl = 0;
    for (const id of allIds) {
      const lvl = levelMap.get(id) ?? 0;
      if (lvl > maxLvl) maxLvl = lvl;
      if (!layers.has(lvl)) layers.set(lvl, []);
      layers.get(lvl)!.push(id);
    }

    let maxRows = 1;
    const positioned: PositionedNode[] = [];
    for (let lvl = 0; lvl <= maxLvl; lvl++) {
      const col = layers.get(lvl) ?? [];
      if (col.length > maxRows) maxRows = col.length;
      col.forEach((id, rowIdx) => {
        const ev = events.find((e) => e.id === id);
        const titleKey = ev?.title || `${id}.t`;
        const localized = ev ? locZh[titleKey] : undefined;
        positioned.push({
          id,
          title: ev ? localized || id : id,
          subtitle: ev ? ev.type || 'character_event' : '外部/未定义事件',
          external: !internalIds.has(id),
          hidden: !!ev?.hidden,
          x: 36 + lvl * (NODE_W + COL_GAP),
          y: 36 + rowIdx * (NODE_H + ROW_GAP),
          optionCount: ev?.options.length ?? 0,
        });
      });
    }

    const w = Math.max(460, 72 + (maxLvl + 1) * NODE_W + maxLvl * COL_GAP);
    const h = Math.max(300, 72 + maxRows * NODE_H + Math.max(0, maxRows - 1) * ROW_GAP);

    return { nodes: positioned, edges: flowEdges, canvasW: w, canvasH: h };
  }, [events, locZh]);

  const nodeById = useMemo(() => {
    const map = new Map<string, PositionedNode>();
    for (const n of nodes) map.set(n.id, n);
    return map;
  }, [nodes]);

  const edgeColor = (kind: EventFlowEdge['kind'], active: boolean) => {
    if (active) return '#f0cc5c';
    if (kind === 'immediate') return '#a78bfa';
    if (kind === 'after') return '#38bdf8';
    return '#d4af37';
  };

  return (
    <div className="h-full flex flex-col bg-[#0e1118]">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-[#2a3142] bg-[#161a24] shrink-0">
        <div className="flex items-center gap-2 text-xs">
          <GitFork className="w-3.5 h-3.5 text-[#d4af37]" />
          <span className="font-semibold text-[#e8e2d5]">事件流向图</span>
          <span className="ck3-badge-slate font-mono">
            {events.length} 节点 · {edges.length} 连接
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
            className="ck3-btn-ghost p-1"
            title="缩小"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] font-mono text-[#9aa3b2] w-10 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
            className="ck3-btn-ghost p-1"
            title="放大"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            className="ck3-btn-ghost p-1"
            title="重置缩放"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-3 px-3 py-1.5 text-[10px] text-[#9aa3b2] border-b border-[#222838] bg-[#12161f] shrink-0">
        <span className="inline-flex items-center gap-1">
          <span className="w-3 h-0.5 bg-[#d4af37] inline-block" /> 选项触发
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-3 h-0.5 bg-[#a78bfa] inline-block" /> 立即触发
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-3 h-0.5 bg-[#38bdf8] inline-block" /> 结束后触发
        </span>
        <span className="inline-flex items-center gap-1 ml-auto opacity-75">
          虚线框 = 外部事件
        </span>
      </div>

      {/* SVG Canvas */}
      <div className="flex-1 overflow-auto p-2">
        {nodes.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-[#6d778a]">
            暂无事件，添加事件后将自动绘制流向图
          </div>
        ) : (
          <svg
            width={canvasW * zoom}
            height={canvasH * zoom}
            viewBox={`0 0 ${canvasW} ${canvasH}`}
            className="block"
          >
            <defs>
              <marker
                id="arrow-gold"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#d4af37" />
              </marker>
              <marker
                id="arrow-purple"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#a78bfa" />
              </marker>
              <marker
                id="arrow-sky"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#38bdf8" />
              </marker>
              <marker
                id="arrow-active"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#f0cc5c" />
              </marker>
            </defs>

            {/* Subtle background grid dots */}
            <pattern id="ck3-grid" width="24" height="24" patternUnits="userSpaceOnUse">
              <circle cx="1" cy="1" r="0.8" fill="#1e2433" />
            </pattern>
            <rect width={canvasW} height={canvasH} fill="url(#ck3-grid)" />

            {/* Edges */}
            {edges.map((edge, i) => {
              const from = nodeById.get(edge.fromId);
              const to = nodeById.get(edge.toId);
              if (!from || !to) return null;

              const isActive =
                hoveredId === edge.fromId ||
                hoveredId === edge.toId ||
                selectedEventId === edge.fromId ||
                selectedEventId === edge.toId;

              const stroke = edgeColor(edge.kind, isActive);
              const marker = isActive
                ? 'url(#arrow-active)'
                : edge.kind === 'immediate'
                ? 'url(#arrow-purple)'
                : edge.kind === 'after'
                ? 'url(#arrow-sky)'
                : 'url(#arrow-gold)';

              let pathD = '';
              let labelX = 0;
              let labelY = 0;

              if (from.id === to.id) {
                // Self-loop
                const sx = from.x + NODE_W * 0.7;
                const sy = from.y;
                pathD = `M ${sx} ${sy} C ${sx + 30} ${sy - 36}, ${sx - 50} ${sy - 36}, ${from.x + NODE_W * 0.35} ${sy}`;
                labelX = from.x + NODE_W * 0.52;
                labelY = from.y - 26;
              } else if (to.x > from.x) {
                const sx = from.x + NODE_W;
                const sy = from.y + NODE_H / 2;
                const tx = to.x;
                const ty = to.y + NODE_H / 2;
                const dx = Math.max(40, (tx - sx) * 0.5);
                pathD = `M ${sx} ${sy} C ${sx + dx} ${sy}, ${tx - dx} ${ty}, ${tx} ${ty}`;
                labelX = (sx + tx) / 2;
                labelY = (sy + ty) / 2 - 6;
              } else {
                // Back-edge or same column
                const sx = from.x + NODE_W / 2;
                const sy = from.y + NODE_H;
                const tx = to.x + NODE_W / 2;
                const ty = to.y;
                const curve = Math.abs(sx - tx) < 10 ? 36 : 0;
                pathD = `M ${sx} ${sy} C ${sx + curve} ${sy + 26}, ${tx + curve} ${ty - 26}, ${tx} ${ty}`;
                labelX = (sx + tx) / 2 + curve * 0.5;
                labelY = (sy + ty) / 2;
              }

              return (
                <g key={`${edge.fromId}-${edge.toId}-${i}`} opacity={hoveredId && !isActive ? 0.25 : 0.95}>
                  <path
                    d={pathD}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={isActive ? 2.2 : 1.5}
                    markerEnd={marker}
                  />
                  <rect
                    x={labelX - 34}
                    y={labelY - 8}
                    width={68}
                    height={15}
                    rx={4}
                    fill="#0f1117"
                    stroke={stroke}
                    strokeOpacity={0.45}
                    strokeWidth={0.8}
                  />
                  <text
                    x={labelX}
                    y={labelY + 2.5}
                    textAnchor="middle"
                    fill={stroke}
                    fontSize="9"
                    fontFamily="Cascadia Code, Consolas, monospace"
                  >
                    {edge.label.length > 12 ? `${edge.label.slice(0, 11)}…` : edge.label}
                  </text>
                </g>
              );
            })}

            {/* Nodes */}
            {nodes.map((n) => {
              const selected = n.id === selectedEventId;
              const hovered = n.id === hoveredId;
              const stroke = selected
                ? '#f0cc5c'
                : hovered
                ? '#d4af37'
                : n.external
                ? '#4c5770'
                : '#2e374d';

              return (
                <g
                  key={n.id}
                  transform={`translate(${n.x}, ${n.y})`}
                  onClick={() => !n.external && onSelectEvent(n.id)}
                  onMouseEnter={() => setHoveredId(n.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  className={n.external ? 'cursor-default' : 'cursor-pointer'}
                >
                  <rect
                    width={NODE_W}
                    height={NODE_H}
                    rx={8}
                    fill={selected ? '#232015' : n.external ? '#131620' : '#171b24'}
                    stroke={stroke}
                    strokeWidth={selected ? 2 : 1.3}
                    strokeDasharray={n.external ? '4 3' : undefined}
                  />
                  {/* Left accent bar */}
                  <rect
                    x={0}
                    y={8}
                    width={3}
                    height={NODE_H - 16}
                    rx={1.5}
                    fill={n.external ? '#64748b' : n.hidden ? '#a78bfa' : '#d4af37'}
                  />
                  <text
                    x={12}
                    y={21}
                    fill={n.external ? '#9aa3b2' : '#e8e2d5'}
                    fontSize="11.5"
                    fontWeight="600"
                    fontFamily="Microsoft YaHei UI, Segoe UI, sans-serif"
                  >
                    {n.title.length > 16 ? `${n.title.slice(0, 15)}…` : n.title}
                  </text>
                  <text
                    x={12}
                    y={38}
                    fill="#d4af37"
                    fillOpacity={n.external ? 0.65 : 0.9}
                    fontSize="10"
                    fontFamily="Cascadia Code, Consolas, monospace"
                  >
                    {n.id.length > 22 ? `${n.id.slice(0, 21)}…` : n.id}
                  </text>
                  <text
                    x={12}
                    y={54}
                    fill="#7c879c"
                    fontSize="9.5"
                    fontFamily="Microsoft YaHei UI, Segoe UI, sans-serif"
                  >
                    {n.external
                      ? n.subtitle
                      : `${n.hidden ? '隐藏 · ' : ''}${n.subtitle} · ${n.optionCount} 选项`}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
      </div>
    </div>
  );
};
