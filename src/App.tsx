import { useEffect, useState } from 'react';
import { AdminDashboard, AdminTab } from './components/AdminDashboard';
import { Header } from './components/Header';
import { RawWaterCalculator } from './components/RawWaterCalculator';
import { ReferenceModal } from './components/ReferenceModal';
import { StandardCalculator } from './components/StandardCalculator';
import { TestLogView } from './components/TestLogView';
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

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('calculator');
  const [adminInitialTab, setAdminInitialTab] = useState<AdminTab>('standard');
  const [referenceOpen, setReferenceOpen] = useState(false);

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

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      <Header
        activeView={activeView}
        onNavigate={(view) => {
          if (view === 'admin') setAdminInitialTab('standard');
          setActiveView(view);
        }}
        onOpenReference={() => setReferenceOpen(true)}
        testLogCount={testLog.length}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-24 md:py-8">
        {activeView === 'calculator' && (
          <StandardCalculator
            schedule={schedule}
            exchangeRate={exchangeRate}
            onSaveEstimate={handleSaveEstimate}
            onGoToExchangeRate={handleGoToExchangeRate}
          />
        )}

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
      </main>

      <footer className="border-t border-line bg-white mb-14 md:mb-0">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-ink-subtle">
          <p>
            Independent water bill estimation tool for Zimbabwean customers. Not an official ZINWA
            application and not endorsed by ZINWA.
          </p>
          <p className="shrink-0">
            Reference: 1 June 2023 published tariffs · Local prototype storage · Created by Lawson
            Chiwara 2026
          </p>
        </div>
      </footer>

      <ReferenceModal open={referenceOpen} onClose={() => setReferenceOpen(false)} />
    </div>
  );
}
