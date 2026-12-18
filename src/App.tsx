import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Activity,
  Calculator,
  History,
  LayoutDashboard,
  LogIn,
  LogOut,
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
import { auth, googleProvider } from './lib/firebase';
import {
  addApplianceToFirestore,
  addReadingToFirestore,
  deleteApplianceInFirestore,
  deleteReadingInFirestore,
  ensureUserProfile,
  fetchUserEnergyData,
  savePredictionToFirestore,
  saveTariffSettings,
  seedSampleDataForUser,
  updateReadingInFirestore,
} from './lib/firestoreService';
import type {
  ApplianceItem,
  ConsumptionReading,
  EnergyPrediction,
  TariffSettings,
} from './types/energy';
import {
  computeRegressionForecast,
  getDefaultTariffSettings,
  getSampleAppliances,
  getSampleReadings,
} from './utils/energyMath';

type NavTab = 'overview' | 'predictor' | 'estimator' | 'history' | 'settings';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'predictor', label: 'Bill Predictor', icon: Sparkles },
  { id: 'estimator', label: 'Bill Estimator', icon: Calculator },
  { id: 'history', label: 'History & Logs', icon: History },
  { id: 'settings', label: 'Tariff Settings', icon: Settings },
];

function VoltSenseApp() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState('');
  const [cloudLoading, setCloudLoading] = useState(false);

  const defaultSettings = useMemo(() => getDefaultTariffSettings(), []);
  const [settings, setSettings] = useState<TariffSettings>(defaultSettings);
  const [readings, setReadings] = useState<ConsumptionReading[]>(() =>
    getSampleReadings(defaultSettings)
  );
  const [appliances, setAppliances] = useState<ApplianceItem[]>(() => getSampleAppliances());
  const [predictions, setPredictions] = useState<EnergyPrediction[]>([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingReading, setEditingReading] = useState<ConsumptionReading | null>(null);

  const loadCloudData = useCallback(
    async (signedInUser: User) => {
      setCloudLoading(true);
      try {
        await ensureUserProfile(signedInUser);
        const data = await fetchUserEnergyData(signedInUser.uid);
        setSettings(data.settings ?? getDefaultTariffSettings());
        setReadings(data.readings);
        setAppliances(data.appliances);
        setPredictions(data.predictions);
      } finally {
        setCloudLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (currentUser) {
        await loadCloudData(currentUser);
      } else {
        const defs = getDefaultTariffSettings();
        setSettings(defs);
        setReadings(getSampleReadings(defs));
        setAppliances(getSampleAppliances());
        setPredictions([]);
      }
    });
    return unsubscribe;
  }, [loadCloudData]);

  const regression = useMemo(
    () => computeRegressionForecast(readings, settings),
    [readings, settings]
  );

  const handleGoogleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleSaveReading = async (
    payload: Omit<ConsumptionReading, 'id'>,
    existingId?: string
  ) => {
    if (user) {
      if (existingId) {
        const updated: ConsumptionReading = { ...payload, id: existingId };
        await updateReadingInFirestore(user.uid, updated);
        setReadings((prev) => prev.map((r) => (r.id === existingId ? updated : r)));
      } else {
        const created = await addReadingToFirestore(user.uid, payload);
        setReadings((prev) =>
          [...prev, created].sort((a, b) => a.monthKey.localeCompare(b.monthKey))
        );
      }
    } else {
      if (existingId) {
        setReadings((prev) =>
          prev
            .map((r) => (r.id === existingId ? { ...payload, id: existingId } : r))
            .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
        );
      } else {
        const created: ConsumptionReading = { ...payload, id: `local_${Date.now()}` };
        setReadings((prev) =>
          [...prev, created].sort((a, b) => a.monthKey.localeCompare(b.monthKey))
        );
      }
    }
  };

  const handleDeleteReading = async (id: string) => {
    if (user) {
      await deleteReadingInFirestore(user.uid, id);
    }
    setReadings((prev) => prev.filter((r) => r.id !== id));
  };

  const handleAddAppliance = async (item: Omit<ApplianceItem, 'id'>) => {
    if (user) {
      const created = await addApplianceToFirestore(user.uid, item);
      setAppliances((prev) => [...prev, created]);
    } else {
      setAppliances((prev) => [...prev, { ...item, id: `local_app_${Date.now()}` }]);
    }
  };

  const handleDeleteAppliance = async (id: string) => {
    if (user) {
      await deleteApplianceInFirestore(user.uid, id);
    }
    setAppliances((prev) => prev.filter((a) => a.id !== id));
  };

  const handleSaveSettings = async (next: TariffSettings) => {
    if (user) {
      await saveTariffSettings(user.uid, next);
    }
    setSettings(next);
  };

  const handleSavePrediction = async (pred: Omit<EnergyPrediction, 'id'>) => {
    if (user) {
      const saved = await savePredictionToFirestore(user.uid, pred);
      setPredictions((prev) => [saved, ...prev]);
    } else {
      setPredictions((prev) => [{ ...pred, id: `local_pred_${Date.now()}` }, ...prev]);
    }
  };

  const handleLoadSampleData = async () => {
    if (!user) return;
    await seedSampleDataForUser(user.uid);
    await loadCloudData(user);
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

        <div className="p-4 border-t border-slate-200 space-y-3">
          {!authReady ? (
            <div className="h-12 bg-slate-100 rounded-lg animate-pulse" />
          ) : user ? (
            <div className="space-y-2.5">
              <div className="text-xs">
                <div className="font-medium text-slate-900 truncate">
                  {user.displayName || 'Energy Account'}
                </div>
                <div className="text-slate-500 truncate">{user.email}</div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <p className="text-xs text-slate-500 leading-relaxed">
                Preview Mode · Sign in to persist your readings and forecasts.
              </p>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign in with Google
              </button>
              {authError && <p className="text-[11px] text-red-600">{authError}</p>}
            </div>
          )}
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
            <div className="p-4 border-t border-slate-200">
              {user ? (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg"
                >
                  Sign Out ({user.email})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  className="w-full px-3 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg"
                >
                  Sign in with Google
                </button>
              )}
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
          {cloudLoading ? (
            <div className="space-y-6 animate-pulse">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[0, 1, 2, 3].map((k) => (
                  <div key={k} className="h-28 bg-white border border-slate-200 rounded-xl" />
                ))}
              </div>
              <div className="h-80 bg-white border border-slate-200 rounded-xl" />
            </div>
          ) : (
            <>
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
                  isSignedIn={Boolean(user)}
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
                  isSignedIn={Boolean(user)}
                />
              )}
              {activeTab === 'settings' && (
                <SettingsView settings={settings} onSaveSettings={handleSaveSettings} />
              )}
            </>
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
