import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Calculator,
  History,
  LayoutDashboard,
  Menu,
  Plus,
  Settings,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { EstimatorView } from './components/EstimatorView';
import { HistoryView } from './components/HistoryView';
import { OverviewView } from './components/OverviewView';
import { PredictorView } from './components/PredictorView';
import { ReadingModal } from './components/ReadingModal';
import { SettingsView } from './components/SettingsView';
import type {
  ApplianceItem,
  ConsumptionReading,
  EnergyPrediction,
  TariffSettings,
} from './types/energy';
import {
  computeRegressionForecast,
  formatCurrency,
  getDefaultTariffSettings,
  getSampleAppliances,
  getSampleReadings,
} from './utils/energyMath';

type NavTab = 'overview' | 'predictor' | 'estimator' | 'history' | 'settings';

const STORAGE_KEYS = {
  SETTINGS: 'voltsense_settings_v1',
  READINGS: 'voltsense_readings_v1',
  APPLIANCES: 'voltsense_appliances_v1',
  PREDICTIONS: 'voltsense_predictions_v1',
} as const;

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'predictor', label: 'Bill Predictor', icon: Sparkles },
  { id: 'estimator', label: 'Bill Estimator', icon: Calculator },
  { id: 'history', label: 'History & Logs', icon: History },
  { id: 'settings', label: 'Tariff Settings', icon: Settings },
];

function readLocalJson<T>(key: string, fallback: () => T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback();
    return JSON.parse(raw) as T;
  } catch {
    return fallback();
  }
}

function VoltSenseApp() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [settings, setSettings] = useState<TariffSettings>(() =>
    readLocalJson(STORAGE_KEYS.SETTINGS, getDefaultTariffSettings)
  );
  const [readings, setReadings] = useState<ConsumptionReading[]>(() =>
    readLocalJson(STORAGE_KEYS.READINGS, () =>
      getSampleReadings(readLocalJson(STORAGE_KEYS.SETTINGS, getDefaultTariffSettings))
    )
  );
  const [appliances, setAppliances] = useState<ApplianceItem[]>(() =>
    readLocalJson(STORAGE_KEYS.APPLIANCES, getSampleAppliances)
  );
  const [predictions, setPredictions] = useState<EnergyPrediction[]>(() =>
    readLocalJson(STORAGE_KEYS.PREDICTIONS, () => [])
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editingReading, setEditingReading] = useState<ConsumptionReading | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
    } catch {
      // ignore storage quota errors
    }
  }, [settings]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.READINGS, JSON.stringify(readings));
    } catch {
      // ignore storage quota errors
    }
  }, [readings]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.APPLIANCES, JSON.stringify(appliances));
    } catch {
      // ignore storage quota errors
    }
  }, [appliances]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.PREDICTIONS, JSON.stringify(predictions));
    } catch {
      // ignore storage quota errors
    }
  }, [predictions]);

  const regression = useMemo(
    () => computeRegressionForecast(readings, settings),
    [readings, settings]
  );

  const handleSaveReading = async (
    payload: Omit<ConsumptionReading, 'id'>,
    existingId?: string
  ) => {
    if (existingId) {
      setReadings((prev) =>
        prev
          .map((r) => (r.id === existingId ? { ...payload, id: existingId } : r))
          .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
      );
    } else {
      const created: ConsumptionReading = { ...payload, id: `r_${Date.now()}` };
      setReadings((prev) =>
        [...prev, created].sort((a, b) => a.monthKey.localeCompare(b.monthKey))
      );
    }
  };

  const handleDeleteReading = async (id: string) => {
    setReadings((prev) => prev.filter((r) => r.id !== id));
  };

  const handleAddAppliance = async (item: Omit<ApplianceItem, 'id'>) => {
    setAppliances((prev) => [...prev, { ...item, id: `app_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` }]);
  };

  const handleDeleteAppliance = async (id: string) => {
    setAppliances((prev) => prev.filter((a) => a.id !== id));
  };

  const handleSaveSettings = async (next: TariffSettings) => {
    setSettings(next);
  };

  const handleSavePrediction = async (pred: Omit<EnergyPrediction, 'id'>) => {
    setPredictions((prev) => [{ ...pred, id: `pred_${Date.now()}` }, ...prev]);
  };

  const handleLoadSampleData = async () => {
    const defs = getDefaultTariffSettings();
    setSettings(defs);
    setReadings(getSampleReadings(defs));
    setAppliances(getSampleAppliances());
    setPredictions([]);
  };

  const activeTitle = NAV_ITEMS.find((n) => n.id === activeTab)?.label || 'Overview';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-white border-r border-slate-200">
        <div className="h-16 px-6 flex items-center gap-2.5 border-b border-slate-200">
          <div className="w-8 h-8 rounded-lg bg-slate-900 text-teal-400 flex items-center justify-center shrink-0">
            <Zap className="w-4 h-4" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            VoltSense
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Primary Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-teal-400' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 text-xs text-slate-500 space-y-1">
          <div className="font-medium text-slate-700">
            Budget {formatCurrency(settings.monthlyBudget, settings.currencySymbol, 0)} / mo
          </div>
          <div>
            {readings.length} months · {settings.householdSize} members
          </div>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-64 max-w-full bg-white h-full flex flex-col border-r border-slate-200 z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
              <span className="font-display text-lg font-bold text-slate-900">VoltSense</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500"
                aria-label="Close menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${
                      active ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200 text-xs text-slate-500">
              Budget {formatCurrency(settings.monthlyBudget, settings.currencySymbol, 0)} / mo
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 md:pl-64 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb on left, max 1-2 primary actions on right */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-6 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-400 hidden sm:inline">VoltSense</span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900 truncate">{activeTitle}</h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('predictor')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Activity className="w-3.5 h-3.5 text-teal-700" />
              AI Forecast
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingReading(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Log Reading
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewView
              readings={readings}
              regression={regression}
              settings={settings}
              latestAiPrediction={predictions[0] ?? null}
              onOpenAddReading={() => {
                setEditingReading(null);
                setModalOpen(true);
              }}
              onNavigate={setActiveTab}
              onLoadSampleData={handleLoadSampleData}
            />
          )}
          {activeTab === 'predictor' && (
            <PredictorView
              readings={readings}
              appliances={appliances}
              settings={settings}
              regression={regression}
              predictions={predictions}
              onSavePrediction={handleSavePrediction}
            />
          )}
          {activeTab === 'estimator' && (
            <EstimatorView
              settings={settings}
              appliances={appliances}
              onAddAppliance={handleAddAppliance}
              onDeleteAppliance={handleDeleteAppliance}
              onSaveSettings={handleSaveSettings}
            />
          )}
          {activeTab === 'history' && (
            <HistoryView
              readings={readings}
              settings={settings}
              onAddReading={() => {
                setEditingReading(null);
                setModalOpen(true);
              }}
              onEditReading={(r) => {
                setEditingReading(r);
                setModalOpen(true);
              }}
              onDeleteReading={handleDeleteReading}
              onLoadSampleData={handleLoadSampleData}
            />
          )}
          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              onSaveSettings={handleSaveSettings}
              onResetSampleData={handleLoadSampleData}
            />
          )}
        </main>
      </div>

      <ReadingModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingReading(null);
        }}
        onSave={handleSaveReading}
        settings={settings}
        editingReading={editingReading}
        defaultNextMonthKey={regression.targetMonthKey}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <VoltSenseApp />
    </ErrorBoundary>
  );
}
