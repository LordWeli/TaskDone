import { useId, useMemo, useRef, useState, type PointerEvent } from 'react';

/** Hand-built SVG charts (no library). */

function scale(values: readonly number[], lo: number, hi: number) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  return (v: number) => hi - ((v - min) / span) * (hi - lo);
}

/** Mini trend line for list rows. Decorative: the row states the numbers. */
export function Sparkline({
  values,
  width = 84,
  height = 32,
}: {
  values: readonly number[];
  width?: number;
  height?: number;
}) {
  if (values.length === 0)
    return <span className="sparkline sparkline--empty" aria-hidden="true" />;
  const pad = 4;
  const y = values.length > 1 ? scale(values, pad, height - pad) : () => height / 2;
  const stepX = values.length > 1 ? (width - pad * 2) / (values.length - 1) : 0;
  const pts = values.map((v, i) => [pad + i * stepX, y(v)] as const);
  const last = pts.at(-1) ?? [pad, height / 2];
  return (
    <svg
      className="sparkline"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
    >
      <polyline
        points={pts.map((p) => p.join(',')).join(' ')}
        fill="none"
        className="sparkline__line"
        pathLength={1}
      />
      <circle cx={last[0]} cy={last[1]} r="3.5" className="sparkline__dot" />
    </svg>
  );
}

function niceTicks(min: number, max: number, count = 4): number[] {
  if (min === max) {
    const pad = Math.max(1, Math.abs(min) * 0.1);
    min -= pad;
    max += pad;
  }
  const raw = (max - min) / (count - 1);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  const start = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= max + step * 0.5; v += step) ticks.push(Math.round(v * 1000) / 1000);
  if (ticks.length < 2) ticks.push(start + step);
  return ticks;
}

const W = 326;
const H = 196;
const left = 40;
const right = W - 12;
const top = 18;
const bottom = 150;

export interface ChartPoint {
  label: string;
  value: number;
}

/**
 * Line chart with area, PR marker and scrubbing: drag or hover over the chart
 * (or use the arrow keys) to read any session.
 */
export function LineChart({
  points,
  prIndex,
  format,
  description,
  onSelect,
}: {
  points: readonly ChartPoint[];
  prIndex: number;
  format: (v: number) => string;
  description: string;
  onSelect?: (index: number | null) => void;
}) {
  const gradientId = useId();
  const svgRef = useRef<SVGSVGElement>(null);
  const [active, setActive] = useState<number | null>(null);

  const geo = useMemo(() => {
    const values = points.map((p) => p.value);
    const ticks = niceTicks(Math.min(...values), Math.max(...values));
    const lo = ticks[0] ?? 0;
    const hi = ticks.at(-1) ?? 1;
    const y = (v: number) => bottom - ((v - lo) / (hi - lo || 1)) * (bottom - top);
    const x = (i: number) =>
      points.length > 1
        ? left + 12 + (i * (right - left - 24)) / (points.length - 1)
        : (left + right) / 2;
    const xy = points.map((p, i) => [x(i), y(p.value)] as const);
    return { ticks, y, xy };
  }, [points]);

  const select = (index: number | null) => {
    setActive(index);
    onSelect?.(index);
  };

  const fromPointer = (e: PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg || points.length === 0) return;
    const rect = svg.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    let best = 0;
    geo.xy.forEach(([x], i) => {
      if (Math.abs(x - px) < Math.abs((geo.xy[best]?.[0] ?? 0) - px)) best = i;
    });
    select(best);
  };

  const line = geo.xy.map((p) => p.join(',')).join(' ');
  const firstX = geo.xy[0]?.[0] ?? left;
  const lastX = geo.xy.at(-1)?.[0] ?? right;
  const pr = geo.xy[prIndex];
  const focus = active !== null ? geo.xy[active] : undefined;
  const first = points[0];
  const last = points.at(-1);

  return (
    <svg
      ref={svgRef}
      className="line-chart"
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      role="img"
      aria-label={description}
      tabIndex={0}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        fromPointer(e);
      }}
      onPointerMove={(e) => {
        if (e.pointerType === 'mouse' || e.currentTarget.hasPointerCapture(e.pointerId))
          fromPointer(e);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') select(null);
      }}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        const delta = e.key === 'ArrowRight' ? 1 : -1;
        const start = active ?? (delta > 0 ? -1 : points.length);
        select(Math.min(points.length - 1, Math.max(0, start + delta)));
      }}
      onBlur={() => select(null)}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" className="line-chart__area-top" />
          <stop offset="100%" className="line-chart__area-bottom" />
        </linearGradient>
      </defs>
      <g className="line-chart__grid">
        {geo.ticks.map((t) => (
          <line key={t} x1={left} x2={right} y1={geo.y(t)} y2={geo.y(t)} />
        ))}
      </g>
      <g className="line-chart__axis" textAnchor="end">
        {geo.ticks.map((t) => (
          <text key={t} x={left - 6} y={geo.y(t) + 4}>
            {new Intl.NumberFormat('en', { maximumFractionDigits: 1, notation: 'compact' }).format(
              t,
            )}
          </text>
        ))}
      </g>
      {points.length > 1 && (
        <polygon
          className="line-chart__area"
          points={`${line} ${lastX},${bottom} ${firstX},${bottom}`}
          fill={`url(#${gradientId})`}
        />
      )}
      <polyline className="line-chart__line" points={line} pathLength={1} />
      <g className="line-chart__points">
        {geo.xy.map(([x, y], i) =>
          i === prIndex ? null : <circle key={i} cx={x} cy={y} r={points.length > 20 ? 3 : 5} />,
        )}
      </g>
      {pr && (
        <g className="line-chart__pr">
          <circle cx={pr[0]} cy={pr[1]} r="8" />
          <rect x={pr[0] - 20} y={Math.max(0, pr[1] - 35)} width="40" height="22" rx="11" />
          <text x={pr[0]} y={Math.max(0, pr[1] - 35) + 15} textAnchor="middle">
            PR
          </text>
        </g>
      )}
      {focus && (
        <g className="line-chart__focus" aria-hidden="true">
          <line x1={focus[0]} x2={focus[0]} y1={top - 6} y2={bottom} />
          <circle cx={focus[0]} cy={focus[1]} r="6" />
        </g>
      )}
      <g className="line-chart__axis">
        {first && (
          <text x={firstX} y={176} textAnchor={points.length > 1 ? 'start' : 'middle'}>
            {first.label}
          </text>
        )}
        {last && points.length > 1 && (
          <text x={lastX} y={176} textAnchor="end">
            {last.label}
          </text>
        )}
      </g>
      <title>
        {active !== null && points[active]
          ? `${points[active].label}: ${format(points[active].value)}`
          : description}
      </title>
    </svg>
  );
}
