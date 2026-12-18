import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Calculator,
  History,
  Minus,
  Plus,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type {
  ConsumptionReading,
  EnergyPrediction,
  RegressionAnalysis,
  TariffSettings,
} from '../types/energy';
import { calculateSlabBill, formatCurrency, formatMonthLabel } from '../utils/energyMath';
import { ConsumptionChart } from './ConsumptionChart';

interface OverviewViewProps {
  readings: ConsumptionReading[];
  regression: RegressionAnalysis;
  settings: TariffSettings;
  latestAiPrediction?: EnergyPrediction | null;
  onOpenAddReading: () => void;
  onNavigate: (tab: 'overview' | 'predictor' | 'estimator' | 'history' | 'settings') => void;
  onLoadSampleData?: () => Promise<void>;
  isSignedIn: boolean;
}

export function OverviewView({
  readings,
  regression,
  settings,
  latestAiPrediction,
  onOpenAddReading,
  onNavigate,
  onLoadSampleData,
  isSignedIn,
}: OverviewViewProps) {
  const sorted = useMemo(
    () => [...readings].sort((a, b) => a.monthKey.localeCompare(b.monthKey)),
    [readings]
  );

  const [compareAKey, setCompareAKey] = useState<string>('');
  const [compareBKey, setCompareBKey] = useState<string>('');
  const [quickUnits, setQuickUnits] = useState<string>('280');
  const [seeding, setSeeding] = useState(false);

  const quickBill = useMemo(() => {
    const val = Math.max(0, Number(quickUnits) || 0);
    return calculateSlabBill(val, settings);
  }, [quickUnits, settings]);

  const latest = sorted.length > 0 ? sorted[sorted.length - 1] : null;
  const previous = sorted.length > 1 ? sorted[sorted.length - 2] : null;

  const monthA = useMemo(() => {
    if (sorted.length === 0) return null;
    return sorted.find((r) => r.monthKey === compareAKey) ?? latest;
  }, [sorted, compareAKey, latest]);

  const monthB = useMemo(() => {
    if (sorted.length < 2) return null;
    return sorted.find((r) => r.monthKey === compareBKey) ?? previous ?? sorted[0];
  }, [sorted, compareBKey, previous]);

  if (sorted.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-2xl mx-auto mt-8">
        <h2 className="text-xl font-semibold text-slate-900">
          No electricity readings recorded yet
        </h2>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          Log your monthly electricity bills or load a 12-month Indian household sample dataset to
          unlock consumption graphs, monthly comparisons, trend analysis, and AI bill forecasting.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onOpenAddReading}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Log First Reading
          </button>
          {isSignedIn && onLoadSampleData && (
            <button
              type="button"
              disabled={seeding}
              onClick={async () => {
                setSeeding(true);
                try {
                  await onLoadSampleData();
                } finally {
                  setSeeding(false);
                }
              }}
              className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 disabled:opacity-50 transition-colors"
            >
              {seeding ? 'Loading Sample Dataset...' : 'Load Sample 12-Month Dataset'}
            </button>
          )}
        </div>
      </div>
    );
  }

  const forecastKwh = latestAiPrediction?.predictedKwh ?? regression.predictedKwh;
  const forecastBill = latestAiPrediction?.predictedBill ?? regression.predictedBill;
  const trendDir = latestAiPrediction?.trendDirection ?? regression.trendDirection;

  const billDelta =
    latest && previous ? Number((latest.billAmount - previous.billAmount).toFixed(2)) : null;
  const unitsDelta =
    latest && previous ? Number((latest.unitsKwh - previous.unitsKwh).toFixed(1)) : null;
  const rollingDiffPct =
    regression.prevThreeMonthAvg > 0
      ? Number(
          (
            ((regression.threeMonthAvg - regression.prevThreeMonthAvg) /
              regression.prevThreeMonthAvg) *
            100
          ).toFixed(1)
        )
      : 0;

  const comparisonUnitDelta =
    monthA && monthB ? Number((monthA.unitsKwh - monthB.unitsKwh).toFixed(1)) : 0;
  const comparisonBillDelta =
    monthA && monthB ? Number((monthA.billAmount - monthB.billAmount).toFixed(2)) : 0;
  const comparisonPct =
    monthA && monthB && monthB.unitsKwh > 0
      ? Number((((monthA.unitsKwh - monthB.unitsKwh) / monthB.unitsKwh) * 100).toFixed(1))
      : 0;
  const maxCompareUnits = Math.max(monthA?.unitsKwh || 1, monthB?.unitsKwh || 1);

  return (
    <div className="space-y-6">
      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Latest Monthly Usage</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <div className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {latest?.unitsKwh.toLocaleString('en-IN')}{' '}
              <span className="text-sm font-normal text-slate-500">Units</span>
            </div>
            {unitsDelta !== null && (
              <span
                className={`inline-flex items-center gap-0.5 text-xs font-medium font-mono tabular-nums ${
                  unitsDelta > 0
                    ? 'text-amber-700'
                    : unitsDelta < 0
                      ? 'text-emerald-700'
                      : 'text-slate-500'
                }`}
              >
                {unitsDelta > 0 ? (
                  <ArrowUpRight className="w-3.5 h-3.5" />
                ) : unitsDelta < 0 ? (
                  <ArrowDownRight className="w-3.5 h-3.5" />
                ) : null}
                {unitsDelta > 0 ? `+${unitsDelta}` : unitsDelta} Units
              </span>
            )}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {latest ? formatMonthLabel(latest.monthKey) : ''} · {latest?.season}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Latest Electricity Bill</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <div className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {formatCurrency(latest?.billAmount ?? 0, settings.currencySymbol)}
            </div>
            {billDelta !== null && (
              <span
                className={`text-xs font-medium font-mono tabular-nums ${
                  billDelta > 0
                    ? 'text-amber-700'
                    : billDelta < 0
                      ? 'text-emerald-700'
                      : 'text-slate-500'
                }`}
              >
                {billDelta > 0
                  ? `+${formatCurrency(billDelta, settings.currencySymbol, 0)}`
                  : `-${formatCurrency(Math.abs(billDelta), settings.currencySymbol, 0)}`}
              </span>
            )}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Budget {formatCurrency(settings.monthlyBudget, settings.currencySymbol, 0)} ·{' '}
            {latest && latest.billAmount > settings.monthlyBudget ? (
              <span className="text-red-700 font-medium">Over budget</span>
            ) : (
              <span className="text-emerald-700 font-medium">Within budget</span>
            )}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-900 rounded-xl p-5 text-white">
          <div className="text-xs font-medium text-slate-300">
            Predicted {formatMonthLabel(regression.targetMonthKey)}
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <div className="text-2xl font-semibold font-mono tabular-nums">
              {formatCurrency(forecastBill, settings.currencySymbol)}
            </div>
            <span className="text-xs font-mono tabular-nums text-teal-300">
              {forecastKwh} Units
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-300">
            <span>{latestAiPrediction ? 'Gemini AI + Regression' : 'OLS Regression'}</span>
            <button
              type="button"
              onClick={() => onNavigate('predictor')}
              className="inline-flex items-center gap-1 text-teal-300 hover:text-teal-200 font-medium"
            >
              Details <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Consumption Trend</div>
          <div className="mt-2 flex items-center gap-2">
            {trendDir === 'increasing' ? (
              <TrendingUp className="w-5 h-5 text-amber-600 shrink-0" />
            ) : trendDir === 'decreasing' ? (
              <TrendingDown className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <Minus className="w-5 h-5 text-slate-500 shrink-0" />
            )}
            <span
              className={`text-xl font-semibold capitalize ${
                trendDir === 'increasing'
                  ? 'text-amber-700'
                  : trendDir === 'decreasing'
                    ? 'text-emerald-700'
                    : 'text-slate-900'
              }`}
            >
              {trendDir}
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500 font-mono tabular-nums">
            Slope {regression.slopePerMonth > 0 ? `+${regression.slopePerMonth}` : regression.slopePerMonth} Units/mo · R² {regression.rSquared}
          </div>
        </div>
      </div>

      {/* Easy-Access Shortcuts & Instant Unit-to-Bill Check */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Quick Actions</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Jump directly to common electricity tracking and prediction tools
            </p>
          </div>
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={onOpenAddReading}
              className="flex flex-col items-start gap-2 p-3.5 rounded-lg border border-slate-200 hover:border-slate-900 hover:bg-slate-50 transition-colors text-left"
            >
              <Plus className="w-4 h-4 text-slate-900" />
              <span className="text-xs font-semibold text-slate-900">Add Bill / Meter</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('predictor')}
              className="flex flex-col items-start gap-2 p-3.5 rounded-lg border border-slate-200 hover:border-teal-700 hover:bg-teal-50/40 transition-colors text-left"
            >
              <Sparkles className="w-4 h-4 text-teal-700" />
              <span className="text-xs font-semibold text-slate-900">AI Bill Predictor</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('estimator')}
              className="flex flex-col items-start gap-2 p-3.5 rounded-lg border border-slate-200 hover:border-slate-900 hover:bg-slate-50 transition-colors text-left"
            >
              <Calculator className="w-4 h-4 text-slate-900" />
              <span className="text-xs font-semibold text-slate-900">Appliance Load</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="flex flex-col items-start gap-2 p-3.5 rounded-lg border border-slate-200 hover:border-slate-900 hover:bg-slate-50 transition-colors text-left"
            >
              <History className="w-4 h-4 text-slate-900" />
              <span className="text-xs font-semibold text-slate-900">Past Bills</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Instant Unit-to-Bill Check</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Enter Units (kWh) to estimate charges immediately
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('estimator')}
              className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0"
            >
              Full Slabs →
            </button>
          </div>

          <div className="mt-4 flex items-center gap-4">
            <div className="w-36 shrink-0">
              <label htmlFor="quick-units-input" className="block text-[11px] text-slate-500 mb-1">
                Units (kWh)
              </label>
              <input
                id="quick-units-input"
                type="number"
                min={0}
                max={10000}
                value={quickUnits}
                onChange={(e) => setQuickUnits(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>

            <div className="flex-1 pl-4 border-l border-slate-100">
              <div className="text-[11px] text-slate-500">Estimated Total Bill</div>
              <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                {formatCurrency(quickBill.totalBill, settings.currencySymbol)}
              </div>
              <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                Avg {formatCurrency(quickBill.effectiveRate, settings.currencySymbol)}/unit (incl. fixed + {settings.taxPercent}% duty)
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Primary Interactive Graph */}
      <ConsumptionChart
        readings={sorted}
        regression={regression}
        settings={settings}
        aiPredictedKwh={latestAiPrediction?.predictedKwh}
        aiPredictedBill={latestAiPrediction?.predictedBill}
      />

      {/* Secondary Row: Monthly Comparison + Consumption Trends */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Monthly Comparison */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Monthly Comparison</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Compare any two recorded billing periods side-by-side
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                aria-label="Primary month to compare"
                value={monthA?.monthKey || ''}
                onChange={(e) => setCompareAKey(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-800"
              >
                {sorted.map((r) => (
                  <option key={r.monthKey} value={r.monthKey}>
                    {formatMonthLabel(r.monthKey)}
                  </option>
                ))}
              </select>
              <span className="text-xs text-slate-400">vs</span>
              <select
                aria-label="Baseline month to compare"
                value={monthB?.monthKey || ''}
                onChange={(e) => setCompareBKey(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-800"
              >
                {sorted.map((r) => (
                  <option key={r.monthKey} value={r.monthKey}>
                    {formatMonthLabel(r.monthKey)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {monthA && monthB ? (
            <div className="mt-5 space-y-5">
              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-slate-900">
                      {formatMonthLabel(monthA.monthKey)} ({monthA.season})
                    </span>
                    <span className="font-mono tabular-nums text-slate-900 font-medium">
                      {monthA.unitsKwh.toLocaleString('en-IN')} Units ·{' '}
                      {formatCurrency(monthA.billAmount, settings.currencySymbol)}
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-slate-900 rounded-full transition-all duration-200"
                      style={{ width: `${(monthA.unitsKwh / maxCompareUnits) * 100}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-slate-600">
                      {formatMonthLabel(monthB.monthKey)} ({monthB.season})
                    </span>
                    <span className="font-mono tabular-nums text-slate-600">
                      {monthB.unitsKwh.toLocaleString('en-IN')} Units ·{' '}
                      {formatCurrency(monthB.billAmount, settings.currencySymbol)}
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-teal-600 rounded-full transition-all duration-200"
                      style={{ width: `${(monthB.unitsKwh / maxCompareUnits) * 100}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4 pt-4 border-t border-slate-100">
                <div>
                  <div className="text-xs text-slate-500">Usage Variance</div>
                  <div
                    className={`mt-1 text-base font-semibold font-mono tabular-nums ${
                      comparisonUnitDelta > 0
                        ? 'text-amber-700'
                        : comparisonUnitDelta < 0
                          ? 'text-emerald-700'
                          : 'text-slate-900'
                    }`}
                  >
                    {comparisonUnitDelta > 0 ? `+${comparisonUnitDelta}` : comparisonUnitDelta} Units
                  </div>
                  <div className="text-xs text-slate-500 font-mono tabular-nums">
                    {comparisonPct > 0 ? `+${comparisonPct}%` : `${comparisonPct}%`} change
                  </div>
                </div>

                <div>
                  <div className="text-xs text-slate-500">Bill Difference</div>
                  <div
                    className={`mt-1 text-base font-semibold font-mono tabular-nums ${
                      comparisonBillDelta > 0
                        ? 'text-amber-700'
                        : comparisonBillDelta < 0
                          ? 'text-emerald-700'
                          : 'text-slate-900'
                    }`}
                  >
                    {comparisonBillDelta > 0
                      ? `+${formatCurrency(comparisonBillDelta, settings.currencySymbol)}`
                      : comparisonBillDelta < 0
                        ? `-${formatCurrency(Math.abs(comparisonBillDelta), settings.currencySymbol)}`
                        : formatCurrency(0, settings.currencySymbol)}
                  </div>
                  <div className="text-xs text-slate-500">Period delta</div>
                </div>

                <div>
                  <div className="text-xs text-slate-500">
                    Daily Avg ({formatMonthLabel(monthA.monthKey)})
                  </div>
                  <div className="mt-1 text-base font-semibold font-mono tabular-nums text-slate-900">
                    {(monthA.unitsKwh / 30).toFixed(1)} Units/d
                  </div>
                  <div className="text-xs text-slate-500 font-mono tabular-nums">
                    {monthA.unitsKwh > 0
                      ? `${formatCurrency(monthA.billAmount / monthA.unitsKwh, settings.currencySymbol)}/unit`
                      : '—'}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="py-10 text-sm text-slate-500">
              Add a second month to enable side-by-side comparison.
            </div>
          )}
        </div>

        {/* Consumption Trends & Anomaly Watch */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="pb-4 border-b border-slate-100">
              <h2 className="text-base font-semibold text-slate-900">Consumption Trends</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Rolling 3-month shift and seasonal peak detection
              </p>
            </div>

            <div className="mt-4 divide-y divide-slate-100">
              <div className="py-3 flex items-center justify-between">
                <span className="text-sm text-slate-600">Recent 3-Month Avg</span>
                <span className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                  {regression.threeMonthAvg} Units/mo
                </span>
              </div>
              <div className="py-3 flex items-center justify-between">
                <span className="text-sm text-slate-600">Prior 3-Month Avg</span>
                <span className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                  {regression.prevThreeMonthAvg} Units/mo
                </span>
              </div>
              <div className="py-3 flex items-center justify-between">
                <span className="text-sm text-slate-600">Rolling Period Shift</span>
                <span
                  className={`text-sm font-semibold font-mono tabular-nums ${
                    rollingDiffPct > 0
                      ? 'text-amber-700'
                      : rollingDiffPct < 0
                        ? 'text-emerald-700'
                        : 'text-slate-700'
                  }`}
                >
                  {rollingDiffPct > 0 ? `+${rollingDiffPct}%` : `${rollingDiffPct}%`}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between">
                <span className="text-sm text-slate-600">Per-Person Monthly Avg</span>
                <span className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                  {latest ? (latest.unitsKwh / Math.max(1, settings.householdSize)).toFixed(1) : '0'} Units
                </span>
              </div>
            </div>

            {regression.anomalyMonthKeys.length > 0 && (
              <div className="mt-4 p-3.5 bg-amber-50 border border-amber-200 rounded-lg">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                  High-Usage Months (&gt;25% above baseline)
                </div>
                <p className="mt-1 text-xs text-amber-800 leading-relaxed">
                  {regression.anomalyMonthKeys.map((k) => formatMonthLabel(k)).join(' · ')}
                </p>
              </div>
            )}
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between">
            <button
              type="button"
              onClick={() => onNavigate('estimator')}
              className="text-xs font-medium text-teal-700 hover:text-teal-800"
            >
              Simulate Appliance Load →
            </button>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              View Full History →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
