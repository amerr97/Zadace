import React, { useState } from "react";
import { TerrestrialDataset } from "../geodesy/datasets";
import { ComparisonRow } from "../geodesy/solvers";

interface NetworkSketchProps {
  dataset: TerrestrialDataset;
  datumMode: "prisila" | "slobodna";
}

export const NetworkSketch: React.FC<NetworkSketchProps> = ({
  dataset,
  datumMode,
}) => {
  const [hoveredPt, setHoveredPt] = useState<number | null>(null);

  const width = 560;
  const height = 390;
  const padX = 56;
  const padY = 48;

  const ys = dataset.points.map((p) => p.y);
  const xs = dataset.points.map((p) => p.x);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);

  const spanY = Math.max(maxY - minY, 1);
  const spanX = Math.max(maxX - minX, 1);
  const scale = Math.min(
    (width - 2 * padX) / spanY,
    (height - 2 * padY) / spanX
  );
  const offsetX = padX + (width - 2 * padX - spanY * scale) / 2;
  const offsetY = padY + (height - 2 * padY - spanX * scale) / 2;

  // Geodetic convention: Y horizontal (right), X vertical (up)
  const toSvg = (y: number, x: number) => ({
    sx: offsetX + (y - minY) * scale,
    sy: height - (offsetY + (x - minX) * scale),
  });

  const ptById = new Map(dataset.points.map((p) => [p.id, p]));
  const distPairs = new Set(
    dataset.distances.map((d) =>
      d.from < d.to ? `${d.from}-${d.to}` : `${d.to}-${d.from}`
    )
  );
  const levelPairs = new Set(
    dataset.heightDiffs.map((h) =>
      h.from < h.to ? `${h.from}-${h.to}` : `${h.to}-${h.from}`
    )
  );

  const activePoint = hoveredPt !== null ? ptById.get(hoveredPt) ?? null : null;

  return (
    <div className="bg-white border border-slate-200 rounded-md overflow-hidden print-avoid-break">
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Skica 3D geodetske mreže (Y–X projekcija)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {datumMode === "prisila"
              ? "Datum: prisila na tačke 1, 2 i 3 (puni trouglovi)"
              : "Datum: slobodna mreža (sve tačke su nepoznate, d = 4)"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <svg width="10" height="10" viewBox="0 0 10 10">
              <polygon points="5,1 9,9 1,9" fill="#0F172A" />
            </svg>
            Data tačka
          </span>
          <span className="inline-flex items-center gap-1.5">
            <svg width="10" height="10" viewBox="0 0 10 10">
              <circle cx="5" cy="5" r="3.5" fill="#FFFFFF" stroke="#1D4ED8" strokeWidth="2" />
            </svg>
            Nova tačka
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-4 border-t-[1.5px] border-slate-400" />
            Pravac
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-4 border-t-[2px] border-amber-500 border-dashed" />
            s, Z
          </span>
        </div>
      </div>

      <div className="p-3 relative">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto block max-h-[380px] select-none"
          role="img"
          aria-label="Skica geodetske mreže"
        >
          {/* Subtle coordinate grid */}
          {[0.25, 0.5, 0.75].map((t) => {
            const gx = padX + (width - 2 * padX) * t;
            const gy = padY + (height - 2 * padY) * t;
            return (
              <g key={t} stroke="#F1F5F9" strokeWidth="1">
                <line x1={gx} y1={padY - 10} x2={gx} y2={height - padY + 10} />
                <line x1={padX - 10} y1={gy} x2={width - padX + 10} y2={gy} />
              </g>
            );
          })}

          {/* Axes labels */}
          <text
            x={width - 14}
            y={height - 16}
            textAnchor="end"
            className="text-[11px] fill-slate-400 font-medium"
          >
            Y [m] →
          </text>
          <text
            x={16}
            y={20}
            textAnchor="start"
            className="text-[11px] fill-slate-400 font-medium"
          >
            ↑ X [m]
          </text>

          {/* Sightlines: directions */}
          {dataset.directions.map((dir, i) => {
            const p1 = ptById.get(dir.from);
            const p2 = ptById.get(dir.to);
            if (!p1 || !p2) return null;
            const a = toSvg(p1.y, p1.x);
            const b = toSvg(p2.y, p2.x);
            return (
              <line
                key={`dir-${i}`}
                x1={a.sx}
                y1={a.sy}
                x2={b.sx}
                y2={b.sy}
                stroke="#94A3B8"
                strokeWidth="1.25"
                strokeOpacity="0.65"
              />
            );
          })}

          {/* Slope distance & zenith sightlines */}
          {dataset.distances.map((dist, i) => {
            const p1 = ptById.get(dist.from);
            const p2 = ptById.get(dist.to);
            if (!p1 || !p2) return null;
            const a = toSvg(p1.y, p1.x);
            const b = toSvg(p2.y, p2.x);
            const pairKey =
              dist.from < dist.to
                ? `${dist.from}-${dist.to}`
                : `${dist.to}-${dist.from}`;
            if (!distPairs.has(pairKey)) return null;
            return (
              <line
                key={`dist-${i}`}
                x1={a.sx}
                y1={a.sy}
                x2={b.sx}
                y2={b.sy}
                stroke="#D97706"
                strokeWidth="2"
                strokeDasharray="6 4"
                strokeOpacity="0.85"
              />
            );
          })}

          {/* Geometric leveling indicator (subtle midpoint dot) */}
          {dataset.heightDiffs.map((h, i) => {
            const p1 = ptById.get(h.from);
            const p2 = ptById.get(h.to);
            if (!p1 || !p2) return null;
            const pairKey =
              h.from < h.to ? `${h.from}-${h.to}` : `${h.to}-${h.from}`;
            if (!levelPairs.has(pairKey)) return null;
            const a = toSvg(p1.y, p1.x);
            const b = toSvg(p2.y, p2.x);
            const mx = (a.sx + b.sx) / 2;
            const my = (a.sy + b.sy) / 2;
            return (
              <g key={`lvl-${i}`}>
                <rect
                  x={mx - 3}
                  y={my - 3}
                  width="6"
                  height="6"
                  fill="#0F766E"
                  fillOpacity="0.2"
                  stroke="#0F766E"
                  strokeWidth="1"
                  transform={`rotate(45 ${mx} ${my})`}
                />
              </g>
            );
          })}

          {/* Points */}
          {dataset.points.map((pt) => {
            const { sx, sy } = toSvg(pt.y, pt.x);
            const isFixed = datumMode === "prisila" && pt.status === "data";
            const isHovered = hoveredPt === pt.id;
            const labelOffsetY = pt.x === maxX ? -16 : pt.x === minX ? 20 : -14;
            const labelOffsetX = pt.y === maxY ? -14 : 12;

            return (
              <g
                key={pt.id}
                transform={`translate(${sx}, ${sy})`}
                onMouseEnter={() => setHoveredPt(pt.id)}
                onMouseLeave={() => setHoveredPt(null)}
                className="cursor-pointer"
              >
                {isHovered && (
                  <circle r="14" fill="#1D4ED8" fillOpacity="0.1" />
                )}
                {isFixed ? (
                  <polygon
                    points="0,-9 8,6 -8,6"
                    fill="#0F172A"
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                  />
                ) : (
                  <circle
                    r="6.5"
                    fill="#FFFFFF"
                    stroke="#1D4ED8"
                    strokeWidth="2.5"
                  />
                )}
                <text
                  x={labelOffsetX}
                  y={labelOffsetY}
                  textAnchor="middle"
                  className="text-[12px] font-bold fill-slate-900"
                >
                  {pt.name}
                </text>
              </g>
            );
          })}
        </svg>

        {activePoint && (
          <div className="no-print absolute bottom-3 left-3 bg-white/95 border border-slate-200 rounded px-3 py-1.5 text-xs shadow-sm">
            <span className="font-semibold text-slate-900 mr-2">
              Tačka {activePoint.name} ({activePoint.status})
            </span>
            <span className="num-tab text-slate-600">
              y = {activePoint.y.toFixed(3)} m · x = {activePoint.x.toFixed(3)} m · H ={" "}
              {activePoint.h.toFixed(3)} m
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

interface ComparisonBarChartProps {
  rows: ComparisonRow[];
}

export const ComparisonBarChart: React.FC<ComparisonBarChartProps> = ({
  rows,
}) => {
  if (rows.length === 0) return null;
  const maxAbsVal = Math.max(
    1,
    ...rows.flatMap((r) => [Math.abs(r.v3dMm), Math.abs(r.v12dMm)])
  );
  const scaleMax = Math.ceil(maxAbsVal * 1.15);

  const width = 640;
  const rowH = 38;
  const padLeft = 58;
  const padRight = 64;
  const padTop = 34;
  const padBottom = 26;
  const plotW = width - padLeft - padRight;
  const height = padTop + padBottom + rows.length * rowH;
  const zeroX = padLeft + plotW / 2;
  const toX = (mm: number) => zeroX + (mm / scaleMax) * (plotW / 2);

  return (
    <div className="bg-white border border-slate-200 rounded-md overflow-hidden print-avoid-break">
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Grafičko poređenje priraštaja: 3D vs 1D + 2D [mm]
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Prikaz razlika nastalih zanemarivanjem korelacije redukovanih dužina i visinskih razlika
          </p>
        </div>
        <div className="flex items-center gap-4 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-2.5 bg-blue-700 rounded-[1px] inline-block" />
            3D model
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-2.5 bg-slate-400 rounded-[1px] inline-block" />
            1D + 2D
          </span>
        </div>
      </div>

      <div className="p-4 overflow-x-auto scroll-clean">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[480px] max-w-[760px] h-auto block">
          {/* Vertical reference gridlines */}
          {[-scaleMax, -scaleMax / 2, 0, scaleMax / 2, scaleMax].map((tick, idx) => {
            const x = toX(tick);
            return (
              <g key={idx}>
                <line
                  x1={x}
                  y1={padTop - 8}
                  x2={x}
                  y2={height - padBottom}
                  stroke={tick === 0 ? "#475569" : "#E2E8F0"}
                  strokeWidth={tick === 0 ? 1.25 : 1}
                />
                <text
                  x={x}
                  y={padTop - 13}
                  textAnchor="middle"
                  className="text-[10.5px] fill-slate-500 num-tab"
                >
                  {tick === 0 ? "0" : `${tick > 0 ? "+" : ""}${tick.toFixed(1)}`}
                </text>
              </g>
            );
          })}

          {rows.map((row, idx) => {
            const cy = padTop + idx * rowH + rowH / 2;
            const x3 = toX(row.v3dMm);
            const x12 = toX(row.v12dMm);
            return (
              <g key={row.label}>
                <line
                  x1={padLeft}
                  y1={cy + rowH / 2}
                  x2={width - padRight}
                  y2={cy + rowH / 2}
                  stroke="#F1F5F9"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 10}
                  y={cy + 4}
                  textAnchor="end"
                  className="text-[12px] font-semibold fill-slate-800 num-tab"
                >
                  {row.label}
                </text>

                {/* 3D bar */}
                <rect
                  x={Math.min(zeroX, x3)}
                  y={cy - 10}
                  width={Math.max(1.5, Math.abs(x3 - zeroX))}
                  height="8"
                  fill="#1D4ED8"
                  rx="1"
                />
                {/* 1D+2D bar */}
                <rect
                  x={Math.min(zeroX, x12)}
                  y={cy + 1}
                  width={Math.max(1.5, Math.abs(x12 - zeroX))}
                  height="8"
                  fill="#94A3B8"
                  rx="1"
                />

                <text
                  x={width - padRight + 8}
                  y={cy + 4}
                  textAnchor="start"
                  className={`text-[10.5px] num-tab ${
                    Math.abs(row.diffMm) >= 1.0 ? "fill-amber-700 font-semibold" : "fill-slate-500"
                  }`}
                >
                  Δ {row.diffMm >= 0 ? "+" : ""}
                  {row.diffMm.toFixed(2)}
                </text>
              </g>
            );
          })}

          <text
            x={zeroX}
            y={height - 6}
            textAnchor="middle"
            className="text-[10.5px] fill-slate-400"
          >
            Priraštaj koordinate δ [mm]
          </text>
        </svg>
      </div>
    </div>
  );
};
