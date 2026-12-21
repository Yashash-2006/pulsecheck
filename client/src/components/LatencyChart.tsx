import React, { useState } from 'react';
import { formatDateTime } from '../format';

export interface LatencyPoint {
  checkedAt: string;
  responseTimeMs: number | null;
  isUp: boolean;
  isDegraded: boolean;
  statusCode: number | null;
}

export function LatencyChart({ points }: { points: LatencyPoint[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const validPoints = points.filter(
    (p) => p.responseTimeMs !== null && Number.isFinite(p.responseTimeMs)
  );

  if (validPoints.length === 0) {
    return (
      <div
        className="empty-state"
        style={{ padding: '44px 16px', borderStyle: 'solid', borderColor: 'var(--border)' }}
      >
        <p style={{ margin: 0 }}>No successful response-time samples in this range yet.</p>
      </div>
    );
  }

  const width = 960;
  const height = 250;
  const padLeft = 58;
  const padRight = 20;
  const padTop = 18;
  const padBottom = 34;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const values = validPoints.map((p) => p.responseTimeMs as number);
  const maxRaw = Math.max(...values, 100);
  const yMax = Math.ceil((maxRaw * 1.15) / 50) * 50;

  const xFor = (i: number) =>
    validPoints.length === 1
      ? padLeft + innerW / 2
      : padLeft + (i / (validPoints.length - 1)) * innerW;
  const yFor = (val: number) => padTop + innerH - (val / yMax) * innerH;

  const linePath = validPoints
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(p.responseTimeMs as number).toFixed(1)}`
    )
    .join(' ');

  const areaPath = `${linePath} L ${xFor(validPoints.length - 1).toFixed(1)} ${(padTop + innerH).toFixed(1)} L ${xFor(0).toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(yMax * t));
  const showThreshold = yMax >= 1000;
  const thresholdY = yFor(1000);

  const hovered = hoverIdx !== null ? validPoints[hoverIdx] : null;
  const hoverXPercent = hoverIdx !== null ? (xFor(hoverIdx) / width) * 100 : 0;

  const firstLabel = formatDateTime(validPoints[0].checkedAt);
  const lastLabel = formatDateTime(validPoints[validPoints.length - 1].checkedAt);

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', height: 'auto', display: 'block' }}
        role="img"
        aria-label="Response time line chart"
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id="pc-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#22c55e" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#22c55e" stopOpacity="0" />
          </linearGradient>
        </defs>

        {yTicks.map((tick) => {
          const y = yFor(tick);
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#1f262e"
                strokeWidth="1"
              />
              <text
                x={padLeft - 10}
                y={y + 4}
                textAnchor="end"
                fill="#8b95a1"
                fontSize="11"
                fontFamily="JetBrains Mono, monospace"
              >
                {tick}ms
              </text>
            </g>
          );
        })}

        {showThreshold && (
          <g>
            <line
              x1={padLeft}
              y1={thresholdY}
              x2={width - padRight}
              y2={thresholdY}
              stroke="#f59e0b"
              strokeWidth="1"
              strokeDasharray="4 4"
              opacity="0.7"
            />
            <text
              x={width - padRight - 4}
              y={thresholdY - 6}
              textAnchor="end"
              fill="#f59e0b"
              fontSize="10.5"
              fontFamily="JetBrains Mono, monospace"
            >
              1000ms degraded threshold
            </text>
          </g>
        )}

        <path d={areaPath} fill="url(#pc-area)" />
        <path
          d={linePath}
          fill="none"
          stroke="#22c55e"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {validPoints.map((p, i) => {
          const x = xFor(i);
          const y = yFor(p.responseTimeMs as number);
          const color = !p.isUp ? '#ef4444' : p.isDegraded ? '#f59e0b' : '#22c55e';
          const isHovered = hoverIdx === i;
          return (
            <g key={`${p.checkedAt}-${i}`}>
              {(validPoints.length <= 40 || isHovered || !p.isUp || p.isDegraded) && (
                <circle
                  cx={x}
                  cy={y}
                  r={isHovered ? 5 : 3}
                  fill={color}
                  stroke="#0a0c0f"
                  strokeWidth="1.5"
                />
              )}
              <rect
                x={x - Math.max(4, innerW / validPoints.length / 2)}
                y={padTop}
                width={Math.max(8, innerW / validPoints.length)}
                height={innerH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(i)}
              />
            </g>
          );
        })}

        <text
          x={padLeft}
          y={height - 10}
          fill="#8b95a1"
          fontSize="11"
          fontFamily="JetBrains Mono, monospace"
        >
          {firstLabel}
        </text>
        <text
          x={width - padRight}
          y={height - 10}
          textAnchor="end"
          fill="#8b95a1"
          fontSize="11"
          fontFamily="JetBrains Mono, monospace"
        >
          {lastLabel}
        </text>
      </svg>

      {hovered && (
        <div
          className="chart-tooltip"
          style={{
            top: 8,
            left: hoverXPercent > 65 ? undefined : `${Math.max(8, hoverXPercent)}%`,
            right: hoverXPercent > 65 ? `${Math.max(2, 100 - hoverXPercent)}%` : undefined,
          }}
        >
          <div className="mono" style={{ fontWeight: 600 }}>
            {hovered.responseTimeMs} ms
            {hovered.statusCode ? ` · HTTP ${hovered.statusCode}` : ''}
          </div>
          <div className="muted">{formatDateTime(hovered.checkedAt)}</div>
        </div>
      )}
    </div>
  );
}
