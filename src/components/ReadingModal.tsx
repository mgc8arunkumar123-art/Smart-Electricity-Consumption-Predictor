import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { ConsumptionReading, SeasonName, TariffSettings } from '../types/energy';
import { BLUEPRINT_CONSTRAINTS } from '../types/energy';
import { calculateSlabBill, inferSeason } from '../utils/energyMath';

interface ReadingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: Omit<ConsumptionReading, 'id'>, existingId?: string) => Promise<void>;
  settings: TariffSettings;
  editingReading?: ConsumptionReading | null;
  defaultNextMonthKey: string;
}

const SEASONS: SeasonName[] = ['Winter', 'Spring', 'Summer', 'Monsoon', 'Autumn'];

export function ReadingModal({
  isOpen,
  onClose,
  onSave,
  settings,
  editingReading,
  defaultNextMonthKey,
}: ReadingModalProps) {
  const [monthKey, setMonthKey] = useState(defaultNextMonthKey);
  const [entryMode, setEntryMode] = useState<'units' | 'meter'>('units');
  const [prevMeter, setPrevMeter] = useState('');
  const [currMeter, setCurrMeter] = useState('');
  const [unitsKwh, setUnitsKwh] = useState('350');
  const [billAmount, setBillAmount] = useState('');
  const [autoCalcBill, setAutoCalcBill] = useState(true);
  const [season, setSeason] = useState<SeasonName>('Winter');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    if (editingReading) {
      setMonthKey(editingReading.monthKey);
      setUnitsKwh(String(editingReading.unitsKwh));
      setBillAmount(String(editingReading.billAmount));
      setAutoCalcBill(false);
      setSeason(editingReading.season);
      setNotes(editingReading.notes || '');
      if (
        typeof editingReading.prevMeterReading === 'number' &&
        typeof editingReading.currMeterReading === 'number'
      ) {
        setEntryMode('meter');
        setPrevMeter(String(editingReading.prevMeterReading));
        setCurrMeter(String(editingReading.currMeterReading));
      } else {
        setEntryMode('units');
        setPrevMeter('');
        setCurrMeter('');
      }
    } else {
      setMonthKey(defaultNextMonthKey);
      const m = Number(defaultNextMonthKey.split('-')[1]) || 1;
      setSeason(inferSeason(m));
      setEntryMode('units');
      setPrevMeter('');
      setCurrMeter('');
      setUnitsKwh('360');
      setAutoCalcBill(true);
      setBillAmount(String(calculateSlabBill(360, settings).totalBill));
      setNotes('');
    }
  }, [isOpen, editingReading, defaultNextMonthKey, settings]);

  useEffect(() => {
    if (entryMode === 'meter') {
      const p = Number(prevMeter);
      const c = Number(currMeter);
      if (prevMeter !== '' && currMeter !== '' && !Number.isNaN(p) && !Number.isNaN(c) && c >= p) {
        const diff = Number((c - p).toFixed(1));
        setUnitsKwh(String(diff));
      }
    }
  }, [entryMode, prevMeter, currMeter]);

  useEffect(() => {
    if (autoCalcBill) {
      const u = Number(unitsKwh);
      if (!Number.isNaN(u) && u >= 0) {
        setBillAmount(String(calculateSlabBill(u, settings).totalBill));
      }
    }
  }, [unitsKwh, autoCalcBill, settings]);

  if (!isOpen) return null;

  const handleMonthChange = (val: string) => {
    setMonthKey(val);
    const m = Number(val.split('-')[1]);
    if (m >= 1 && m <= 12) {
      setSeason(inferSeason(m));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!BLUEPRINT_CONSTRAINTS.MONTH_KEY_REGEX.test(monthKey)) {
      setErrorMsg('Please select a valid month (YYYY-MM).');
      return;
    }

    const parsedUnits = Number(unitsKwh);
    const parsedBill = Number(billAmount);
    if (Number.isNaN(parsedUnits) || parsedUnits < 0 || parsedUnits > 100000) {
      setErrorMsg('Units consumed must be between 0 and 100,000 kWh.');
      return;
    }
    if (Number.isNaN(parsedBill) || parsedBill < 0 || parsedBill > 10000000) {
      setErrorMsg('Bill amount must be a valid non-negative number.');
      return;
    }

    if (entryMode === 'meter') {
      const p = Number(prevMeter);
      const c = Number(currMeter);
      if (Number.isNaN(p) || Number.isNaN(c) || c < p) {
        setErrorMsg('Current meter reading must be greater than or equal to previous meter reading.');
        return;
      }
    }

    const [yStr, mStr] = monthKey.split('-');
    const payload: Omit<ConsumptionReading, 'id'> = {
      monthKey,
      year: Number(yStr),
      month: Number(mStr),
      unitsKwh: Number(parsedUnits.toFixed(1)),
      billAmount: Number(parsedBill.toFixed(2)),
      season,
      notes: notes.trim().slice(0, BLUEPRINT_CONSTRAINTS.MAX_NOTES_LEN),
      ...(entryMode === 'meter' && prevMeter !== '' && currMeter !== ''
        ? {
            prevMeterReading: Number(prevMeter),
            currMeterReading: Number(currMeter),
          }
        : {}),
    };

    setSubmitting(true);
    try {
      await onSave(payload, editingReading?.id);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save reading.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reading-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden shadow-lg">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 id="reading-modal-title" className="text-base font-semibold text-slate-900">
            {editingReading ? 'Edit Monthly Reading' : 'Log Monthly Electricity Reading'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Billing Month
              </label>
              <input
                type="month"
                value={monthKey}
                onChange={(e) => handleMonthChange(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Season</label>
              <select
                value={season}
                onChange={(e) => setSeason(e.target.value as SeasonName)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              >
                {SEASONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-700">Input Method</span>
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
                <button
                  type="button"
                  onClick={() => setEntryMode('units')}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                    entryMode === 'units' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Direct Units (kWh)
                </button>
                <button
                  type="button"
                  onClick={() => setEntryMode('meter')}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                    entryMode === 'meter' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Meter Readings
                </button>
              </div>
            </div>

            {entryMode === 'meter' && (
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Previous Meter</label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={prevMeter}
                    onChange={(e) => setPrevMeter(e.target.value)}
                    placeholder="e.g. 14200"
                    required
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Current Meter</label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={currMeter}
                    onChange={(e) => setCurrMeter(e.target.value)}
                    placeholder="e.g. 14560"
                    required
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums focus:outline-none focus:border-teal-600"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Units Consumed (kWh)
                </label>
                <input
                  type="number"
                  min="0"
                  max="100000"
                  step="0.1"
                  value={unitsKwh}
                  readOnly={entryMode === 'meter'}
                  onChange={(e) => setUnitsKwh(e.target.value)}
                  required
                  className={`w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums focus:outline-none focus:border-teal-600 ${
                    entryMode === 'meter' ? 'bg-slate-50 text-slate-600' : 'bg-white'
                  }`}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-slate-700">
                    Bill Amount ({settings.currencySymbol})
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-500 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoCalcBill}
                      onChange={(e) => setAutoCalcBill(e.target.checked)}
                      className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                    />
                    Auto from slabs
                  </label>
                </div>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={billAmount}
                  onChange={(e) => {
                    setAutoCalcBill(false);
                    setBillAmount(e.target.value);
                  }}
                  required
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums focus:outline-none focus:border-teal-600"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Notes (optional)
            </label>
            <input
              type="text"
              maxLength={BLUEPRINT_CONSTRAINTS.MAX_NOTES_LEN}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Heavy AC usage during heatwave, guests visited"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors"
            >
              {submitting ? 'Saving...' : editingReading ? 'Update Reading' : 'Save Reading'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
