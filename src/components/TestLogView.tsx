import { useMemo, useState } from 'react';
import { Download, Pencil, Search, Trash2, X } from 'lucide-react';
import {
  exportTestLogToCsv,
  formatAmount,
  formatNumber,
  roundMoney,
} from '../lib/calculator';
import { TestLogEntry } from '../types';

interface TestLogViewProps {
  entries: TestLogEntry[];
  activeTariffVersion: string;
  onUpdateEntry: (id: string, patch: Pick<TestLogEntry, 'actualAmount' | 'actualBillDate' | 'notes'>) => void;
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
  onGoToCalculator: () => void;
}

type TypeFilter = 'all' | 'standard' | 'raw';

export function TestLogView({
  entries,
  activeTariffVersion,
  onUpdateEntry,
  onDeleteEntry,
  onClearAll,
  onGoToCalculator,
}: TestLogViewProps) {
  const [filter, setFilter] = useState<TypeFilter>('all');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<TestLogEntry | null>(null);
  const [actualInput, setActualInput] = useState('');
  const [billDateInput, setBillDateInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((entry) => {
      if (filter !== 'all' && entry.waterType !== filter) return false;
      if (!q) return true;
      return (
        entry.categoryName.toLowerCase().includes(q) ||
        entry.tariffVersion.toLowerCase().includes(q) ||
        entry.notes.toLowerCase().includes(q)
      );
    });
  }, [entries, filter, query]);

  const stats = useMemo(() => {
    const compared = entries.filter(
      (e) => e.actualAmount !== null && Number.isFinite(e.actualAmount) && e.actualAmount > 0
    );
    const avgAbsPct =
      compared.length > 0
        ? compared.reduce((sum, e) => {
            const pct = Math.abs(((e.estimatedAmount - e.actualAmount!) / e.actualAmount!) * 100);
            return sum + pct;
          }, 0) / compared.length
        : null;
    return {
      total: entries.length,
      comparedCount: compared.length,
      avgAbsPct,
    };
  }, [entries]);

  const openEditor = (entry: TestLogEntry) => {
    setEditing(entry);
    setActualInput(entry.actualAmount !== null ? String(entry.actualAmount) : '');
    setBillDateInput(entry.actualBillDate);
    setNotesInput(entry.notes);
  };

  const handleSaveComparison = () => {
    if (!editing) return;
    const trimmed = actualInput.trim();
    const parsed = trimmed === '' ? null : Number(trimmed);
    if (parsed !== null && (!Number.isFinite(parsed) || parsed < 0)) return;
    onUpdateEntry(editing.id, {
      actualAmount: parsed !== null ? roundMoney(parsed) : null,
      actualBillDate: billDateInput,
      notes: notesInput.trim(),
    });
    setEditing(null);
  };

  const handleExportCsv = () => {
    if (filteredEntries.length === 0) return;
    const csv = exportTestLogToCsv(filteredEntries);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const today = new Date().toISOString().slice(0, 10);
    link.setAttribute('download', `zinwa-water-bill-test-log-${today}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const computeVariance = (entry: TestLogEntry) => {
    if (entry.actualAmount === null || !Number.isFinite(entry.actualAmount)) {
      return { diff: null, pct: null };
    }
    const diff = roundMoney(entry.estimatedAmount - entry.actualAmount);
    const pct =
      entry.actualAmount === 0
        ? null
        : Math.round(((diff / entry.actualAmount) * 100 + Number.EPSILON) * 10) / 10;
    return { diff, pct };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">
            Prototype Test Log
          </h1>
          <p className="text-sm sm:text-base text-ink-muted mt-1.5 max-w-2xl">
            Compare saved independent estimates against actual ZINWA bills. Stored locally in your
            browser with each entry’s tariff version and exchange rate snapshot preserved.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredEntries.length === 0}
            className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 text-sm font-semibold text-white bg-brand hover:bg-brand-hover disabled:opacity-45 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          {entries.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="min-h-[42px] px-3.5 py-2 text-sm font-medium text-danger bg-surface border border-line hover:bg-danger-bg rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Clear Log
            </button>
          )}
        </div>
      </div>

      {/* Summary metrics strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-surface border border-line rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-line overflow-hidden">
        <div className="p-4 sm:p-5">
          <p className="text-xs text-ink-subtle">Saved estimates</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-ink mt-1">{stats.total}</p>
        </div>
        <div className="p-4 sm:p-5 border-l border-line lg:border-l-0">
          <p className="text-xs text-ink-subtle">Compared with actual</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-ink mt-1">
            {stats.comparedCount}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-ink-subtle">Avg absolute variance</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-ink mt-1">
            {stats.avgAbsPct !== null ? `${stats.avgAbsPct.toFixed(1)}%` : '—'}
          </p>
        </div>
        <div className="p-4 sm:p-5 border-l border-line lg:border-l-0">
          <p className="text-xs text-ink-subtle">Active tariff version</p>
          <p className="text-sm font-semibold text-ink mt-2 truncate">{activeTariffVersion}</p>
        </div>
      </div>

      {/* Filter & search */}
      {entries.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-surface-subtle rounded-lg self-start">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'standard', label: 'Standard' },
                { id: 'raw', label: 'Raw Water' },
              ] as { id: TypeFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3.5 py-1.5 min-h-[36px] text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  filter === tab.id ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter category, version, or note"
              className="w-full min-h-[42px] pl-9 pr-3 py-2 text-sm bg-surface border border-line-strong rounded-lg text-ink"
            />
          </div>
        </div>
      )}

      {/* Empty state */}
      {entries.length === 0 ? (
        <div className="bg-surface border border-line rounded-xl p-8 sm:p-12 text-center space-y-3">
          <h2 className="text-lg font-semibold text-ink">No saved calculations yet</h2>
          <p className="text-sm text-ink-muted max-w-md mx-auto">
            Run an estimate in the Standard Water or Raw Water calculator, then click “Save to Test
            Log” to compare it against an actual ZINWA bill.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onGoToCalculator}
              className="px-4 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-brand hover:bg-brand-hover rounded-lg transition-colors cursor-pointer"
            >
              Open Calculator
            </button>
          </div>
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="bg-surface border border-line rounded-xl p-8 text-center">
          <p className="text-sm text-ink-muted">No saved estimates match your current filter.</p>
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden md:block bg-surface border border-line rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line bg-surface-subtle/60 text-left text-xs font-semibold text-ink-subtle">
                  <th className="py-3 px-4">Category &amp; Date</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Consumption</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Estimated</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Actual</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Diff (Est − Act)</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">% Diff</th>
                  <th className="py-3 px-3">Tariff Version</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredEntries.map((entry) => {
                  const { diff, pct } = computeVariance(entry);
                  const dateLabel = new Date(entry.createdAt).toLocaleDateString('en-ZW', {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                  });
                  const pctClass =
                    pct === null
                      ? 'text-ink-subtle'
                      : Math.abs(pct) <= 2
                        ? 'text-ok font-semibold'
                        : Math.abs(pct) <= 10
                          ? 'text-warn font-semibold'
                          : 'text-danger font-semibold';

                  return (
                    <tr key={entry.id} className="hover:bg-surface-subtle/40 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-ink">{entry.categoryName}</div>
                        {(entry.customerName || entry.accountNumber) && (
                          <div className="text-xs text-ink-muted mt-0.5 truncate max-w-[220px]">
                            {[
                              entry.customerName,
                              entry.accountNumber ? `Acct ${entry.accountNumber}` : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}
                        <div className="text-xs text-ink-subtle mt-0.5">
                          {entry.waterType === 'raw' ? 'Raw water' : 'Standard water'} · {dateLabel}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-ink whitespace-nowrap">
                        {formatNumber(entry.consumption, 3)} {entry.unit}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-ink whitespace-nowrap">
                        {formatAmount(entry.estimatedAmount, entry.resultCurrency)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-ink whitespace-nowrap">
                        {entry.actualAmount !== null
                          ? formatAmount(entry.actualAmount, entry.resultCurrency)
                          : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap text-ink-muted">
                        {diff !== null
                          ? `${diff > 0 ? '+' : ''}${formatAmount(diff, entry.resultCurrency)}`
                          : '—'}
                      </td>
                      <td className={`py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap ${pctClass}`}>
                        {pct !== null ? `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%` : '—'}
                      </td>
                      <td className="py-3 px-3 text-xs text-ink-muted max-w-[180px] truncate">
                        {entry.tariffVersion}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditor(entry)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-brand hover:bg-brand-soft rounded-md transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            {entry.actualAmount !== null ? 'Edit' : 'Add actual'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteEntry(entry.id)}
                            aria-label={`Delete ${entry.categoryName} entry`}
                            className="p-1.5 text-ink-subtle hover:text-danger hover:bg-danger-bg rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden space-y-3">
            {filteredEntries.map((entry) => {
              const { diff, pct } = computeVariance(entry);
              const dateLabel = new Date(entry.createdAt).toLocaleDateString('en-ZW', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
              });
              return (
                <article
                  key={entry.id}
                  className="bg-surface border border-line rounded-xl p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-ink">{entry.categoryName}</h3>
                      {(entry.customerName || entry.accountNumber) && (
                        <p className="text-xs text-ink-muted mt-0.5 truncate">
                          {[
                            entry.customerName,
                            entry.accountNumber ? `Acct ${entry.accountNumber}` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                      <p className="text-xs text-ink-subtle mt-0.5">
                        {entry.waterType === 'raw' ? 'Raw water' : 'Standard'} · {dateLabel} ·{' '}
                        {entry.tariffVersion}
                      </p>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-ink-muted whitespace-nowrap">
                      {formatNumber(entry.consumption, 3)} {entry.unit}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-line text-xs">
                    <div>
                      <span className="text-ink-subtle block">Estimated</span>
                      <span className="font-mono tabular-nums font-semibold text-ink text-sm">
                        {formatAmount(entry.estimatedAmount, entry.resultCurrency)}
                      </span>
                    </div>
                    <div>
                      <span className="text-ink-subtle block">Actual bill</span>
                      <span className="font-mono tabular-nums font-semibold text-ink text-sm">
                        {entry.actualAmount !== null
                          ? formatAmount(entry.actualAmount, entry.resultCurrency)
                          : 'Not entered'}
                      </span>
                    </div>
                    <div>
                      <span className="text-ink-subtle block">Difference (Est − Act)</span>
                      <span className="font-mono tabular-nums text-ink">
                        {diff !== null
                          ? `${diff > 0 ? '+' : ''}${formatAmount(diff, entry.resultCurrency)}`
                          : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-ink-subtle block">Percentage diff</span>
                      <span className="font-mono tabular-nums text-ink">
                        {pct !== null ? `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%` : '—'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-line">
                    <button
                      type="button"
                      onClick={() => openEditor(entry)}
                      className="flex-1 min-h-[40px] px-3 py-2 text-xs font-semibold text-brand bg-brand-soft hover:bg-brand-soft/80 rounded-lg transition-colors cursor-pointer"
                    >
                      {entry.actualAmount !== null ? 'Edit Actual Bill' : 'Compare With Actual Bill'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(entry.id)}
                      aria-label={`Delete ${entry.categoryName} entry`}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center text-ink-subtle hover:text-danger border border-line rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      {/* Comparison edit modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink/45 backdrop-blur-[2px] p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="compare-modal-title"
          onClick={() => setEditing(null)}
        >
          <div
            className="w-full sm:max-w-lg bg-surface rounded-t-2xl sm:rounded-xl border border-line overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-line">
              <div>
                <h2 id="compare-modal-title" className="text-base font-bold text-ink">
                  Compare With Actual ZINWA Bill
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  {editing.categoryName} · {formatNumber(editing.consumption, 3)} {editing.unit} ·
                  Estimated {formatAmount(editing.estimatedAmount, editing.resultCurrency)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Close modal"
                className="min-w-[40px] min-h-[40px] -mr-2 flex items-center justify-center text-ink-muted hover:text-ink rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <label htmlFor="actual-amount" className="block text-sm font-semibold text-ink mb-1.5">
                  Actual bill amount ({editing.resultCurrency})
                </label>
                <input
                  id="actual-amount"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  value={actualInput}
                  onChange={(e) => setActualInput(e.target.value)}
                  placeholder="Enter total on actual bill"
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-sm font-mono tabular-nums bg-surface border border-line-strong rounded-lg text-ink"
                />
              </div>

              <div>
                <label htmlFor="actual-date" className="block text-sm font-semibold text-ink mb-1.5">
                  Actual bill date (optional)
                </label>
                <input
                  id="actual-date"
                  type="date"
                  value={billDateInput}
                  onChange={(e) => setBillDateInput(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-surface border border-line-strong rounded-lg text-ink"
                />
              </div>

              <div>
                <label htmlFor="comparison-notes" className="block text-sm font-semibold text-ink mb-1.5">
                  Notes (optional)
                </label>
                <textarea
                  id="comparison-notes"
                  rows={3}
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  placeholder="e.g. Fixed charge appeared on bill, or rate differs from 2023 reference"
                  className="w-full px-3.5 py-2.5 text-sm bg-surface border border-line-strong rounded-lg text-ink resize-y"
                />
              </div>

              {/* Frozen snapshot info */}
              <div className="pt-3 border-t border-line text-xs text-ink-subtle space-y-1">
                <p>
                  Frozen tariff version: <span className="text-ink-muted">{editing.tariffVersion}</span>{' '}
                  (effective {editing.tariffEffectiveDate})
                </p>
                <p>
                  Method:{' '}
                  <span className="text-ink-muted">
                    {editing.methodUsed === 'progressive'
                      ? 'Progressive bands'
                      : editing.methodUsed === 'whole-band'
                        ? 'Whole-band rate'
                        : 'Flat rate per ML'}
                  </span>
                </p>
                {editing.exchangeRateSnapshot?.zigPerUsd ? (
                  <p>
                    Frozen RBZ rate:{' '}
                    <span className="font-mono tabular-nums text-ink-muted">
                      ZiG {formatNumber(editing.exchangeRateSnapshot.zigPerUsd, 4)} / US$1
                    </span>
                    {editing.exchangeRateSnapshot.source
                      ? ` (${editing.exchangeRateSnapshot.source})`
                      : ''}
                    {editing.exchangeRateSnapshot.effectiveDate
                      ? ` · ${editing.exchangeRateSnapshot.effectiveDate}`
                      : ''}
                  </p>
                ) : (
                  <p>Frozen RBZ rate: None (USD only)</p>
                )}
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-line bg-surface-subtle flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="min-h-[42px] px-4 py-2 text-sm font-medium text-ink bg-surface border border-line-strong rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveComparison}
                className="min-h-[42px] px-4 py-2 text-sm font-semibold text-white bg-brand hover:bg-brand-hover rounded-lg cursor-pointer"
              >
                Save Comparison
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear log confirm modal */}
      {confirmClearOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmClearOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-surface rounded-xl border border-line p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h2 className="text-base font-bold text-ink">Clear all test log entries?</h2>
              <p className="text-sm text-ink-muted mt-1">
                This removes all {entries.length} locally saved calculations. Export CSV first if
                you want to keep a copy.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="min-h-[40px] px-4 py-2 text-sm font-medium text-ink bg-surface border border-line-strong rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setConfirmClearOpen(false);
                }}
                className="min-h-[40px] px-4 py-2 text-sm font-semibold text-white bg-danger hover:opacity-90 rounded-lg cursor-pointer"
              >
                Clear Log
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
