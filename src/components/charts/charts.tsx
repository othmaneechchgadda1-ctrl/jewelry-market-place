"use client";
import { useState } from "react";

/**
 * Lightweight SVG charts (no dependency). Single-series by design: one validated
 * gold hue (#a8731c, passes lightness/chroma/contrast checks on the cream surface),
 * text in text tokens, hairline grid, 4px rounded data-ends, hover + focus tooltips,
 * and a table view so no value is gated behind hover.
 */
const MARK = "#a8731c";
const GRID = "#efe7da";

export type Point = { label: string; value: number; display: string };

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}
function compact(n: number) {
  if (n >= 1_000_000) return `${+(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${Math.round(n / 1000)}K`;
  return String(Math.round(n));
}

function TableView({ points, labelHead, valueHead, title }: { points: Point[]; labelHead: string; valueHead: string; title: string }) {
  return (
    <details className="mt-2 text-xs">
      <summary className="cursor-pointer text-muted">{title}</summary>
      <table className="table mt-2">
        <thead><tr><th>{labelHead}</th><th>{valueHead}</th></tr></thead>
        <tbody>{points.map((p, i) => <tr key={i}><td>{p.label}</td><td className="tabular-nums">{p.display}</td></tr>)}</tbody>
      </table>
    </details>
  );
}

/** Columns over time (e.g. revenue per week). */
export function ColumnChart({ points, height = 220, tableTitle, labelHead, valueHead, empty }: { points: Point[]; height?: number; tableTitle: string; labelHead: string; valueHead: string; empty: string }) {
  const [hover, setHover] = useState<number | null>(null);
  if (!points.length || points.every((p) => p.value === 0)) return <p className="py-10 text-center text-sm text-muted">{empty}</p>;
  const W = 640, H = height, padL = 44, padB = 26, padT = 12;
  const max = niceMax(Math.max(...points.map((p) => p.value)));
  const plotW = W - padL - 8, plotH = H - padB - padT;
  const slot = plotW / points.length;
  const barW = Math.min(24, Math.max(3, slot - 2));
  const ticks = [0, 0.5, 1].map((t) => t * max);
  const labelEvery = Math.ceil(points.length / 8);
  const h = hover !== null ? points[hover] : null;
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={tableTitle} style={{ direction: "ltr" }}>
        {ticks.map((t) => {
          const y = padT + plotH - (t / max) * plotH;
          return <g key={t}><line x1={padL} x2={W - 8} y1={y} y2={y} stroke={GRID} strokeWidth={1} /><text x={padL - 6} y={y + 4} textAnchor="end" fontSize={10} fill="#7d7670">{compact(t)}</text></g>;
        })}
        {points.map((p, i) => {
          const bh = (p.value / max) * plotH;
          const x = padL + i * slot + (slot - barW) / 2;
          const y = padT + plotH - bh;
          const r = Math.min(4, barW / 2, bh);
          return (
            <g key={i} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0} aria-label={`${p.label}: ${p.display}`}>
              <rect x={padL + i * slot} y={padT} width={slot} height={plotH} fill="transparent" />
              {bh > 0 && <path d={`M${x},${y + bh} V${y + r} Q${x},${y} ${x + r},${y} H${x + barW - r} Q${x + barW},${y} ${x + barW},${y + r} V${y + bh} Z`} fill={MARK} opacity={hover === null || hover === i ? 1 : 0.55} />}
              {i % labelEvery === 0 && <text x={padL + i * slot + slot / 2} y={H - 8} textAnchor="middle" fontSize={10} fill="#7d7670">{p.label}</text>}
            </g>
          );
        })}
      </svg>
      {h && (
        <div className="pointer-events-none absolute top-1 rounded-lg bg-charcoal px-3 py-1.5 text-xs text-cream shadow" style={{ left: `${Math.min(80, ((hover! + 0.5) / points.length) * 100)}%` }}>
          <p className="font-semibold tabular-nums">{h.display}</p><p className="text-cream/70">{h.label}</p>
        </div>
      )}
      <TableView points={points} labelHead={labelHead} valueHead={valueHead} title={tableTitle} />
    </div>
  );
}

/** Horizontal ranking bars with the value at the tip (e.g. revenue by product). */
export function BarList({ points, empty }: { points: Point[]; empty: string }) {
  if (!points.length) return <p className="py-6 text-center text-sm text-muted">{empty}</p>;
  const max = Math.max(...points.map((p) => p.value)) || 1;
  return (
    <ul className="space-y-3">
      {points.map((p, i) => (
        <li key={i} className="text-sm" title={`${p.label}: ${p.display}`}>
          <div className="mb-1 flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate">{p.label}</span>
            <span className="shrink-0 tabular-nums text-xs text-ink">{p.display}</span>
          </div>
          <div className="h-2.5 rounded-e" style={{ width: `${Math.max(1.5, (p.value / max) * 100)}%`, background: MARK }} />
        </li>
      ))}
    </ul>
  );
}

/** Line for a bounded metric over time (e.g. average rating by month, 0–5). */
export function LineChart({ points, min = 0, max = 5, tableTitle, labelHead, valueHead, empty }: { points: Point[]; min?: number; max?: number; tableTitle: string; labelHead: string; valueHead: string; empty: string }) {
  const [hover, setHover] = useState<number | null>(null);
  if (points.length < 2) return <p className="py-10 text-center text-sm text-muted">{empty}</p>;
  const W = 420, H = 220, padL = 30, padB = 26, padT = 14;
  const plotW = W - padL - 16, plotH = H - padB - padT;
  const x = (i: number) => padL + (i / (points.length - 1)) * plotW;
  const y = (v: number) => padT + plotH - ((v - min) / (max - min)) * plotH;
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.value)}`).join(" ");
  const h = hover !== null ? points[hover] : null;
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={tableTitle}
        onPointerMove={(e) => { const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect(); const rel = ((e.clientX - r.left) / r.width) * W; setHover(Math.max(0, Math.min(points.length - 1, Math.round(((rel - padL) / plotW) * (points.length - 1))))); }}
        onPointerLeave={() => setHover(null)}>
        {[min, (min + max) / 2, max].map((t) => <g key={t}><line x1={padL} x2={W - 16} y1={y(t)} y2={y(t)} stroke={GRID} /><text x={padL - 6} y={y(t) + 4} textAnchor="end" fontSize={10} fill="#7d7670">{t}</text></g>)}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={padT} y2={padT + plotH} stroke="#7d7670" strokeWidth={1} />}
        <path d={d} fill="none" stroke={MARK} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(points.length - 1)} cy={y(points[points.length - 1].value)} r={4} fill={MARK} stroke="#fffdf9" strokeWidth={2} />
        {hover !== null && <circle cx={x(hover)} cy={y(points[hover].value)} r={4} fill={MARK} stroke="#fffdf9" strokeWidth={2} />}
        {points.map((p, i) => (i % Math.ceil(points.length / 8) === 0 ? <text key={i} x={x(i)} y={H - 8} textAnchor="middle" fontSize={10} fill="#7d7670">{p.label}</text> : null))}
      </svg>
      {h && <div className="pointer-events-none absolute top-1 rounded-lg bg-charcoal px-3 py-1.5 text-xs text-cream" style={{ left: `${Math.min(80, (hover! / (points.length - 1)) * 100)}%` }}><p className="font-semibold">{h.display}</p><p className="text-cream/70">{h.label}</p></div>}
      <TableView points={points} labelHead={labelHead} valueHead={valueHead} title={tableTitle} />
    </div>
  );
}
