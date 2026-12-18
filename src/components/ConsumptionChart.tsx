import { useMemo, useState } from 'react';
import type { ConsumptionReading, RegressionAnalysis, TariffSettings } from '../types/energy';
import { formatCurrency, formatMonthLabel, formatShortMonth } from '../utils/energyMath';

interface ConsumptionChartProps {
  readings: ConsumptionReading[];
  regression: RegressionAnalysis;
  settings: TariffSettings;
  aiPredictedKwh?: number;
  aiPredictedBill?: number;
}

export function ConsumptionChart({
  readings,
  regression,
  settings,
  aiPredictedKwh,
  aiPredictedBill,
}: ConsumptionChartProps) {
  const [metric, setMetric] = useState<'kwh' | 'bill'>('kwh');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const chartData = useMemo(() => {
    const sorted = [...readings].sort((a, b) => a.monthKey.localeCompare(b.monthKey)).slice(-12);
    const items = sorted.map((r, i) => {
      const prev = i > 0 ? sorted[i - 1] : null;
      const momPct =
        prev && prev.unitsKwh > 0
          ? Number((((r.unitsKwh - prev.unitsKwh) / prev.unitsKwh) * 100).toFixed(1))
          : null;
      return {
        monthKey: r.monthKey,
        label: formatShortMonth(r.monthKey),
        fullLabel: formatMonthLabel(r.monthKey),
        unitsKwh: r.unitsKwh,
        billAmount: r.billAmount,
        momPct,
        isForecast: false,
        isAnomaly: regression.anomalyMonthKeys.includes(r.monthKey),
      };
    });

    if (sorted.length > 0) {
      const forecastKwh = aiPredictedKwh ?? regression.predictedKwh;
      const forecastBill = aiPredictedBill ?? regression.predictedBill;
      const last = sorted[sorted.length - 1];
      const forecastMom =
        last.unitsKwh > 0
          ? Number((((forecastKwh - last.unitsKwh) / last.unitsKwh) * 100).toFixed(1))
          : null;
      items.push({
        monthKey: regression.targetMonthKey,
        label: `${formatShortMonth(regression.targetMonthKey)}*`,
        fullLabel: `${formatMonthLabel(regression.targetMonthKey)} (Forecast)`,
        unitsKwh: forecastKwh,
        billAmount: forecastBill,
        momPct: forecastMom,
        isForecast: true,
        isAnomaly: false,
      });
    }
    return items;
  }, [readings, regression, aiPredictedKwh, aiPredictedBill]);

  const width = 820;
  const height = 280;
  const padLeft = 64;
  const padRight = 24;
  const padTop = 24;
  const padBottom = 42;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxValue = useMemo(() => {
    if (chartData.length === 0) return 500;
    const vals = chartData.map((d) => (metric === 'kwh' ? d.unitsKwh : d.billAmount));
    if (metric === 'bill' && settings.monthlyBudget > 0) {
      vals.push(settings.monthlyBudget);
    }
    const rawMax = Math.max(...vals, 10);
    return Math.ceil((rawMax * 1.15) / 10) * 10;
  }, [chartData, metric, settings.monthlyBudget]);

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(maxValue * t));
  const slotW = chartData.length > 0 ? plotW / chartData.length : plotW;
  const barW = Math.min(34, Math.max(16, slotW * 0.52));

  const activePoint = hoveredIdx !== null ? chartData[hoveredIdx] : null;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Consumption Trajectory & Next-Month Forecast
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Last {Math.max(0, chartData.length - 1)} recorded months · Dashed bar indicates predicted{' '}
            {formatMonthLabel(regression.targetMonthKey)}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setMetric('kwh')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              metric === 'kwh'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Units (kWh)
          </button>
          <button
            type="button"
            onClick={() => setMetric('bill')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              metric === 'bill'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Bill ({settings.currencySymbol})
          </button>
        </div>
      </div>

      {chartData.length === 0 ? (
        <div className="h-64 flex items-center justify-center text-sm text-slate-500">
          Log at least one monthly reading to view your consumption chart.
        </div>
      ) : (
        <div className="mt-5 relative">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-3 text-xs text-slate-600">
            <div className="flex items-center gap-5">
              <span className="inline-flex items-center gap-2">
                <span className="w-3 h-3 rounded-xs bg-slate-800 inline-block" />
                Actual Usage
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-3 h-3 rounded-xs bg-teal-600/25 border border-dashed border-teal-700 inline-block" />
                Predicted Next Month
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-3 h-3 rounded-xs bg-amber-500 inline-block" />
                Peak Anomaly (&gt;25% avg)
              </span>
            </div>

            {activePoint ? (
              <div className="font-mono tabular-nums text-xs text-slate-900">
                {activePoint.fullLabel} · {activePoint.unitsKwh.toLocaleString('en-IN')} Units ·{' '}
                {formatCurrency(activePoint.billAmount, settings.currencySymbol)}
                {activePoint.momPct !== null
                  ? ` (${activePoint.momPct > 0 ? '+' : ''}${activePoint.momPct}% MoM)`
                  : ''}
              </div>
            ) : (
              <div className="text-xs text-slate-400">Hover any bar for monthly details</div>
            )}
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full h-auto min-w-[600px]"
              role="img"
              aria-label="Monthly electricity consumption and forecast chart"
            >
              {/* Grid lines and Y axis labels */}
              {yTicks.map((tick) => {
                const y = padTop + plotH - (tick / maxValue) * plotH;
                return (
                  <g key={tick}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={width - padRight}
                      y2={y}
                      stroke="#E2E8F0"
                      strokeWidth="1"
                    />
                    <text
                      x={padLeft - 10}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-400 text-[11px]"
                      style={{ fontFamily: 'var(--font-mono)' }}
                    >
                      {metric === 'bill' ? `${settings.currencySymbol}${tick}` : tick}
                    </text>
                  </g>
                );
              })}

              {/* Monthly Budget Reference Line in Bill Mode */}
              {metric === 'bill' && settings.monthlyBudget > 0 && settings.monthlyBudget <= maxValue && (
                <g>
                  <line
                    x1={padLeft}
                    y1={padTop + plotH - (settings.monthlyBudget / maxValue) * plotH}
                    x2={width - padRight}
                    y2={padTop + plotH - (settings.monthlyBudget / maxValue) * plotH}
                    stroke="#DC2626"
                    strokeWidth="1.5"
                    strokeDasharray="5 4"
                  />
                  <text
                    x={width - padRight}
                    y={padTop + plotH - (settings.monthlyBudget / maxValue) * plotH - 6}
                    textAnchor="end"
                    className="fill-red-600 text-[10px] font-medium"
                  >
                    Budget {settings.currencySymbol}
                    {settings.monthlyBudget}
                  </text>
                </g>
              )}

              {/* Connecting trend polyline */}
              {chartData.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#0D9488"
                  strokeWidth="2"
                  strokeOpacity="0.45"
                  points={chartData
                    .map((d, idx) => {
                      const val = metric === 'kwh' ? d.unitsKwh : d.billAmount;
                      const cx = padLeft + idx * slotW + slotW / 2;
                      const cy = padTop + plotH - (val / maxValue) * plotH;
                      return `${cx},${cy}`;
                    })
                    .join(' ')}
                />
              )}

              {/* Bars */}
              {chartData.map((d, idx) => {
                const val = metric === 'kwh' ? d.unitsKwh : d.billAmount;
                const barH = Math.max(2, (val / maxValue) * plotH);
                const x = padLeft + idx * slotW + (slotW - barW) / 2;
                const y = padTop + plotH - barH;
                const isHovered = hoveredIdx === idx;

                const fill = d.isForecast
                  ? '#CCFBF1'
                  : d.isAnomaly
                    ? isHovered
                      ? '#B45309'
                      : '#D97706'
                    : isHovered
                      ? '#0F766E'
                      : '#1E293B';

                return (
                  <g
                    key={`${d.monthKey}-${idx}`}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={padLeft + idx * slotW}
                      y={padTop}
                      width={slotW}
                      height={plotH}
                      fill="transparent"
                    />
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={barH}
                      rx={4}
                      fill={fill}
                      stroke={d.isForecast ? '#0F766E' : 'none'}
                      strokeWidth={d.isForecast ? 1.75 : 0}
                      strokeDasharray={d.isForecast ? '4 3' : undefined}
                      className="transition-colors duration-150"
                    />
                    <text
                      x={padLeft + idx * slotW + slotW / 2}
                      y={height - 14}
                      textAnchor="middle"
                      className={`text-[11px] ${
                        d.isForecast ? 'fill-teal-700 font-semibold' : 'fill-slate-500'
                      }`}
                    >
                      {d.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      )}
    </div>
  );
}
