import { useMemo, useState } from 'react';
import { Download, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import type { ConsumptionReading, SeasonName, TariffSettings } from '../types/energy';
import { formatCurrency, formatMonthLabel } from '../utils/energyMath';

interface HistoryViewProps {
  readings: ConsumptionReading[];
  settings: TariffSettings;
  onAddReading: () => void;
  onEditReading: (reading: ConsumptionReading) => void;
  onDeleteReading: (id: string) => Promise<void>;
  onLoadSampleData?: () => Promise<void>;
  isSignedIn: boolean;
}

const SEASON_FILTERS: Array<'All' | SeasonName> = [
  'All',
  'Winter',
  'Spring',
  'Summer',
  'Monsoon',
  'Autumn',
];

export function HistoryView({
  readings,
  settings,
  onAddReading,
  onEditReading,
  onDeleteReading,
  onLoadSampleData,
  isSignedIn,
}: HistoryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [seasonFilter, setSeasonFilter] = useState<'All' | SeasonName>('All');
  const [seeding, setSeeding] = useState(false);

  const chronological = useMemo(
    () => [...readings].sort((a, b) => a.monthKey.localeCompare(b.monthKey)),
    [readings]
  );

  const momMap = useMemo(() => {
    const map = new Map<string, number | null>();
    chronological.forEach((r, idx) => {
      if (idx === 0 || chronological[idx - 1].unitsKwh <= 0) {
        map.set(r.id, null);
      } else {
        const prev = chronological[idx - 1].unitsKwh;
        map.set(r.id, Number((((r.unitsKwh - prev) / prev) * 100).toFixed(1)));
      }
    });
    return map;
  }, [chronological]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...chronological]
      .reverse()
      .filter((r) => {
        if (seasonFilter !== 'All' && r.season !== seasonFilter) return false;
        if (!q) return true;
        return (
          formatMonthLabel(r.monthKey).toLowerCase().includes(q) ||
          r.monthKey.includes(q) ||
          r.season.toLowerCase().includes(q) ||
          r.notes.toLowerCase().includes(q)
        );
      });
  }, [chronological, searchQuery, seasonFilter]);

  const handleExportCsv = () => {
    const headers = ['Month', 'Season', 'Units (kWh)', 'Bill Amount', 'Prev Meter', 'Curr Meter', 'Notes'];
    const rows = chronological.map((r) => [
      r.monthKey,
      r.season,
      r.unitsKwh,
      r.billAmount.toFixed(2),
      r.prevMeterReading ?? '',
      r.currMeterReading ?? '',
      `"${(r.notes || '').replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'voltsense_consumption_history.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="p-6 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Consumption History Ledger
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {readings.length} recorded billing months · Tracked in Units (kWh) and {settings.currencySymbol}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isSignedIn && readings.length === 0 && onLoadSampleData && (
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
              className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {seeding ? 'Loading...' : 'Load Sample Dataset'}
            </button>
          )}
          <button
            type="button"
            disabled={chronological.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={onAddReading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Log Reading
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="px-6 py-3.5 bg-slate-50/60 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {SEASON_FILTERS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSeasonFilter(s)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                seasonFilter === s
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search month or notes..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-10 text-center">
          <p className="text-sm text-slate-600">
            {readings.length === 0
              ? 'No readings logged yet.'
              : 'No readings match your current filter.'}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50">
                <th className="py-2.5 px-6">Month</th>
                <th className="py-2.5 px-4">Season</th>
                <th className="py-2.5 px-4 text-right">Units (kWh)</th>
                <th className="py-2.5 px-4 text-right">MoM Change</th>
                <th className="py-2.5 px-4 text-right">Bill Amount</th>
                <th className="py-2.5 px-4">Notes</th>
                <th className="py-2.5 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((r) => {
                const mom = momMap.get(r.id) ?? null;
                return (
                  <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-6 font-medium text-slate-900 whitespace-nowrap">
                      {formatMonthLabel(r.monthKey)}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {r.season}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                      {r.unitsKwh.toLocaleString('en-IN')}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono tabular-nums text-xs ${
                        mom === null
                          ? 'text-slate-400'
                          : mom > 0
                            ? 'text-amber-700'
                            : mom < 0
                              ? 'text-emerald-700'
                              : 'text-slate-500'
                      }`}
                    >
                      {mom === null ? '—' : `${mom > 0 ? `+${mom}` : mom}%`}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                      {formatCurrency(r.billAmount, settings.currencySymbol)}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-500 max-w-xs truncate">
                      {r.notes || '—'}
                    </td>
                    <td className="py-2.5 px-6 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onEditReading(r)}
                        aria-label={`Edit ${formatMonthLabel(r.monthKey)}`}
                        className="p-1.5 text-slate-400 hover:text-slate-800 rounded transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteReading(r.id)}
                        aria-label={`Delete ${formatMonthLabel(r.monthKey)}`}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded transition-colors ml-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
