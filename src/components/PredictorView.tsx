import React, { useState } from 'react';
import { Send, Sparkles, TrendingDown, TrendingUp, Minus } from 'lucide-react';
import type {
  ApplianceItem,
  ConsumptionReading,
  EnergyPrediction,
  RegressionAnalysis,
  TariffSettings,
} from '../types/energy';
import { calculateSlabBill, formatCurrency, formatMonthLabel } from '../utils/energyMath';

interface PredictorViewProps {
  readings: ConsumptionReading[];
  appliances: ApplianceItem[];
  settings: TariffSettings;
  regression: RegressionAnalysis;
  predictions: EnergyPrediction[];
  onSavePrediction: (pred: Omit<EnergyPrediction, 'id'>) => Promise<void>;
}

const QUICK_QUESTIONS = [
  'How much money do I save by setting AC to 24°C and cutting 2 hrs/day?',
  'Which unit slab is increasing my monthly bill the most?',
  'How can I stay below 300 units next month?',
];

export function PredictorView({
  readings,
  appliances,
  settings,
  regression,
  predictions,
  onSavePrediction,
}: PredictorViewProps) {
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [activeAiResult, setActiveAiResult] = useState<EnergyPrediction | null>(
    predictions[0] ?? null
  );

  const [question, setQuestion] = useState('');
  const [coachLoading, setCoachLoading] = useState(false);
  const [coachError, setCoachError] = useState('');
  const [coachHistory, setCoachHistory] = useState<Array<{ q: string; a: string }>>([]);

  const handleRunAiPrediction = async () => {
    setAiError('');
    if (readings.length < 2) {
      setAiError('Please log at least 2 monthly readings before running AI bill prediction.');
      return;
    }

    setAiLoading(true);
    try {
      const response = await fetch('/api/energy/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          readings,
          appliances,
          settings,
          regressionBaseline: regression,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'AI forecast request failed.');
      }

      const aiPred = data.prediction;
      const predictedKwh = Math.max(0, Math.round(Number(aiPred.predictedKwh) || regression.predictedKwh));
      const predictedBill = calculateSlabBill(predictedKwh, settings).totalBill;

      const fullPrediction: Omit<EnergyPrediction, 'id'> = {
        targetMonthKey: regression.targetMonthKey,
        predictedKwh,
        predictedBill,
        trendDirection: aiPred.trendDirection || regression.trendDirection,
        confidenceLowKwh: Math.max(0, Math.round(Number(aiPred.confidenceLowKwh) || regression.confidenceLowKwh)),
        confidenceHighKwh: Math.max(0, Math.round(Number(aiPred.confidenceHighKwh) || regression.confidenceHighKwh)),
        primaryDriver: aiPred.primaryDriver,
        summary: String(aiPred.summary || 'AI forecast completed.'),
        recommendations: Array.isArray(aiPred.recommendations)
          ? aiPred.recommendations.slice(0, 5).map(String)
          : ['Set AC thermostat to 24°C and turn off geyser after heating.'],
        modelSource: 'gemini-ai',
        createdAtIso: new Date().toISOString(),
      };

      await onSavePrediction(fullPrediction);
      setActiveAiResult({ ...fullPrediction, id: `local_${Date.now()}` });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate AI forecast.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleAskCoach = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed) return;
    setCoachError('');
    setCoachLoading(true);
    try {
      const response = await fetch('/api/energy/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          readings,
          appliances,
          settings,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Advisor request failed.');
      }
      setCoachHistory((prev) => [{ q: trimmed, a: data.answer }, ...prev]);
      setQuestion('');
    } catch (err) {
      setCoachError(err instanceof Error ? err.message : 'Unable to reach Energy Advisor.');
    } finally {
      setCoachLoading(false);
    }
  };

  const handleCoachSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleAskCoach(question);
  };

  const displayForecast = activeAiResult ?? predictions[0] ?? null;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Statistical Regression & Next Month Forecast */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-slate-900 text-white rounded-xl p-6 border border-slate-900">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-300">
                Target Billing Period · {formatMonthLabel(regression.targetMonthKey)}
              </span>
              <span className="text-xs font-mono text-teal-300">
                {displayForecast ? 'AI + Regression' : 'OLS Baseline'}
              </span>
            </div>

            <div className="mt-4 flex items-baseline gap-3">
              <div className="text-4xl font-semibold font-mono tabular-nums">
                {formatCurrency(
                  displayForecast?.predictedBill ?? regression.predictedBill,
                  settings.currencySymbol
                )}
              </div>
              <div className="text-sm text-slate-300 font-mono tabular-nums">
                ~{displayForecast?.predictedKwh ?? regression.predictedKwh} Units
              </div>
            </div>

            <div className="mt-3 text-xs text-slate-300 font-mono tabular-nums">
              Expected range: {displayForecast?.confidenceLowKwh ?? regression.confidenceLowKwh}–
              {displayForecast?.confidenceHighKwh ?? regression.confidenceHighKwh} Units
            </div>

            <div className="mt-6 pt-5 border-t border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs">
                {(displayForecast?.trendDirection ?? regression.trendDirection) === 'increasing' ? (
                  <>
                    <TrendingUp className="w-4 h-4 text-amber-400" />
                    <span className="text-amber-300 font-medium">Upward Trend</span>
                  </>
                ) : (displayForecast?.trendDirection ?? regression.trendDirection) === 'decreasing' ? (
                  <>
                    <TrendingDown className="w-4 h-4 text-emerald-400" />
                    <span className="text-emerald-300 font-medium">Downward Trend</span>
                  </>
                ) : (
                  <>
                    <Minus className="w-4 h-4 text-slate-400" />
                    <span className="text-slate-300 font-medium">Stable Usage</span>
                  </>
                )}
              </div>

              <button
                type="button"
                disabled={aiLoading || readings.length < 2}
                onClick={handleRunAiPrediction}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-900 bg-teal-400 hover:bg-teal-300 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {aiLoading ? 'Analyzing...' : 'Generate AI Forecast'}
              </button>
            </div>

            {aiError && (
              <div className="mt-4 p-3 bg-red-950/60 border border-red-700/60 rounded-lg text-xs text-red-200">
                {aiError}
              </div>
            )}
          </div>

          {/* Transparent Regression Breakdown (Great for Viva / Explanation) */}
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="text-base font-semibold text-slate-900">
              Linear Regression Model Details
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Transparent statistical baseline computed directly from your {readings.length} logged months
            </p>

            <div className="mt-4 divide-y divide-slate-100 text-sm">
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-600">Regression Equation</span>
                <span className="font-mono tabular-nums text-xs text-slate-900">
                  y = {regression.slopePerMonth}x + {regression.intercept}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-600">Monthly Slope</span>
                <span className="font-mono tabular-nums text-slate-900 font-medium">
                  {regression.slopePerMonth > 0 ? `+${regression.slopePerMonth}` : regression.slopePerMonth} Units/mo
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-600">Goodness of Fit (R²)</span>
                <span className="font-mono tabular-nums text-slate-900 font-medium">
                  {regression.rSquared}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-600">OLS Baseline Estimate</span>
                <span className="font-mono tabular-nums text-slate-900 font-medium">
                  {regression.predictedKwh} Units (
                  {formatCurrency(regression.predictedBill, settings.currencySymbol)})
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: AI Insights & Energy Coach */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="pb-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  AI Consumption Analysis & Savings Plan
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pattern diagnosis and tailored recommendations from your history and appliances
                </p>
              </div>
            </div>

            {aiLoading ? (
              <div className="py-8 space-y-3 animate-pulse">
                <div className="h-4 bg-slate-100 rounded w-3/4" />
                <div className="h-4 bg-slate-100 rounded w-full" />
                <div className="h-4 bg-slate-100 rounded w-5/6" />
              </div>
            ) : displayForecast ? (
              <div className="mt-5 space-y-5">
                {displayForecast.primaryDriver && (
                  <div className="p-3.5 bg-teal-50/70 border border-teal-200 rounded-lg text-xs text-teal-900">
                    <span className="font-semibold">Primary Driver:</span>{' '}
                    {displayForecast.primaryDriver}
                  </div>
                )}

                <p className="text-sm text-slate-700 leading-relaxed">{displayForecast.summary}</p>

                <div>
                  <h3 className="text-xs font-semibold text-slate-900 mb-3">
                    Recommended Actions to Lower Next Month&apos;s Bill
                  </h3>
                  <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {displayForecast.recommendations.map((rec, idx) => (
                      <li key={idx} className="px-4 py-3 text-sm text-slate-700 flex items-start gap-3">
                        <span className="font-mono text-xs text-teal-700 font-semibold mt-0.5">
                          0{idx + 1}.
                        </span>
                        <span>{rec}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : (
              <div className="py-8 text-sm text-slate-600">
                Click <span className="font-medium text-slate-900">Generate AI Forecast</span> to
                run Gemini analysis on your consumption history, seasonal trend, and active
                appliances.
              </div>
            )}
          </div>

          {/* Interactive AI Energy Advisor */}
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="text-base font-semibold text-slate-900">AI Energy Advisor</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Ask What-If scenarios or questions grounded in your tariff slabs and usage logs
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              {QUICK_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={coachLoading}
                  onClick={() => handleAskCoach(q)}
                  className="text-left px-3 py-1.5 text-xs text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>

            <form onSubmit={handleCoachSubmit} className="mt-4 flex gap-2">
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask e.g. What if I upgrade my AC or cut standby power?"
                className="flex-1 px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
              <button
                type="submit"
                disabled={coachLoading || !question.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Send className="w-4 h-4" />
                {coachLoading ? 'Thinking...' : 'Ask'}
              </button>
            </form>

            {coachError && (
              <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                {coachError}
              </div>
            )}

            {coachHistory.length > 0 && (
              <div className="mt-5 divide-y divide-slate-100 border-t border-slate-100">
                {coachHistory.map((item, idx) => (
                  <div key={idx} className="py-4 space-y-2">
                    <div className="text-xs font-semibold text-slate-900">Q: {item.q}</div>
                    <div className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                      {item.a}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Saved Forecast History */}
      {predictions.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">Saved Forecast Log</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50">
                  <th className="py-2.5 px-6">Target Month</th>
                  <th className="py-2.5 px-4 text-right">Predicted Units</th>
                  <th className="py-2.5 px-4 text-right">Predicted Bill</th>
                  <th className="py-2.5 px-4">Trend</th>
                  <th className="py-2.5 px-6">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {predictions.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-6 font-medium text-slate-900 whitespace-nowrap">
                      {formatMonthLabel(p.targetMonthKey)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                      {p.predictedKwh} Units
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                      {formatCurrency(p.predictedBill, settings.currencySymbol)}
                    </td>
                    <td className="py-3 px-4 capitalize text-slate-700">{p.trendDirection}</td>
                    <td className="py-3 px-6 text-slate-600 text-xs max-w-md truncate">
                      {p.summary}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
