import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { CurrencySymbol, TariffSettings, TariffSlab } from '../types/energy';
import { BLUEPRINT_CONSTRAINTS } from '../types/energy';
import { INDIAN_TARIFF_PRESETS } from '../utils/energyMath';

interface SettingsViewProps {
  settings: TariffSettings;
  onSaveSettings: (next: TariffSettings) => Promise<void>;
  onResetSampleData?: () => Promise<void>;
}

const CURRENCIES: Array<{ symbol: CurrencySymbol; label: string }> = [
  { symbol: '₹', label: '₹ (INR — Indian Rupee)' },
  { symbol: '$', label: '$ (USD)' },
  { symbol: '€', label: '€ (EUR)' },
  { symbol: '£', label: '£ (GBP)' },
];

export function SettingsView({ settings, onSaveSettings, onResetSampleData }: SettingsViewProps) {
  const [draft, setDraft] = useState<TariffSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const handleLoadPreset = (presetId: string) => {
    const preset = INDIAN_TARIFF_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSavedNotice('');
    setDraft((prev) => ({
      ...prev,
      currencySymbol: '₹',
      fixedCharge: preset.fixedCharge,
      taxPercent: preset.taxPercent,
      tariffSlabs: preset.slabs.map((s) => ({ ...s })),
    }));
  };

  const handleSlabChange = (index: number, field: 'upToUnits' | 'ratePerUnit', raw: string) => {
    setDraft((prev) => {
      const nextSlabs = prev.tariffSlabs.map((slab, i) => {
        if (i !== index) return slab;
        if (field === 'upToUnits') {
          return { ...slab, upToUnits: raw === '' ? null : Math.max(1, Math.round(Number(raw) || 1)) };
        }
        return { ...slab, ratePerUnit: Math.max(0, Number(raw) || 0) };
      });
      return { ...prev, tariffSlabs: nextSlabs };
    });
  };

  const handleAddSlab = () => {
    if (draft.tariffSlabs.length >= BLUEPRINT_CONSTRAINTS.MAX_SLABS) return;
    setDraft((prev) => {
      const copy: TariffSlab[] = [...prev.tariffSlabs];
      const last = copy[copy.length - 1];
      if (last && last.upToUnits === null) {
        copy[copy.length - 1] = { ...last, upToUnits: 500 };
      }
      copy.push({ upToUnits: null, ratePerUnit: 8.5 });
      return { ...prev, tariffSlabs: copy };
    });
  };

  const handleRemoveSlab = (index: number) => {
    if (draft.tariffSlabs.length <= 1) return;
    setDraft((prev) => ({
      ...prev,
      tariffSlabs: prev.tariffSlabs.filter((_, i) => i !== index),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedNotice('');
    setSaving(true);
    try {
      await onSaveSettings(draft);
      setSavedNotice('Tariff and household settings saved.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-3xl space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="pb-4 border-b border-slate-100">
          <h2 className="text-base font-semibold text-slate-900">
            Load Indian State Electricity Board (DISCOM) Preset
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Apply domestic slab rates for your state in one click, then customize and save below
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {INDIAN_TARIFF_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleLoadPreset(preset.id)}
              className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              {preset.name}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="pb-4 border-b border-slate-100">
          <h2 className="text-base font-semibold text-slate-900">Household & Billing Profile</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure currency, monthly budget target, fixed meter charge, and electricity duty
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Currency</label>
            <select
              value={draft.currencySymbol}
              onChange={(e) =>
                setDraft((p) => ({ ...p, currencySymbol: e.target.value as CurrencySymbol }))
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              {CURRENCIES.map((c) => (
                <option key={c.symbol} value={c.symbol}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Monthly Budget ({draft.currencySymbol})
            </label>
            <input
              type="number"
              min={0}
              step="50"
              value={draft.monthlyBudget}
              onChange={(e) =>
                setDraft((p) => ({ ...p, monthlyBudget: Math.max(0, Number(e.target.value) || 0) }))
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Household Members
            </label>
            <input
              type="number"
              min={1}
              max={50}
              value={draft.householdSize}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  householdSize: Math.max(1, Math.min(50, Math.round(Number(e.target.value) || 1))),
                }))
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Fixed / Meter Charge ({draft.currencySymbol})
            </label>
            <input
              type="number"
              min={0}
              step="5"
              value={draft.fixedCharge}
              onChange={(e) =>
                setDraft((p) => ({ ...p, fixedCharge: Math.max(0, Number(e.target.value) || 0) }))
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Electricity Duty / Tax (%)
            </label>
            <input
              type="number"
              min={0}
              max={50}
              step="0.5"
              value={draft.taxPercent}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  taxPercent: Math.max(0, Math.min(50, Number(e.target.value) || 0)),
                }))
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
            />
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Progressive Tariff Slabs</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Leave &quot;Up to Units&quot; blank on the final slab for unlimited upper-tier usage
            </p>
          </div>
          <button
            type="button"
            disabled={draft.tariffSlabs.length >= BLUEPRINT_CONSTRAINTS.MAX_SLABS}
            onClick={handleAddSlab}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Slab
          </button>
        </div>

        <div className="space-y-3">
          {draft.tariffSlabs.map((slab, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-3 items-end">
              <div className="col-span-5">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Up to Units (kWh)
                </label>
                <input
                  type="number"
                  min={1}
                  placeholder="Unlimited"
                  value={slab.upToUnits ?? ''}
                  onChange={(e) => handleSlabChange(idx, 'upToUnits', e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
                />
              </div>
              <div className="col-span-5">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Rate per Unit ({draft.currencySymbol})
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.05"
                  required
                  value={slab.ratePerUnit}
                  onChange={(e) => handleSlabChange(idx, 'ratePerUnit', e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
                />
              </div>
              <div className="col-span-2 flex justify-end">
                <button
                  type="button"
                  disabled={draft.tariffSlabs.length <= 1}
                  onClick={() => handleRemoveSlab(idx)}
                  aria-label="Remove slab"
                  className="p-2 text-slate-400 hover:text-red-600 disabled:opacity-30 rounded-lg transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
          <div className="text-xs text-emerald-700 font-medium">{savedNotice}</div>
          <div className="flex items-center gap-3">
            {onResetSampleData && (
              <button
                type="button"
                onClick={async () => {
                  await onResetSampleData();
                  setSavedNotice('Sample Indian dataset restored.');
                }}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Reset Sample Data
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
