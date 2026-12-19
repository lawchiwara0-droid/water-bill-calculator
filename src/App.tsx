import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { AdminDashboard, AdminTab } from './components/AdminDashboard';
import { RawWaterCalculator } from './components/RawWaterCalculator';
import { ReferenceModal } from './components/ReferenceModal';
import { TestLogView } from './components/TestLogView';
import { WaterEstimator } from './components/WaterEstimator';
import { createDefaultTariffSchedule } from './data/defaultTariffs';
import {
  loadActiveSchedule,
  loadExchangeHistory,
  loadExchangeRate,
  loadScheduleHistory,
  loadTestLog,
  saveActiveSchedule,
  saveExchangeHistory,
  saveExchangeRate,
  saveScheduleHistory,
  saveTestLog,
} from './lib/storage';
import {
  AppView,
  CalculationResult,
  ExchangeRateConfig,
  TariffSchedule,
  TestLogEntry,
} from './types';

function makeEntryId(): string {
  return `est-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

type ThemePref = 'system' | 'light' | 'dark';

function loadTheme(): ThemePref {
  try {
    const t = window.localStorage.getItem('wbe_theme');
    if (t === 'light' || t === 'dark') return t;
  } catch {
    // ignore
  }
  return 'system';
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('calculator');
  const [adminInitialTab, setAdminInitialTab] = useState<AdminTab>('standard');
  const [referenceOpen, setReferenceOpen] = useState(false);
  const [theme, setTheme] = useState<ThemePref>(() => loadTheme());

  const [schedule, setSchedule] = useState<TariffSchedule>(() => loadActiveSchedule());
  const [scheduleHistory, setScheduleHistory] = useState<TariffSchedule[]>(() =>
    loadScheduleHistory()
  );
  const [exchangeRate, setExchangeRate] = useState<ExchangeRateConfig>(() => loadExchangeRate());
  const [exchangeHistory, setExchangeHistory] = useState<ExchangeRateConfig[]>(() =>
    loadExchangeHistory()
  );
  const [testLog, setTestLog] = useState<TestLogEntry[]>(() => loadTestLog());

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'system') {
      root.removeAttribute('data-theme');
      root.classList.remove('dark');
    } else {
      root.setAttribute('data-theme', theme);
      root.classList.toggle('dark', theme === 'dark');
    }
    try {
      window.localStorage.setItem('wbe_theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    saveActiveSchedule(schedule);
  }, [schedule]);

  useEffect(() => {
    saveScheduleHistory(scheduleHistory);
  }, [scheduleHistory]);

  useEffect(() => {
    saveExchangeRate(exchangeRate);
  }, [exchangeRate]);

  useEffect(() => {
    saveExchangeHistory(exchangeHistory);
  }, [exchangeHistory]);

  useEffect(() => {
    saveTestLog(testLog);
  }, [testLog]);

  const handleSaveEstimate = (result: CalculationResult) => {
    const entry: TestLogEntry = {
      id: makeEntryId(),
      createdAt: new Date().toISOString(),
      waterType: result.waterType,
      categoryName: result.categoryName,
      customerName: result.customerName,
      accountNumber: result.accountNumber,
      previousReading: result.previousReading,
      currentReading: result.currentReading,
      consumption: result.consumption,
      unit: result.unit,
      resultCurrency: result.resultCurrency,
      estimatedAmount: result.totalDisplay,
      estimatedUsd: result.totalUsd,
      estimatedZig: result.totalZig,
      arrearsOriginal: result.arrearsOriginal,
      arrearsCurrency: result.arrearsCurrency,
      tariffVersion: result.tariffVersion,
      tariffEffectiveDate: result.tariffEffectiveDate,
      tariffReferenceLabel: result.tariffReferenceLabel,
      methodUsed: result.methodUsed,
      exchangeRateSnapshot: result.exchangeRate ? { ...result.exchangeRate } : null,
      actualAmount: null,
      actualBillDate: '',
      notes: '',
      breakdownSnapshot: {
        bandLines: result.bandLines.map((b) => ({ ...b })),
        fixedCharges: result.fixedCharges.map((c) => ({ ...c })),
        minimumAdjustment: result.minimumAdjustment ? { ...result.minimumAdjustment } : null,
        levies: result.levies.map((l) => ({ ...l })),
        subtotalBeforeArrearsUsd: result.subtotalBeforeArrearsUsd,
        waterChargeUsd: result.waterChargeUsd,
        arrearsUsd: result.arrearsUsd,
        rawRateUsdPerMl: result.rawRateUsdPerMl,
      },
    };
    setTestLog((prev) => [entry, ...prev]);
  };

  const handleUpdateLogEntry = (
    id: string,
    patch: Pick<TestLogEntry, 'actualAmount' | 'actualBillDate' | 'notes'>
  ) => {
    setTestLog((prev) =>
      prev.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry))
    );
  };

  const handleDeleteLogEntry = (id: string) => {
    setTestLog((prev) => prev.filter((entry) => entry.id !== id));
  };

  const handleClearLog = () => {
    setTestLog([]);
  };

  const handleSaveNewScheduleVersion = (nextSchedule: TariffSchedule) => {
    setSchedule(nextSchedule);
    setScheduleHistory((prev) => [nextSchedule, ...prev]);
  };

  const handleSaveExchangeRate = (nextRate: ExchangeRateConfig) => {
    setExchangeRate(nextRate);
    setExchangeHistory((prev) => [nextRate, ...prev.slice(0, 19)]);
  };

  const handleRestorePublishedDefaults = () => {
    const def = createDefaultTariffSchedule();
    setSchedule(def);
    setScheduleHistory((prev) => [def, ...prev]);
  };

  const handleGoToExchangeRate = () => {
    setAdminInitialTab('exchange');
    setActiveView('admin');
  };

  const toggleTheme = () => {
    setTheme((prev) => {
      if (prev === 'system') {
        const isSysDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        return isSysDark ? 'light' : 'dark';
      }
      return prev === 'dark' ? 'light' : 'dark';
    });
  };

  const isDarkActive =
    theme === 'dark' ||
    (theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const navItems: { id: AppView; label: string }[] = [
    { id: 'calculator', label: 'Estimator' },
    { id: 'raw-water', label: 'Raw Water' },
    { id: 'test-log', label: testLog.length > 0 ? `Test Log (${testLog.length})` : 'Test Log' },
    { id: 'admin', label: 'Admin' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      {/* Curved ocean-blue hero matching the new Water Bill Estimator design */}
      <header className="wbe-hero">
        <div
          className={`mx-auto transition-[max-width] ${
            activeView === 'calculator' ? 'max-w-[560px]' : 'max-w-6xl'
          }`}
        >
          <div className="flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => setActiveView('calculator')}
              className="flex items-center gap-2.5 font-bold tracking-[0.2px] text-white/95 cursor-pointer whitespace-nowrap"
            >
              <span
                className="w-[34px] h-[34px] rounded-[12px] bg-white/15 grid place-items-center backdrop-blur-[6px] text-lg shrink-0"
                aria-hidden="true"
              >
                <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white" aria-hidden="true">
                  <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
                </svg>
              </span>
              <span>Water Bill Estimator</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDarkActive ? 'Switch to light mode' : 'Switch to dark mode'}
              className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center backdrop-blur-[6px] transition-colors cursor-pointer shrink-0"
            >
              {isDarkActive ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          {activeView === 'calculator' ? (
            <>
              <h1 className="text-[clamp(26px,7vw,36px)] leading-[1.1] font-extrabold mt-[18px] mb-2">
                Know your water bill before it arrives.
              </h1>
              <p className="m-0 text-white/88 max-w-[34ch] text-[16px]">
                Enter your meter readings. Get a clear, itemised estimate in seconds.
              </p>
            </>
          ) : (
            <div className="mt-4">
              <h1 className="text-2xl sm:text-3xl font-extrabold leading-tight">
                {activeView === 'raw-water'
                  ? 'Raw Water Calculator'
                  : activeView === 'test-log'
                    ? 'Prototype Test Log'
                    : 'Administrator Dashboard'}
              </h1>
              <p className="text-sm text-white/85 mt-1">
                {activeView === 'raw-water'
                  ? 'Separate raw water estimates measured in million litres (ML).'
                  : activeView === 'test-log'
                    ? 'Compare saved estimates with real bills and export CSV.'
                    : 'Configure tariffs, bands, optional charges, and RBZ exchange rates.'}
              </p>
            </div>
          )}
        </div>
      </header>

      {/* Main view */}
      <main className="flex-1">
        {activeView === 'calculator' && (
          <WaterEstimator
            schedule={schedule}
            exchangeRate={exchangeRate}
            onUpdateExchangeRate={handleSaveExchangeRate}
            onSaveEstimate={handleSaveEstimate}
          />
        )}

        {activeView !== 'calculator' && (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 -mt-14 relative z-[2] pb-10">
            <div className="wbe-card p-4 sm:p-6">
              {activeView === 'raw-water' && (
                <RawWaterCalculator
                  schedule={schedule}
                  exchangeRate={exchangeRate}
                  onSaveEstimate={handleSaveEstimate}
                  onGoToExchangeRate={handleGoToExchangeRate}
                />
              )}
              {activeView === 'test-log' && (
                <TestLogView
                  entries={testLog}
                  activeTariffVersion={schedule.version}
                  onUpdateEntry={handleUpdateLogEntry}
                  onDeleteEntry={handleDeleteLogEntry}
                  onClearAll={handleClearLog}
                  onGoToCalculator={() => setActiveView('calculator')}
                />
              )}
              {activeView === 'admin' && (
                <AdminDashboard
                  schedule={schedule}
                  scheduleHistory={scheduleHistory}
                  exchangeRate={exchangeRate}
                  exchangeHistory={exchangeHistory}
                  initialTab={adminInitialTab}
                  onSaveNewScheduleVersion={handleSaveNewScheduleVersion}
                  onSaveExchangeRate={handleSaveExchangeRate}
                  onRestorePublishedDefaults={handleRestorePublishedDefaults}
                />
              )}
            </div>
          </div>
        )}
      </main>

      {/* Quiet secondary navigation & footer */}
      <footer className="border-t border-line bg-surface/60">
        <div
          className={`mx-auto px-4 sm:px-6 py-5 space-y-3 text-center ${
            activeView === 'calculator' ? 'max-w-[560px]' : 'max-w-6xl'
          }`}
        >
          <nav
            aria-label="Tools"
            className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-semibold"
          >
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'admin') setAdminInitialTab('standard');
                  setActiveView(item.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`cursor-pointer whitespace-nowrap transition-colors ${
                  activeView === item.id
                    ? 'text-brand underline underline-offset-4'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setReferenceOpen(true)}
              className="text-ink-muted hover:text-ink cursor-pointer whitespace-nowrap transition-colors"
            >
              Tariff Rates
            </button>
          </nav>

          <p className="text-xs text-ink-muted">
            Created by Lawson Chiwara 2026
          </p>
        </div>
      </footer>

      <ReferenceModal open={referenceOpen} onClose={() => setReferenceOpen(false)} />
    </div>
  );
}
