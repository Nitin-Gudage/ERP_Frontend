import React, { useMemo, useState } from 'react';
import { formatQty } from '../utils/formatters';

function getNiceMax(rawMax) {
  if (!rawMax || rawMax <= 0) return 100;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const normalized = rawMax / magnitude;
  let niceFactor;
  if (normalized <= 1) niceFactor = 1;
  else if (normalized <= 2) niceFactor = 2;
  else if (normalized <= 4) niceFactor = 4;
  else if (normalized <= 5) niceFactor = 5;
  else if (normalized <= 8) niceFactor = 8;
  else niceFactor = 10;
  return niceFactor * magnitude;
}

/**
 * Grouped bar chart: Production vs Sales (Last 6 Months)
 */
export function ProductionVsSalesBarChart({ data = [], loading = false }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const safeData = useMemo(() => {
    if (Array.isArray(data) && data.length > 0) return data;
    return [
      { label: 'M1', productionQty: 0, salesQty: 0 },
      { label: 'M2', productionQty: 0, salesQty: 0 },
      { label: 'M3', productionQty: 0, salesQty: 0 },
      { label: 'M4', productionQty: 0, salesQty: 0 },
      { label: 'M5', productionQty: 0, salesQty: 0 },
      { label: 'M6', productionQty: 0, salesQty: 0 },
    ];
  }, [data]);

  const maxVal = useMemo(() => {
    const peak = safeData.reduce(
      (acc, d) => Math.max(acc, Number(d.productionQty || 0), Number(d.salesQty || 0)),
      0
    );
    return getNiceMax(peak);
  }, [safeData]);

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(maxVal * f));

  // SVG layout coordinates
  const width = 460;
  const height = 210;
  const padLeft = 44;
  const padRight = 14;
  const padTop = 14;
  const padBottom = 28;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;
  const groupW = chartW / safeData.length;
  const barW = Math.min(20, Math.max(12, groupW * 0.27));
  const barGap = 5;

  const hoveredItem = hoveredIdx !== null ? safeData[hoveredIdx] : null;

  return (
    <div className="relative w-full">
      {loading && data.length === 0 ? (
        <div className="h-[210px] flex items-center justify-center text-xs text-slate-400">
          Loading monthly comparison...
        </div>
      ) : (
        <>
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-[205px] overflow-visible select-none"
            role="img"
            aria-label="Production versus Sales over the last 6 months"
          >
            <defs>
              <linearGradient id="dashProdBarGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#3b82f6" />
                <stop offset="100%" stopColor="#2563eb" />
              </linearGradient>
              <linearGradient id="dashSalesBarGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#22c55e" />
                <stop offset="100%" stopColor="#16a34a" />
              </linearGradient>
            </defs>

            {/* Horizontal gridlines + Y-axis labels */}
            {ticks.map((tick) => {
              const y = padTop + chartH - (tick / maxVal) * chartH;
              return (
                <g key={tick}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={width - padRight}
                    y2={y}
                    stroke="currentColor"
                    className="text-slate-200/90 dark:text-slate-700/60"
                    strokeWidth="1"
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    className="fill-slate-400 text-[10px] font-medium"
                  >
                    {formatQty(tick, 0)}
                  </text>
                </g>
              );
            })}

            {/* Grouped bars */}
            {safeData.map((d, idx) => {
              const prod = Number(d.productionQty || 0);
              const sales = Number(d.salesQty || 0);
              const prodH = maxVal > 0 ? (prod / maxVal) * chartH : 0;
              const salesH = maxVal > 0 ? (sales / maxVal) * chartH : 0;

              const groupCenter = padLeft + groupW * idx + groupW / 2;
              const prodX = groupCenter - barW - barGap / 2;
              const salesX = groupCenter + barGap / 2;
              const isHovered = hoveredIdx === idx;

              return (
                <g
                  key={d.monthKey || d.label || idx}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="cursor-pointer"
                >
                  {/* Subtle hover column highlight */}
                  <rect
                    x={padLeft + groupW * idx + 4}
                    y={padTop}
                    width={groupW - 8}
                    height={chartH}
                    rx="6"
                    className={`transition-opacity duration-150 ${
                      isHovered ? 'fill-slate-100/90 dark:fill-white/5 opacity-100' : 'opacity-0'
                    }`}
                  />

                  {/* Production bar */}
                  <rect
                    x={prodX}
                    y={padTop + chartH - Math.max(prodH, prod > 0 ? 3 : 0)}
                    width={barW}
                    height={Math.max(prodH, prod > 0 ? 3 : 0)}
                    rx="3.5"
                    fill="url(#dashProdBarGrad)"
                    className="transition-all duration-200"
                    opacity={hoveredIdx !== null && !isHovered ? 0.55 : 1}
                  />

                  {/* Sales bar */}
                  <rect
                    x={salesX}
                    y={padTop + chartH - Math.max(salesH, sales > 0 ? 3 : 0)}
                    width={barW}
                    height={Math.max(salesH, sales > 0 ? 3 : 0)}
                    rx="3.5"
                    fill="url(#dashSalesBarGrad)"
                    className="transition-all duration-200"
                    opacity={hoveredIdx !== null && !isHovered ? 0.55 : 1}
                  />

                  {/* X-axis label */}
                  <text
                    x={groupCenter}
                    y={height - 8}
                    textAnchor="middle"
                    className={`text-[11px] font-medium transition-colors ${
                      isHovered ? 'fill-slate-900 font-semibold' : 'fill-slate-500'
                    }`}
                  >
                    {d.label}
                  </text>
                </g>
              );
            })}
          </svg>

          {/* Compact floating hover tooltip */}
          {hoveredItem && (
            <div
              className="pointer-events-none absolute top-1 right-2 z-10 rounded-xl bg-slate-900/95 text-white px-3 py-2 text-[11px] shadow-lg ring-1 ring-white/10"
            >
              <div className="font-semibold text-slate-200 mb-1">{hoveredItem.label}</div>
              <div className="flex items-center justify-between gap-4">
                <span className="inline-flex items-center gap-1.5 text-slate-300">
                  <span className="w-2 h-2 rounded-full bg-blue-400" />
                  Production
                </span>
                <span className="font-bold tabular-nums">{formatQty(hoveredItem.productionQty, 0)}</span>
              </div>
              <div className="flex items-center justify-between gap-4 mt-0.5">
                <span className="inline-flex items-center gap-1.5 text-slate-300">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  Sales
                </span>
                <span className="font-bold tabular-nums">{formatQty(hoveredItem.salesQty, 0)}</span>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/**
 * Interactive SVG Donut Chart with side legend (used for Product Wise Production & Order Status)
 */
export function DonutBreakdownChart({
  items = [],
  totalValue = 0,
  centerLabel = 'Units',
  colors = ['#2563eb', '#16a34a', '#facc15', '#8b5cf6', '#f97316', '#94a3b8'],
  emptyText = 'No data available yet',
  loading = false,
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const normalizedItems = useMemo(() => {
    return (items || []).map((item, idx) => ({
      ...item,
      color: item.color || colors[idx % colors.length],
      numericValue: Number(item.value ?? item.quantity ?? item.count ?? 0),
      pct: Number(item.percentage ?? 0),
    }));
  }, [items, colors]);

  const sumValues = useMemo(
    () => normalizedItems.reduce((acc, i) => acc + i.numericValue, 0),
    [normalizedItems]
  );

  const size = 148;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 54;
  const strokeWidth = 22;
  const circumference = 2 * Math.PI * radius;

  // Build non-zero arc segments with crisp small separators
  const segments = useMemo(() => {
    if (sumValues <= 0) return [];
    const nonZeroCount = normalizedItems.filter((i) => i.numericValue > 0).length;
    const gap = nonZeroCount > 1 ? 2.5 : 0;
    let accumulated = 0;

    return normalizedItems.map((item, idx) => {
      if (item.numericValue <= 0) {
        return { ...item, idx, dashLength: 0, dashOffset: 0 };
      }
      const fraction = item.numericValue / sumValues;
      const rawLength = fraction * circumference;
      const dashLength = Math.max(0, rawLength - gap);
      const dashOffset = -accumulated;
      accumulated += rawLength;
      return { ...item, idx, dashLength, dashOffset };
    });
  }, [normalizedItems, sumValues, circumference]);

  const activeItem = hoveredIdx !== null ? normalizedItems[hoveredIdx] : null;

  if (loading && normalizedItems.length === 0) {
    return (
      <div className="h-[195px] flex items-center justify-center text-xs text-slate-400">
        Loading breakdown...
      </div>
    );
  }

  return (
    <div className="flex flex-col sm:flex-row items-center gap-4 pt-1 min-h-[195px]">
      {/* Donut Ring */}
      <div className="relative shrink-0 flex items-center justify-center">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="overflow-visible select-none"
          role="img"
          aria-label={`${centerLabel} breakdown chart`}
        >
          {/* Track ring */}
          <circle
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            stroke="currentColor"
            className="text-slate-100 dark:text-slate-800"
            strokeWidth={strokeWidth}
          />

          {/* Segments rotated so 0deg starts at 12 o'clock */}
          <g transform={`rotate(-90 ${cx} ${cy})`}>
            {segments.map((seg) => {
              if (seg.dashLength <= 0) return null;
              const isHovered = hoveredIdx === seg.idx;
              return (
                <circle
                  key={seg.key || seg.label || seg.idx}
                  cx={cx}
                  cy={cy}
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={isHovered ? strokeWidth + 3.5 : strokeWidth}
                  strokeDasharray={`${seg.dashLength} ${circumference}`}
                  strokeDashoffset={seg.dashOffset}
                  strokeLinecap="butt"
                  className="cursor-pointer transition-all duration-150"
                  opacity={hoveredIdx !== null && !isHovered ? 0.45 : 1}
                  onMouseEnter={() => setHoveredIdx(seg.idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                />
              );
            })}
          </g>
        </svg>

        {/* Center label */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
          <span className="text-[20px] font-extrabold tracking-tight text-slate-900 leading-none tabular-nums">
            {formatQty(activeItem ? activeItem.numericValue : totalValue, 0)}
          </span>
          <span className="text-[11px] font-medium text-slate-500 mt-1 truncate max-w-[84px]">
            {activeItem ? activeItem.label : centerLabel}
          </span>
        </div>
      </div>

      {/* Legend List */}
      <div className="flex-1 w-full min-w-0 space-y-2">
        {normalizedItems.length === 0 ? (
          <div className="text-xs text-slate-400 text-center sm:text-left py-4">{emptyText}</div>
        ) : (
          normalizedItems.map((item, idx) => {
            const isHovered = hoveredIdx === idx;
            return (
              <div
                key={item.key || item.label || idx}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className={`flex items-center justify-between gap-2 rounded-lg px-1.5 py-0.5 text-xs transition-colors cursor-pointer ${
                  isHovered ? 'bg-slate-100/80 dark:bg-white/5' : ''
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span
                    className={`truncate ${
                      isHovered ? 'font-semibold text-slate-900' : 'text-slate-600'
                    }`}
                    title={item.label}
                  >
                    {item.label}
                  </span>
                </div>
                <span className="font-semibold text-slate-800 tabular-nums shrink-0">
                  {Math.round(item.pct)}%
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
