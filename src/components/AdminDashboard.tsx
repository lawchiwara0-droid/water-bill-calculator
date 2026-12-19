import { useEffect, useState } from 'react';
import { Check, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { createDefaultTariffSchedule } from '../data/defaultTariffs';
import { formatAmount, formatNumber, getBandRangeLabel } from '../lib/calculator';
import {
  ExchangeRateConfig,
  LevyConfig,
  RawWaterCategory,
  StandardCategory,
  TariffBand,
  TariffMethod,
  TariffSchedule,
} from '../types';

export type AdminTab = 'standard' | 'raw' | 'charges' | 'exchange' | 'versions';

interface AdminDashboardProps {
  schedule: TariffSchedule;
  scheduleHistory: TariffSchedule[];
  exchangeRate: ExchangeRateConfig;
  exchangeHistory: ExchangeRateConfig[];
  initialTab?: AdminTab;
  onSaveNewScheduleVersion: (nextSchedule: TariffSchedule) => void;
  onSaveExchangeRate: (nextRate: ExchangeRateConfig) => void;
  onRestorePublishedDefaults: () => void;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function AdminDashboard({
  schedule,
  scheduleHistory,
  exchangeRate,
  exchangeHistory,
  initialTab = 'standard',
  onSaveNewScheduleVersion,
  onSaveExchangeRate,
  onRestorePublishedDefaults,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);
  const [draft, setDraft] = useState<TariffSchedule>(() => structuredClone(schedule));
  const [versionInput, setVersionInput] = useState<string>('');
  const [effectiveDateInput, setEffectiveDateInput] = useState<string>(schedule.effectiveDate);
  const [selectedStdCatId, setSelectedStdCatId] = useState<string>(
    schedule.standardCategories[0]?.id ?? ''
  );
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  // Exchange rate form
  const [rateInput, setRateInput] = useState<string>(
    exchangeRate.zigPerUsd !== null ? String(exchangeRate.zigPerUsd) : ''
  );
  const [rateSourceInput, setRateSourceInput] = useState<string>(exchangeRate.source);
  const [rateDateInput, setRateDateInput] = useState<string>(
    exchangeRate.effectiveDate || new Date().toISOString().slice(0, 10)
  );
  const [rateError, setRateError] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setDraft(structuredClone(schedule));
    setEffectiveDateInput(schedule.effectiveDate);
    if (!schedule.standardCategories.some((c) => c.id === selectedStdCatId)) {
      setSelectedStdCatId(schedule.standardCategories[0]?.id ?? '');
    }
  }, [schedule]);

  const showNotice = (msg: string) => {
    setSavedBanner(msg);
    window.setTimeout(() => setSavedBanner(null), 3200);
  };

  const selectedCategory =
    draft.standardCategories.find((c) => c.id === selectedStdCatId) ??
    draft.standardCategories[0] ??
    null;

  const updateCategory = (id: string, updater: (cat: StandardCategory) => StandardCategory) => {
    setDraft((prev) => ({
      ...prev,
      standardCategories: prev.standardCategories.map((c) => (c.id === id ? updater(c) : c)),
    }));
  };

  const handleAddStandardCategory = () => {
    const newId = makeId('cat');
    const newCat: StandardCategory = {
      id: newId,
      name: 'New Category',
      description: 'Custom category',
      active: true,
      method: 'progressive',
      fixedChargeEnabled: false,
      fixedChargeUsd: 0,
      minimumChargeEnabled: false,
      minimumChargeUsd: 0,
      bands: [{ id: makeId('band'), blockSize: null, rateUsd: 1.5 }],
    };
    setDraft((prev) => ({
      ...prev,
      standardCategories: [...prev.standardCategories, newCat],
    }));
    setSelectedStdCatId(newId);
  };

  const handleRemoveStandardCategory = (id: string) => {
    setDraft((prev) => {
      if (prev.standardCategories.length <= 1) return prev;
      const next = prev.standardCategories.filter((c) => c.id !== id);
      if (selectedStdCatId === id) {
        setSelectedStdCatId(next[0]?.id ?? '');
      }
      return { ...prev, standardCategories: next };
    });
  };

  const handleUpdateBand = (catId: string, bandId: string, patch: Partial<TariffBand>) => {
    updateCategory(catId, (cat) => ({
      ...cat,
      bands: cat.bands.map((b) => (b.id === bandId ? { ...b, ...patch } : b)),
    }));
  };

  const handleAddBand = (catId: string) => {
    updateCategory(catId, (cat) => {
      const nextBands = [...cat.bands];
      if (nextBands.length > 0 && nextBands[nextBands.length - 1].blockSize === null) {
        // Turn previous final open-ended band into a bounded block before adding a new top band
        const lastIndex = nextBands.length - 1;
        nextBands[lastIndex] = { ...nextBands[lastIndex], blockSize: 10 };
      }
      const lastRate = nextBands[nextBands.length - 1]?.rateUsd ?? 1.0;
      nextBands.push({
        id: makeId('band'),
        blockSize: null,
        rateUsd: lastRate,
      });
      return { ...cat, bands: nextBands };
    });
  };

  const handleRemoveBand = (catId: string, bandId: string) => {
    updateCategory(catId, (cat) => {
      if (cat.bands.length <= 1) return cat;
      const nextBands = cat.bands.filter((b) => b.id !== bandId);
      // Ensure final band stays open-ended
      nextBands[nextBands.length - 1] = {
        ...nextBands[nextBands.length - 1],
        blockSize: null,
      };
      return { ...cat, bands: nextBands };
    });
  };

  const handleUpdateRawCategory = (id: string, patch: Partial<RawWaterCategory>) => {
    setDraft((prev) => ({
      ...prev,
      rawWaterCategories: prev.rawWaterCategories.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  };

  const handleAddRawCategory = () => {
    setDraft((prev) => ({
      ...prev,
      rawWaterCategories: [
        ...prev.rawWaterCategories,
        { id: makeId('raw'), name: 'New Raw Water Category', active: true, rateUsdPerMl: 0 },
      ],
    }));
  };

  const handleRemoveRawCategory = (id: string) => {
    setDraft((prev) => {
      if (prev.rawWaterCategories.length <= 1) return prev;
      return {
        ...prev,
        rawWaterCategories: prev.rawWaterCategories.filter((c) => c.id !== id),
      };
    });
  };

  const handleAddLevy = () => {
    const newLevy: LevyConfig = {
      id: makeId('levy'),
      name: 'Custom Levy',
      description: 'Leave disabled unless verified on actual ZINWA bills',
      enabled: false,
      appliesTo: 'standard',
      type: 'percentage',
      value: 0,
    };
    setDraft((prev) => ({
      ...prev,
      globalCharges: {
        ...prev.globalCharges,
        levies: [...prev.globalCharges.levies, newLevy],
      },
    }));
  };

  const handleUpdateLevy = (id: string, patch: Partial<LevyConfig>) => {
    setDraft((prev) => ({
      ...prev,
      globalCharges: {
        ...prev.globalCharges,
        levies: prev.globalCharges.levies.map((l) => (l.id === id ? { ...l, ...patch } : l)),
      },
    }));
  };

  const handleRemoveLevy = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      globalCharges: {
        ...prev.globalCharges,
        levies: prev.globalCharges.levies.filter((l) => l.id !== id),
      },
    }));
  };

  const handlePublishVersion = () => {
    const nextVersionNumber = scheduleHistory.length + 1;
    const label =
      versionInput.trim() || `Custom v${nextVersionNumber} (${effectiveDateInput || new Date().toISOString().slice(0, 10)})`;
    const nextSchedule: TariffSchedule = {
      ...structuredClone(draft),
      version: label,
      effectiveDate: effectiveDateInput || new Date().toISOString().slice(0, 10),
      savedAt: new Date().toISOString(),
    };
    onSaveNewScheduleVersion(nextSchedule);
    setVersionInput('');
    showNotice(`Saved new tariff version: ${label}. Historical test log entries remain unchanged.`);
  };

  const handleSaveRate = () => {
    const parsed = Number(rateInput);
    if (!rateInput.trim() || !Number.isFinite(parsed) || parsed <= 0) {
      setRateError('Enter a positive RBZ exchange rate (ZiG per US$1).');
      return;
    }
    if (!rateSourceInput.trim()) {
      setRateError('Record the exchange rate source (for example, RBZ Official Interbank Rate).');
      return;
    }
    if (!rateDateInput.trim()) {
      setRateError('Enter the effective date for this exchange rate.');
      return;
    }
    setRateError(null);
    onSaveExchangeRate({
      zigPerUsd: parsed,
      source: rateSourceInput.trim(),
      effectiveDate: rateDateInput.trim(),
      updatedAt: new Date().toISOString(),
    });
    showNotice(`Saved exchange rate: ZiG ${formatNumber(parsed, 4)} per US$1 (${rateSourceInput.trim()}).`);
  };

  const handleRestoreDefaults = () => {
    onRestorePublishedDefaults();
    const def = createDefaultTariffSchedule();
    setDraft(def);
    setEffectiveDateInput(def.effectiveDate);
    setVersionInput('');
    setConfirmResetOpen(false);
    showNotice('Restored the published 1 June 2023 reference tariff schedule.');
  };

  const tabs: { id: AdminTab; label: string }[] = [
    { id: 'standard', label: 'Standard Tariffs' },
    { id: 'raw', label: 'Raw Water Rates' },
    { id: 'charges', label: 'Charges & Levies' },
    { id: 'exchange', label: 'Exchange Rate' },
    { id: 'versions', label: 'Versions' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">
            Administrator Dashboard
          </h1>
          <p className="text-sm sm:text-base text-ink-muted mt-1.5 max-w-2xl">
            Manage tariff categories, progressive bands, optional charges, and RBZ exchange rates.
            Saving tariff changes creates a new version snapshot without altering saved test log
            estimates.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setConfirmResetOpen(true)}
          className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 text-xs font-semibold text-ink-muted hover:text-ink bg-surface border border-line-strong rounded-lg transition-colors cursor-pointer self-start sm:self-auto whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Restore 2023 Reference
        </button>
      </div>

      {savedBanner && (
        <div
          role="status"
          className="flex items-center gap-2 px-4 py-3 text-sm font-medium text-ok bg-ok-bg border border-ok/25 rounded-lg"
        >
          <Check className="w-4 h-4 shrink-0" />
          <span>{savedBanner}</span>
        </div>
      )}

      {/* Admin tab navigation */}
      <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
        <div className="inline-flex items-center gap-1 p-1 bg-surface-subtle rounded-lg min-w-max">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 min-h-[38px] text-xs sm:text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-surface text-brand shadow-xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Save Version bar for tariff tabs */}
      {(activeTab === 'standard' || activeTab === 'raw' || activeTab === 'charges') && (
        <div className="bg-surface border border-line rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-end gap-3">
          <div className="flex-1 min-w-0">
            <label htmlFor="version-label" className="block text-xs font-semibold text-ink mb-1">
              New tariff version label
            </label>
            <input
              id="version-label"
              type="text"
              value={versionInput}
              onChange={(e) => setVersionInput(e.target.value)}
              placeholder={`e.g. Custom v${scheduleHistory.length + 1} (Bill Test)`}
              className="w-full min-h-[42px] px-3 py-2 text-sm bg-surface border border-line-strong rounded-lg text-ink"
            />
          </div>
          <div className="w-full lg:w-48">
            <label htmlFor="effective-date" className="block text-xs font-semibold text-ink mb-1">
              Effective date
            </label>
            <input
              id="effective-date"
              type="date"
              value={effectiveDateInput}
              onChange={(e) => setEffectiveDateInput(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 text-sm bg-surface border border-line-strong rounded-lg text-ink"
            />
          </div>
          <button
            type="button"
            onClick={handlePublishVersion}
            className="min-h-[42px] px-5 py-2 text-sm font-semibold text-white bg-brand hover:bg-brand-hover rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            Save New Version
          </button>
        </div>
      )}

      {/* TAB 1: Standard Tariffs */}
      {activeTab === 'standard' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Category list */}
          <aside className="lg:col-span-4 bg-surface border border-line rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-line flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">Customer categories</h2>
              <button
                type="button"
                onClick={handleAddStandardCategory}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:text-brand-hover cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
            <div className="divide-y divide-line">
              {draft.standardCategories.map((cat) => {
                const isSelected = selectedCategory?.id === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedStdCatId(cat.id)}
                    className={`w-full text-left px-4 py-3 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isSelected ? 'bg-brand-soft/70 text-brand' : 'hover:bg-surface-subtle text-ink'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">{cat.name}</div>
                      <div className="text-xs text-ink-subtle truncate">
                        {cat.bands.length} {cat.bands.length === 1 ? 'band' : 'bands'} ·{' '}
                        {cat.method === 'progressive' ? 'Progressive' : 'Whole-band'}
                        {!cat.active ? ' · Hidden' : ''}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Selected category editor */}
          {selectedCategory && (
            <section className="lg:col-span-8 bg-surface border border-line rounded-xl p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h2 className="text-base font-bold text-ink">Edit: {selectedCategory.name}</h2>
                {draft.standardCategories.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveStandardCategory(selectedCategory.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-danger hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove category
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Category name</label>
                  <input
                    type="text"
                    value={selectedCategory.name}
                    onChange={(e) =>
                      updateCategory(selectedCategory.id, (c) => ({ ...c, name: e.target.value }))
                    }
                    className="w-full min-h-[42px] px-3 py-2 text-sm bg-surface border border-line-strong rounded-lg text-ink"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    Calculation method
                  </label>
                  <select
                    value={selectedCategory.method}
                    onChange={(e) =>
                      updateCategory(selectedCategory.id, (c) => ({
                        ...c,
                        method: e.target.value as TariffMethod,
                      }))
                    }
                    className="w-full min-h-[42px] px-3 py-2 text-sm bg-surface border border-line-strong rounded-lg text-ink"
                  >
                    <option value="progressive">Progressive bands (stepped)</option>
                    <option value="whole-band">Whole-band rate (highest reached band)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Short note</label>
                  <input
                    type="text"
                    value={selectedCategory.description}
                    onChange={(e) =>
                      updateCategory(selectedCategory.id, (c) => ({
                        ...c,
                        description: e.target.value,
                      }))
                    }
                    className="w-full min-h-[42px] px-3 py-2 text-sm bg-surface border border-line-strong rounded-lg text-ink"
                  />
                </div>
                <label className="flex items-center gap-2.5 text-sm text-ink pt-5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={selectedCategory.active}
                    onChange={(e) =>
                      updateCategory(selectedCategory.id, (c) => ({
                        ...c,
                        active: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-brand"
                  />
                  Show in customer calculator
                </label>
              </div>

              {/* Tariff bands table */}
              <div className="pt-4 border-t border-line space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-ink">Tariff bands (USD per m³)</h3>
                  <button
                    type="button"
                    onClick={() => handleAddBand(selectedCategory.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-brand bg-brand-soft hover:bg-brand-soft/80 rounded-md cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add band
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-line text-left text-xs font-medium text-ink-subtle">
                        <th className="py-2 pr-3">Range</th>
                        <th className="py-2 px-2">Block size (m³)</th>
                        <th className="py-2 px-2">Rate (USD / m³)</th>
                        <th className="py-2 pl-2 text-right">Remove</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {(() => {
                        let cursor = 0;
                        return selectedCategory.bands.map((band, index) => {
                          const isLast = index === selectedCategory.bands.length - 1;
                          const label = getBandRangeLabel(
                            cursor,
                            isLast ? null : band.blockSize,
                            index,
                            selectedCategory.bands.length
                          );
                          if (!isLast && band.blockSize !== null) {
                            cursor += band.blockSize;
                          }
                          return (
                            <tr key={band.id}>
                              <td className="py-2.5 pr-3 text-xs text-ink-muted whitespace-nowrap">
                                {label}
                              </td>
                              <td className="py-2 px-2">
                                {isLast ? (
                                  <span className="text-xs text-ink-subtle">Open-ended</span>
                                ) : (
                                  <input
                                    type="number"
                                    min="1"
                                    step="any"
                                    aria-label={`Band ${index + 1} block size`}
                                    value={band.blockSize ?? ''}
                                    onChange={(e) => {
                                      const val = Number(e.target.value);
                                      handleUpdateBand(selectedCategory.id, band.id, {
                                        blockSize: Number.isFinite(val) && val > 0 ? val : 1,
                                      });
                                    }}
                                    className="w-24 min-h-[38px] px-2.5 py-1.5 text-sm font-mono tabular-nums bg-surface border border-line-strong rounded-md"
                                  />
                                )}
                              </td>
                              <td className="py-2 px-2">
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  aria-label={`Band ${index + 1} rate in USD`}
                                  value={band.rateUsd}
                                  onChange={(e) => {
                                    const val = Number(e.target.value);
                                    handleUpdateBand(selectedCategory.id, band.id, {
                                      rateUsd: Number.isFinite(val) && val >= 0 ? val : 0,
                                    });
                                  }}
                                  className="w-28 min-h-[38px] px-2.5 py-1.5 text-sm font-mono tabular-nums bg-surface border border-line-strong rounded-md"
                                />
                              </td>
                              <td className="py-2 pl-2 text-right">
                                <button
                                  type="button"
                                  disabled={selectedCategory.bands.length <= 1}
                                  onClick={() => handleRemoveBand(selectedCategory.id, band.id)}
                                  aria-label={`Remove band ${index + 1}`}
                                  className="p-2 text-ink-subtle hover:text-danger disabled:opacity-30 rounded-md cursor-pointer disabled:cursor-not-allowed"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          );
                        });
                      })()}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Per-category optional fixed & minimum charges */}
              <div className="pt-4 border-t border-line grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-sm font-semibold text-ink cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedCategory.fixedChargeEnabled}
                      onChange={(e) =>
                        updateCategory(selectedCategory.id, (c) => ({
                          ...c,
                          fixedChargeEnabled: e.target.checked,
                        }))
                      }
                      className="w-4 h-4 accent-brand"
                    />
                    Category fixed charge (USD)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    disabled={!selectedCategory.fixedChargeEnabled}
                    value={selectedCategory.fixedChargeUsd}
                    onChange={(e) =>
                      updateCategory(selectedCategory.id, (c) => ({
                        ...c,
                        fixedChargeUsd: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full min-h-[40px] px-3 py-2 text-sm font-mono tabular-nums bg-surface border border-line-strong rounded-lg disabled:bg-surface-subtle disabled:text-ink-subtle"
                  />
                  <p className="text-xs text-ink-subtle">Disabled by default until verified.</p>
                </div>

                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-sm font-semibold text-ink cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedCategory.minimumChargeEnabled}
                      onChange={(e) =>
                        updateCategory(selectedCategory.id, (c) => ({
                          ...c,
                          minimumChargeEnabled: e.target.checked,
                        }))
                      }
                      className="w-4 h-4 accent-brand"
                    />
                    Category minimum charge (USD)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    disabled={!selectedCategory.minimumChargeEnabled}
                    value={selectedCategory.minimumChargeUsd}
                    onChange={(e) =>
                      updateCategory(selectedCategory.id, (c) => ({
                        ...c,
                        minimumChargeUsd: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full min-h-[40px] px-3 py-2 text-sm font-mono tabular-nums bg-surface border border-line-strong rounded-lg disabled:bg-surface-subtle disabled:text-ink-subtle"
                  />
                  <p className="text-xs text-ink-subtle">Disabled by default until verified.</p>
                </div>
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 2: Raw Water Rates */}
      {activeTab === 'raw' && (
        <section className="bg-surface border border-line rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-ink">Raw water rates (USD per ML)</h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Kept separate from standard water tariff bands. Rates are per million litres.
              </p>
            </div>
            <button
              type="button"
              onClick={handleAddRawCategory}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-brand bg-brand-soft hover:bg-brand-soft/80 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Category
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs font-medium text-ink-subtle">
                  <th className="py-2 pr-3">Category name</th>
                  <th className="py-2 px-2">Rate (USD / ML)</th>
                  <th className="py-2 px-2">Active</th>
                  <th className="py-2 pl-2 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {draft.rawWaterCategories.map((cat) => (
                  <tr key={cat.id}>
                    <td className="py-2.5 pr-3">
                      <input
                        type="text"
                        value={cat.name}
                        onChange={(e) =>
                          handleUpdateRawCategory(cat.id, { name: e.target.value })
                        }
                        className="w-full min-w-[200px] min-h-[38px] px-2.5 py-1.5 text-sm bg-surface border border-line-strong rounded-md"
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={cat.rateUsdPerMl}
                        onChange={(e) =>
                          handleUpdateRawCategory(cat.id, {
                            rateUsdPerMl: Number(e.target.value) || 0,
                          })
                        }
                        className="w-28 min-h-[38px] px-2.5 py-1.5 text-sm font-mono tabular-nums bg-surface border border-line-strong rounded-md"
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="checkbox"
                        checked={cat.active}
                        onChange={(e) =>
                          handleUpdateRawCategory(cat.id, { active: e.target.checked })
                        }
                        className="w-4 h-4 accent-brand cursor-pointer"
                      />
                    </td>
                    <td className="py-2.5 pl-2 text-right">
                      <button
                        type="button"
                        disabled={draft.rawWaterCategories.length <= 1}
                        onClick={() => handleRemoveRawCategory(cat.id)}
                        aria-label={`Remove ${cat.name}`}
                        className="p-2 text-ink-subtle hover:text-danger disabled:opacity-30 rounded-md cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: Global Charges & Levies */}
      {activeTab === 'charges' && (
        <div className="bg-surface border border-line rounded-xl p-5 sm:p-6 space-y-6">
          <div className="px-4 py-3 bg-notice-bg border border-notice-border rounded-lg text-xs text-notice-ink">
            Unverified charges and levies are disabled by default. Only enable charges that you have
            verified against actual ZINWA customer bills.
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-3">
              <label className="flex items-center gap-2 text-sm font-semibold text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.globalCharges.fixedChargeEnabled}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      globalCharges: {
                        ...prev.globalCharges,
                        fixedChargeEnabled: e.target.checked,
                      },
                    }))
                  }
                  className="w-4 h-4 accent-brand"
                />
                Enable global fixed charge
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  disabled={!draft.globalCharges.fixedChargeEnabled}
                  value={draft.globalCharges.fixedChargeName}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      globalCharges: { ...prev.globalCharges, fixedChargeName: e.target.value },
                    }))
                  }
                  placeholder="Charge name"
                  className="min-h-[40px] px-3 py-2 text-sm bg-surface border border-line-strong rounded-lg disabled:bg-surface-subtle disabled:text-ink-subtle"
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  disabled={!draft.globalCharges.fixedChargeEnabled}
                  value={draft.globalCharges.fixedChargeUsd}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      globalCharges: {
                        ...prev.globalCharges,
                        fixedChargeUsd: Number(e.target.value) || 0,
                      },
                    }))
                  }
                  placeholder="USD amount"
                  className="min-h-[40px] px-3 py-2 text-sm font-mono tabular-nums bg-surface border border-line-strong rounded-lg disabled:bg-surface-subtle disabled:text-ink-subtle"
                />
              </div>
            </div>

            <div className="space-y-3">
              <label className="flex items-center gap-2 text-sm font-semibold text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.globalCharges.minimumChargeEnabled}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      globalCharges: {
                        ...prev.globalCharges,
                        minimumChargeEnabled: e.target.checked,
                      },
                    }))
                  }
                  className="w-4 h-4 accent-brand"
                />
                Enable global minimum charge (standard water)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  disabled={!draft.globalCharges.minimumChargeEnabled}
                  value={draft.globalCharges.minimumChargeName}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      globalCharges: { ...prev.globalCharges, minimumChargeName: e.target.value },
                    }))
                  }
                  placeholder="Charge name"
                  className="min-h-[40px] px-3 py-2 text-sm bg-surface border border-line-strong rounded-lg disabled:bg-surface-subtle disabled:text-ink-subtle"
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  disabled={!draft.globalCharges.minimumChargeEnabled}
                  value={draft.globalCharges.minimumChargeUsd}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      globalCharges: {
                        ...prev.globalCharges,
                        minimumChargeUsd: Number(e.target.value) || 0,
                      },
                    }))
                  }
                  placeholder="USD minimum"
                  className="min-h-[40px] px-3 py-2 text-sm font-mono tabular-nums bg-surface border border-line-strong rounded-lg disabled:bg-surface-subtle disabled:text-ink-subtle"
                />
              </div>
            </div>
          </div>

          <div className="pt-5 border-t border-line space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-ink">Levies</h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  No levies are invented or enabled by default.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddLevy}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-brand bg-brand-soft hover:bg-brand-soft/80 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Levy
              </button>
            </div>

            {draft.globalCharges.levies.length === 0 ? (
              <p className="text-sm text-ink-subtle py-4 border-t border-b border-line">
                No levies configured.
              </p>
            ) : (
              <div className="divide-y divide-line border-t border-b border-line">
                {draft.globalCharges.levies.map((levy) => (
                  <div
                    key={levy.id}
                    className="py-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center"
                  >
                    <div className="sm:col-span-4 flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={levy.enabled}
                        onChange={(e) =>
                          handleUpdateLevy(levy.id, { enabled: e.target.checked })
                        }
                        aria-label={`Enable ${levy.name}`}
                        className="w-4 h-4 accent-brand shrink-0"
                      />
                      <input
                        type="text"
                        value={levy.name}
                        onChange={(e) => handleUpdateLevy(levy.id, { name: e.target.value })}
                        className="w-full min-h-[38px] px-2.5 py-1.5 text-sm bg-surface border border-line-strong rounded-md"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <select
                        value={levy.appliesTo}
                        onChange={(e) =>
                          handleUpdateLevy(levy.id, {
                            appliesTo: e.target.value as LevyConfig['appliesTo'],
                          })
                        }
                        className="w-full min-h-[38px] px-2.5 py-1.5 text-sm bg-surface border border-line-strong rounded-md"
                      >
                        <option value="standard">Standard water</option>
                        <option value="raw">Raw water</option>
                        <option value="both">Standard &amp; raw</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <select
                        value={levy.type}
                        onChange={(e) =>
                          handleUpdateLevy(levy.id, {
                            type: e.target.value as LevyConfig['type'],
                          })
                        }
                        className="w-full min-h-[38px] px-2.5 py-1.5 text-sm bg-surface border border-line-strong rounded-md"
                      >
                        <option value="percentage">% of charges</option>
                        <option value="fixed">Fixed USD</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={levy.value}
                        onChange={(e) =>
                          handleUpdateLevy(levy.id, { value: Number(e.target.value) || 0 })
                        }
                        className="w-full min-h-[38px] px-2.5 py-1.5 text-sm font-mono tabular-nums bg-surface border border-line-strong rounded-md"
                      />
                    </div>
                    <div className="sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleRemoveLevy(levy.id)}
                        aria-label={`Remove ${levy.name}`}
                        className="p-2 text-ink-subtle hover:text-danger rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Exchange Rate */}
      {activeTab === 'exchange' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-6 bg-surface border border-line rounded-xl p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-ink">RBZ exchange rate configuration</h2>
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                Enter the applicable Reserve Bank of Zimbabwe (RBZ) exchange rate expressed as ZiG
                per US$1. Each saved calculation records the rate, source, and effective date used.
              </p>
            </div>

            <div>
              <label htmlFor="rbz-rate" className="block text-sm font-semibold text-ink mb-1.5">
                ZiG per US$1
              </label>
              <input
                id="rbz-rate"
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={rateInput}
                onChange={(e) => setRateInput(e.target.value)}
                placeholder="Enter official RBZ ZiG per US$1 rate"
                className="w-full min-h-[44px] px-3.5 py-2.5 text-sm font-mono tabular-nums bg-surface border border-line-strong rounded-lg text-ink"
              />
            </div>

            <div>
              <label htmlFor="rbz-source" className="block text-sm font-semibold text-ink mb-1.5">
                Exchange-rate source
              </label>
              <input
                id="rbz-source"
                type="text"
                value={rateSourceInput}
                onChange={(e) => setRateSourceInput(e.target.value)}
                placeholder="e.g. RBZ Official Interbank Mid-Rate"
                className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-surface border border-line-strong rounded-lg text-ink"
              />
            </div>

            <div>
              <label htmlFor="rbz-date" className="block text-sm font-semibold text-ink mb-1.5">
                Effective date
              </label>
              <input
                id="rbz-date"
                type="date"
                value={rateDateInput}
                onChange={(e) => setRateDateInput(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-surface border border-line-strong rounded-lg text-ink"
              />
            </div>

            {rateError && <p className="text-xs font-medium text-danger">{rateError}</p>}

            <button
              type="button"
              onClick={handleSaveRate}
              className="w-full min-h-[44px] px-4 py-2.5 text-sm font-semibold text-white bg-brand hover:bg-brand-hover rounded-lg transition-colors cursor-pointer"
            >
              Save Exchange Rate
            </button>
          </section>

          <section className="lg:col-span-6 bg-surface border border-line rounded-xl p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-bold text-ink">Current &amp; recent exchange rates</h2>
            {exchangeRate.zigPerUsd !== null ? (
              <div className="p-4 bg-brand-soft/60 rounded-lg border border-brand-border/60">
                <p className="text-xs font-medium text-brand">Active rate</p>
                <p className="text-2xl font-bold font-mono tabular-nums text-ink mt-1">
                  ZiG {formatNumber(exchangeRate.zigPerUsd, 4)} = US$1.00
                </p>
                <p className="text-xs text-ink-muted mt-1">
                  {exchangeRate.source} · Effective {exchangeRate.effectiveDate}
                </p>
              </div>
            ) : (
              <p className="text-sm text-ink-muted">
                No exchange rate is set yet. USD calculations work normally, and ZiG conversion will
                activate as soon as you enter the applicable RBZ rate.
              </p>
            )}

            {exchangeHistory.length > 0 && (
              <div className="pt-2 border-t border-line">
                <h3 className="text-xs font-semibold text-ink-subtle mb-2">History</h3>
                <ul className="divide-y divide-line text-sm">
                  {exchangeHistory.map((item, idx) => (
                    <li
                      key={`${item.updatedAt}-${idx}`}
                      className="py-2.5 flex items-baseline justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-ink truncate">{item.source}</div>
                        <div className="text-xs text-ink-subtle">Effective {item.effectiveDate}</div>
                      </div>
                      <span className="font-mono tabular-nums font-medium text-ink whitespace-nowrap">
                        ZiG {formatNumber(item.zigPerUsd ?? 0, 4)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 5: Tariff Version History */}
      {activeTab === 'versions' && (
        <section className="bg-surface border border-line rounded-xl p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-ink">Saved tariff versions</h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Historical versions are preserved so saved calculations always reflect the exact
              rates used when they were created.
            </p>
          </div>

          <div className="divide-y divide-line border-t border-b border-line">
            {scheduleHistory.map((ver, idx) => {
              const isCurrent =
                ver.version === schedule.version && ver.savedAt === schedule.savedAt;
              return (
                <div
                  key={`${ver.version}-${ver.savedAt}-${idx}`}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-sm font-semibold text-ink">
                      {ver.version}
                      {isCurrent && (
                        <span className="ml-2 text-xs font-medium text-brand">· Active</span>
                      )}
                    </div>
                    <div className="text-xs text-ink-subtle mt-0.5">
                      Effective {ver.effectiveDate} · {ver.standardCategories.length} standard
                      categories · {ver.rawWaterCategories.length} raw water categories
                    </div>
                  </div>
                  <div className="text-xs font-mono tabular-nums text-ink-subtle">
                    Domestic band 1:{' '}
                    {formatAmount(ver.standardCategories[0]?.bands[0]?.rateUsd ?? 0, 'USD')}/m³
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Restore defaults confirmation modal */}
      {confirmResetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmResetOpen(false)}
        >
          <div
            className="w-full max-w-md bg-surface rounded-xl border border-line p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h2 className="text-base font-bold text-ink">
                Restore published 1 June 2023 reference?
              </h2>
              <p className="text-sm text-ink-muted mt-1">
                This sets the active schedule back to the published 1 June 2023 ZINWA reference
                bands with unverified fixed charges and levies disabled. Previously saved test log
                entries stay intact.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="min-h-[40px] px-4 py-2 text-sm font-medium text-ink bg-surface border border-line-strong rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRestoreDefaults}
                className="min-h-[40px] px-4 py-2 text-sm font-semibold text-white bg-brand hover:bg-brand-hover rounded-lg cursor-pointer"
              >
                Restore Reference
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
