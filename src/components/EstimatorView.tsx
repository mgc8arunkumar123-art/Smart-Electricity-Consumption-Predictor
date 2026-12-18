import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { ApplianceCategory, ApplianceItem, TariffSettings } from '../types/energy';
import { BLUEPRINT_CONSTRAINTS } from '../types/energy';
import {
  calculateApplianceMonthlyKwh,
  calculateSlabBill,
  formatCurrency,
  INDIAN_TARIFF_PRESETS,
} from '../utils/energyMath';

interface EstimatorViewProps {
  settings: TariffSettings;
  appliances: ApplianceItem[];
  onAddAppliance: (item: Omit<ApplianceItem, 'id'>) => Promise<void>;
  onDeleteAppliance: (id: string) => Promise<void>;
  onSaveSettings?: (next: TariffSettings) => Promise<void>;
}

const CATEGORIES: ApplianceCategory[] = [
  'Cooling & Heating',
  'Kitchen',
  'Laundry',
  'Computing',
  'Lighting',
  'EV & Other',
];

const QUICK_APPLIANCES: Array<Omit<ApplianceItem, 'id'>> = [
  { name: '1.5T Split AC', category: 'Cooling & Heating', wattage: 1450, hoursPerDay: 5, quantity: 1 },
  { name: 'Water Geyser (15L)', category: 'Cooling & Heating', wattage: 2000, hoursPerDay: 1, quantity: 1 },
  { name: 'Ceiling Fan', category: 'Cooling & Heating', wattage: 75, hoursPerDay: 10, quantity: 1 },
  { name: 'Induction Stove', category: 'Kitchen', wattage: 1800, hoursPerDay: 1, quantity: 1 },
  { name: 'Washing Machine', category: 'Laundry', wattage: 500, hoursPerDay: 1, quantity: 1 },
];

export function EstimatorView({
  settings,
  appliances,
  onAddAppliance,
  onDeleteAppliance,
  onSaveSettings,
}: EstimatorViewProps) {
  const [simUnits, setSimUnits] = useState(320);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ApplianceCategory>('Cooling & Heating');
  const [wattage, setWattage] = useState('1450');
  const [hoursPerDay, setHoursPerDay] = useState('4');
  const [quantity, setQuantity] = useState('1');
  const [adding, setAdding] = useState(false);

  const slabBreakdown = useMemo(() => calculateSlabBill(simUnits, settings), [simUnits, settings]);

  const applianceTotals = useMemo(() => {
    const items = appliances
      .map((a) => ({
        ...a,
        monthlyKwh: calculateApplianceMonthlyKwh(a),
      }))
      .sort((a, b) => b.monthlyKwh - a.monthlyKwh);
    const totalKwh = Number(items.reduce((sum, a) => sum + a.monthlyKwh, 0).toFixed(1));
    const estimatedBill = calculateSlabBill(totalKwh, settings);
    return { items, totalKwh, estimatedBill };
  }, [appliances, settings]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setAdding(true);
    try {
      await onAddAppliance({
        name: name.trim().slice(0, BLUEPRINT_CONSTRAINTS.MAX_APPLIANCE_NAME_LEN),
        category,
        wattage: Math.max(1, Number(wattage) || 100),
        hoursPerDay: Math.min(24, Math.max(0, Number(hoursPerDay) || 1)),
        quantity: Math.max(1, Math.round(Number(quantity) || 1)),
      });
      setName('');
    } finally {
      setAdding(false);
    }
  };

  const handleApplyPreset = async (presetId: string) => {
    if (!onSaveSettings) return;
    const found = INDIAN_TARIFF_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    await onSaveSettings({
      ...settings,
      currencySymbol: '₹',
      fixedCharge: found.fixedCharge,
      taxPercent: found.taxPercent,
      tariffSlabs: found.slabs,
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Bill Estimation Calculator */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="pb-4 border-b border-slate-100">
          <h2 className="text-base font-semibold text-slate-900">Instant Bill Estimator</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Calculate exact progressive slab charges for any Units (kWh) consumption
          </p>
        </div>

        {onSaveSettings && (
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1.5">
              Quick Indian Electricity Board Tariff
            </label>
            <div className="flex flex-wrap gap-1.5">
              {INDIAN_TARIFF_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleApplyPreset(p.id)}
                  className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
                >
                  {p.name.split(' (')[0]}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <div className="flex items-center justify-between mb-2">
            <label htmlFor="sim-kwh-input" className="text-xs font-medium text-slate-700">
              Estimated Consumption (Units / kWh)
            </label>
            <input
              id="sim-kwh-input"
              type="number"
              min={0}
              max={5000}
              value={simUnits}
              onChange={(e) => setSimUnits(Math.max(0, Number(e.target.value) || 0))}
              className="w-28 px-2.5 py-1 text-right text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
            />
          </div>
          <input
            type="range"
            min={0}
            max={1200}
            step={10}
            value={Math.min(1200, simUnits)}
            onChange={(e) => setSimUnits(Number(e.target.value))}
            className="w-full accent-teal-700 cursor-pointer"
          />
          <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-400 mt-1">
            <span>0 Units</span>
            <span>400 Units</span>
            <span>800 Units</span>
            <span>1200 Units</span>
          </div>
        </div>

        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-500">Estimated Monthly Bill</div>
            <div className="text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-0.5">
              {formatCurrency(slabBreakdown.totalBill, settings.currencySymbol)}
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-slate-500">Avg Cost / Unit</div>
            <div className="text-sm font-semibold text-teal-700 font-mono tabular-nums mt-0.5">
              {formatCurrency(slabBreakdown.effectiveRate, settings.currencySymbol)} / Unit
            </div>
          </div>
        </div>

        <div>
          <h3 className="text-xs font-semibold text-slate-700 mb-2">Slab-by-Slab Breakdown</h3>
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <th className="py-2 px-3">Slab Band</th>
                  <th className="py-2 px-3 text-right">Units</th>
                  <th className="py-2 px-3 text-right">Rate</th>
                  <th className="py-2 px-3 text-right">Charge</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {slabBreakdown.slabs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-3 px-3 text-center text-slate-400 font-sans">
                      0 units consumed
                    </td>
                  </tr>
                ) : (
                  slabBreakdown.slabs.map((row) => (
                    <tr key={row.label}>
                      <td className="py-2 px-3 font-sans text-slate-700">{row.label}</td>
                      <td className="py-2 px-3 text-right text-slate-700">{row.unitsInSlab}</td>
                      <td className="py-2 px-3 text-right text-slate-500">
                        {formatCurrency(row.ratePerUnit, settings.currencySymbol)}
                      </td>
                      <td className="py-2 px-3 text-right font-medium text-slate-900">
                        {formatCurrency(row.amount, settings.currencySymbol)}
                      </td>
                    </tr>
                  ))
                )}
                <tr className="bg-slate-50/70">
                  <td colSpan={3} className="py-2 px-3 font-sans text-slate-600">
                    Fixed Meter Charge
                  </td>
                  <td className="py-2 px-3 text-right text-slate-900">
                    {formatCurrency(slabBreakdown.fixedCharge, settings.currencySymbol)}
                  </td>
                </tr>
                <tr className="bg-slate-50/70">
                  <td colSpan={3} className="py-2 px-3 font-sans text-slate-600">
                    Electricity Duty ({settings.taxPercent}%)
                  </td>
                  <td className="py-2 px-3 text-right text-slate-900">
                    {formatCurrency(slabBreakdown.taxAmount, settings.currencySymbol)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Right: Household Appliance Load Simulator */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Appliance Load Breakdown
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Estimate monthly Units (kWh) from your household appliances
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSimUnits(Math.round(applianceTotals.totalKwh))}
            className="px-3 py-1.5 text-xs font-medium text-teal-700 bg-teal-50 hover:bg-teal-100 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            Sync {Math.round(applianceTotals.totalKwh)} Units to Calculator
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
            <div className="text-xs text-slate-500">Appliance Load Total</div>
            <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
              {applianceTotals.totalKwh} Units
            </div>
          </div>
          <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
            <div className="text-xs text-slate-500">Simulated Bill</div>
            <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
              {formatCurrency(applianceTotals.estimatedBill.totalBill, settings.currencySymbol)}
            </div>
          </div>
          <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 col-span-2 sm:col-span-1">
            <div className="text-xs text-slate-500">Top Consumer</div>
            <div className="mt-1 text-sm font-semibold text-slate-900 truncate">
              {applianceTotals.items[0]?.name ?? 'None'}
            </div>
          </div>
        </div>

        {/* One-Click Common Indian Appliances */}
        <div>
          <div className="text-[11px] font-medium text-slate-600 mb-2">
            One-Click Add Common Appliances
          </div>
          <div className="flex flex-wrap gap-2">
            {QUICK_APPLIANCES.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => onAddAppliance(preset)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-3 h-3" />
                {preset.name} ({preset.wattage}W)
              </button>
            ))}
          </div>
        </div>

        {/* Add Appliance Form */}
        <form onSubmit={handleAdd} className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-end">
          <div className="col-span-2 sm:col-span-4">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Appliance Name
            </label>
            <input
              type="text"
              required
              maxLength={BLUEPRINT_CONSTRAINTS.MAX_APPLIANCE_NAME_LEN}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Room Cooler"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
            />
          </div>
          <div className="col-span-2 sm:col-span-3">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ApplianceCategory)}
              className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="col-span-1 sm:col-span-2">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Watts</label>
            <input
              type="number"
              min={1}
              max={50000}
              required
              value={wattage}
              onChange={(e) => setWattage(e.target.value)}
              className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg font-mono tabular-nums"
            />
          </div>
          <div className="col-span-1 sm:col-span-1">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Hrs/d</label>
            <input
              type="number"
              min={0}
              max={24}
              step="0.5"
              required
              value={hoursPerDay}
              onChange={(e) => setHoursPerDay(e.target.value)}
              className="w-full px-2 py-2 text-xs border border-slate-200 rounded-lg font-mono tabular-nums"
            />
          </div>
          <div className="col-span-1 sm:col-span-1">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Qty</label>
            <input
              type="number"
              min={1}
              max={50}
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-full px-2 py-2 text-xs border border-slate-200 rounded-lg font-mono tabular-nums"
            />
          </div>
          <div className="col-span-1 sm:col-span-1">
            <button
              type="submit"
              disabled={adding}
              aria-label="Add appliance"
              className="w-full h-[34px] inline-flex items-center justify-center bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </form>

        {/* Ranked Appliance List */}
        <div className="divide-y divide-slate-100 border-t border-slate-100">
          {applianceTotals.items.length === 0 ? (
            <div className="py-6 text-center text-sm text-slate-500">
              Add household appliances above to compute per-device electricity share.
            </div>
          ) : (
            applianceTotals.items.map((item) => {
              const sharePct =
                applianceTotals.totalKwh > 0
                  ? Math.round((item.monthlyKwh / applianceTotals.totalKwh) * 100)
                  : 0;
              return (
                <div key={item.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-900 truncate">
                        {item.name} {item.quantity > 1 ? `×${item.quantity}` : ''}
                      </span>
                      <span className="font-mono tabular-nums text-slate-900 font-medium shrink-0 ml-2">
                        {item.monthlyKwh} Units/mo ({sharePct}%)
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-3">
                      <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-teal-600 rounded-full"
                          style={{ width: `${sharePct}%` }}
                        />
                      </div>
                      <span className="text-[11px] text-slate-500 font-mono tabular-nums shrink-0">
                        {item.wattage}W · {item.hoursPerDay}h/d · {item.category}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteAppliance(item.id)}
                    aria-label={`Remove ${item.name}`}
                    className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg transition-colors shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
