import { useMemo, useState } from 'react';
import { AlertCircle, ArrowRight, BookmarkPlus, Check, Copy } from 'lucide-react';
import { SAMPLE_CONSUMPTIONS_M3 } from '../data/defaultTariffs';
import {
  buildTextSummary,
  calculateStandardBill,
  formatAmount,
  formatNumber,
  hasValidExchangeRate,
} from '../lib/calculator';
import {
  CalculationResult,
  Currency,
  ExchangeRateConfig,
  TariffSchedule,
} from '../types';

interface StandardCalculatorProps {
  schedule: TariffSchedule;
  exchangeRate: ExchangeRateConfig;
  onSaveEstimate: (result: CalculationResult) => void;
  onGoToExchangeRate: () => void;
}

export function StandardCalculator({
  schedule,
  exchangeRate,
  onSaveEstimate,
  onGoToExchangeRate,
}: StandardCalculatorProps) {
  const activeCategories = useMemo(
    () => schedule.standardCategories.filter((c) => c.active),
    [schedule.standardCategories]
  );

  const [categoryId, setCategoryId] = useState<string>(
    activeCategories[0]?.id ?? schedule.standardCategories[0]?.id ?? 'domestic'
  );
  const [previousInput, setPreviousInput] = useState<string>('120');
  const [currentInput, setCurrentInput] = useState<string>('145');
  const [resultCurrency, setResultCurrency] = useState<Currency>('USD');
  const [arrearsInput, setArrearsInput] = useState<string>('0');
  const [arrearsCurrency, setArrearsCurrency] = useState<Currency>('USD');
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [formSubmitted, setFormSubmitted] = useState(false);

  const resolvedCategoryId = activeCategories.some((c) => c.id === categoryId)
    ? categoryId
    : activeCategories[0]?.id ?? '';

  const outcome = useMemo(() => {
    const prev = previousInput.trim() === '' ? NaN : Number(previousInput);
    const curr = currentInput.trim() === '' ? NaN : Number(currentInput);
    const arrears = arrearsInput.trim() === '' ? 0 : Number(arrearsInput);

    return calculateStandardBill({
      schedule,
      exchangeRate,
      categoryId: resolvedCategoryId,
      previousReading: prev,
      currentReading: curr,
      resultCurrency,
      arrearsAmount: arrears,
      arrearsCurrency,
    });
  }, [
    schedule,
    exchangeRate,
    resolvedCategoryId,
    previousInput,
    currentInput,
    resultCurrency,
    arrearsInput,
    arrearsCurrency,
  ]);

  const selectedCategory = schedule.standardCategories.find((c) => c.id === resolvedCategoryId);
  const rateReady = hasValidExchangeRate(exchangeRate);

  const handleApplySample = (m3: number) => {
    const base = Number.isFinite(Number(previousInput)) && Number(previousInput) >= 0 ? Number(previousInput) : 0;
    setPreviousInput(String(base));
    setCurrentInput(String(base + m3));
    setFormSubmitted(true);
  };

  const handleCopySummary = async () => {
    if (!outcome.ok) return;
    const text = buildTextSummary(outcome);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleSave = () => {
    if (!outcome.ok) return;
    onSaveEstimate(outcome);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2200);
  };

  return (
    <div className="space-y-6">
      {/* Intro heading */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">
            Standard Water Bill Calculator
          </h1>
          <p className="text-sm sm:text-base text-ink-muted mt-1.5 max-w-2xl">
            Enter your meter readings to get an independent itemized estimate. Not an official
            ZINWA bill or confirmed December 2026 rate.
          </p>
        </div>
        <div className="text-xs text-ink-subtle shrink-0">
          <span>{schedule.version}</span>
          <span className="mx-1.5" aria-hidden="true">·</span>
          <span>Effective {schedule.effectiveDate}</span>
        </div>
      </div>

      {/* Main 2-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Input Form */}
        <section
          aria-label="Meter reading inputs"
          className="lg:col-span-5 bg-white border border-line rounded-xl p-5 sm:p-6 space-y-5"
        >
          <div>
            <label htmlFor="std-category" className="block text-sm font-semibold text-ink mb-1.5">
              Customer category
            </label>
            <select
              id="std-category"
              value={resolvedCategoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-white border border-line-strong rounded-lg text-ink"
            >
              {activeCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
            {selectedCategory && (
              <p className="text-xs text-ink-subtle mt-1.5">
                {selectedCategory.description}
                {' · '}
                {selectedCategory.method === 'progressive'
                  ? 'Progressive bands'
                  : 'Whole-band rate'}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prev-reading" className="block text-sm font-semibold text-ink mb-1.5">
                Previous reading (m³)
              </label>
              <input
                id="prev-reading"
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={previousInput}
                onChange={(e) => setPreviousInput(e.target.value)}
                placeholder="e.g. 120"
                className="w-full min-h-[44px] px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-line-strong rounded-lg text-ink"
              />
            </div>

            <div>
              <label htmlFor="curr-reading" className="block text-sm font-semibold text-ink mb-1.5">
                Current reading (m³)
              </label>
              <input
                id="curr-reading"
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={currentInput}
                onChange={(e) => setCurrentInput(e.target.value)}
                placeholder="e.g. 145"
                className="w-full min-h-[44px] px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-line-strong rounded-lg text-ink"
              />
            </div>
          </div>

          {/* Quick test consumption buttons */}
          <div>
            <p className="text-xs font-medium text-ink-subtle mb-2">
              Quick test consumption (sets current reading from previous)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_CONSUMPTIONS_M3.map((m3) => {
                const currentDiff =
                  previousInput !== '' && currentInput !== ''
                    ? Number(currentInput) - Number(previousInput)
                    : null;
                const isSelected = currentDiff === m3;
                return (
                  <button
                    key={m3}
                    type="button"
                    onClick={() => handleApplySample(m3)}
                    className={`px-3 py-1.5 min-h-[36px] text-xs font-mono tabular-nums rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'bg-brand-soft border-brand text-brand font-semibold'
                        : 'bg-white border-line text-ink-muted hover:border-line-strong hover:text-ink'
                    }`}
                  >
                    {m3} m³
                  </button>
                );
              })}
            </div>
          </div>

          {/* Result currency selector */}
          <div className="pt-4 border-t border-line">
            <span className="block text-sm font-semibold text-ink mb-2">
              Preferred result currency
            </span>
            <div className="grid grid-cols-2 gap-1 p-1 bg-surface-subtle rounded-lg">
              {(['USD', 'ZiG'] as Currency[]).map((currency) => {
                const active = resultCurrency === currency;
                return (
                  <button
                    key={currency}
                    type="button"
                    onClick={() => setResultCurrency(currency)}
                    className={`min-h-[40px] px-3 py-2 text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-white text-brand shadow-xs'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {currency === 'USD' ? 'USD (US$)' : 'ZiG'}
                  </button>
                );
              })}
            </div>
            {!rateReady && (
              <p className="text-xs text-ink-subtle mt-2">
                No RBZ exchange rate saved yet.{' '}
                <button
                  type="button"
                  onClick={onGoToExchangeRate}
                  className="text-brand font-medium underline underline-offset-2 cursor-pointer"
                >
                  Set rate in Admin
                </button>{' '}
                to calculate in ZiG.
              </p>
            )}
            {rateReady && (
              <p className="text-xs text-ink-subtle mt-2 font-mono tabular-nums">
                Rate: ZiG {formatNumber(exchangeRate.zigPerUsd!, 4)} per US$1
                {exchangeRate.source ? ` · ${exchangeRate.source}` : ''}
                {exchangeRate.effectiveDate ? ` · ${exchangeRate.effectiveDate}` : ''}
              </p>
            )}
          </div>

          {/* Arrears input + currency */}
          <div className="pt-4 border-t border-line">
            <label htmlFor="std-arrears" className="block text-sm font-semibold text-ink mb-1.5">
              Outstanding arrears (optional)
            </label>
            <div className="flex gap-2">
              <input
                id="std-arrears"
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={arrearsInput}
                onChange={(e) => setArrearsInput(e.target.value)}
                placeholder="0.00"
                className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-line-strong rounded-lg text-ink"
              />
              <select
                aria-label="Arrears currency"
                value={arrearsCurrency}
                onChange={(e) => setArrearsCurrency(e.target.value as Currency)}
                className="w-28 min-h-[44px] px-3 py-2.5 text-sm font-medium bg-white border border-line-strong rounded-lg text-ink"
              >
                <option value="USD">USD</option>
                <option value="ZiG">ZiG</option>
              </select>
            </div>
            <p className="text-xs text-ink-subtle mt-1.5">
              If entered in the other currency, arrears are converted using the saved RBZ rate.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setFormSubmitted(true)}
            className="w-full min-h-[46px] px-4 py-2.5 text-sm font-semibold text-white bg-brand hover:bg-brand-hover rounded-lg transition-colors cursor-pointer"
          >
            Calculate Estimated Bill
          </button>
        </section>

        {/* Right: Itemized Estimate */}
        <section
          aria-label="Itemized water bill estimate"
          aria-live="polite"
          className="lg:col-span-7 bg-white border border-line rounded-xl overflow-hidden"
        >
          {!outcome.ok ? (
            <div className="p-6 sm:p-8 space-y-4">
              <div className="flex items-start gap-3 text-danger">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-base font-semibold text-ink">Check your inputs</h2>
                  <p className="text-sm text-ink-muted mt-1">{outcome.error}</p>
                </div>
              </div>
              {outcome.requiresExchangeRate && (
                <button
                  type="button"
                  onClick={onGoToExchangeRate}
                  className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-brand hover:bg-brand-hover rounded-lg transition-colors cursor-pointer"
                >
                  Open Exchange Rate Settings
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          ) : (
            <div>
              {/* Total summary header */}
              <div className="p-5 sm:p-6 bg-brand-soft/60 border-b border-line">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-xs font-semibold text-brand">
                    Independent estimate · Not an official ZINWA bill
                  </p>
                  <p className="text-xs text-ink-muted font-mono tabular-nums">
                    {outcome.categoryName} · {formatNumber(outcome.consumption, 3)} m³
                  </p>
                </div>

                <div className="mt-3 flex flex-wrap items-baseline justify-between gap-4">
                  <div>
                    <p className="text-xs text-ink-muted">Estimated total ({outcome.resultCurrency})</p>
                    <p className="text-3xl sm:text-4xl font-bold tracking-tight font-mono tabular-nums text-ink mt-0.5">
                      {formatAmount(outcome.totalDisplay, outcome.resultCurrency)}
                    </p>
                  </div>

                  {outcome.resultCurrency === 'USD' && outcome.totalZig !== null && (
                    <div className="text-left sm:text-right">
                      <p className="text-xs text-ink-muted">Equivalent in ZiG</p>
                      <p className="text-lg font-semibold font-mono tabular-nums text-ink-muted mt-0.5">
                        {formatAmount(outcome.totalZig, 'ZiG')}
                      </p>
                    </div>
                  )}

                  {outcome.resultCurrency === 'ZiG' && (
                    <div className="text-left sm:text-right">
                      <p className="text-xs text-ink-muted">Equivalent in USD</p>
                      <p className="text-lg font-semibold font-mono tabular-nums text-ink-muted mt-0.5">
                        {formatAmount(outcome.totalUsd, 'USD')}
                      </p>
                    </div>
                  )}
                </div>

                {formSubmitted && (
                  <p className="text-xs text-ink-muted mt-3">
                    Reading: <span className="font-mono tabular-nums">{formatNumber(outcome.previousReading ?? 0, 3)}</span> →{' '}
                    <span className="font-mono tabular-nums">{formatNumber(outcome.currentReading ?? 0, 3)} m³</span>
                    {' · '}
                    Method: {outcome.methodUsed === 'progressive' ? 'Progressive bands' : 'Whole-band rate'}
                  </p>
                )}
              </div>

              {/* Warnings if any */}
              {outcome.warnings.length > 0 && (
                <div className="px-5 sm:px-6 py-3 bg-notice-bg border-b border-notice-border space-y-1">
                  {outcome.warnings.map((warning) => (
                    <p key={warning} className="text-xs text-notice-ink">
                      Note: {warning}
                    </p>
                  ))}
                </div>
              )}

              {/* Tariff band breakdown table */}
              <div className="p-5 sm:p-6 space-y-5">
                <div>
                  <div className="flex items-baseline justify-between gap-2 mb-3">
                    <h2 className="text-sm font-semibold text-ink">Tariff-band breakdown</h2>
                    <span className="text-xs text-ink-subtle">
                      {outcome.methodUsed === 'progressive'
                        ? 'Progressive bands'
                        : 'Whole-band rate'}
                    </span>
                  </div>

                  {outcome.bandLines.length === 0 ? (
                    <p className="text-sm text-ink-muted py-3 border-t border-b border-line">
                      0 m³ used — no water volume charge.
                    </p>
                  ) : (
                    <div className="overflow-x-auto -mx-1 px-1">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-line text-left text-xs font-medium text-ink-subtle">
                            <th className="py-2 pr-3">Band</th>
                            <th className="py-2 px-2 text-right whitespace-nowrap">Volume</th>
                            <th className="py-2 px-2 text-right whitespace-nowrap">Rate (USD)</th>
                            <th className="py-2 pl-2 text-right whitespace-nowrap">
                              Amount ({outcome.resultCurrency})
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {outcome.bandLines.map((line) => (
                            <tr key={line.bandId}>
                              <td className="py-2.5 pr-3 text-ink">{line.label}</td>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums text-ink-muted whitespace-nowrap">
                                {formatNumber(line.unitsM3, 3)} m³
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums text-ink-muted whitespace-nowrap">
                                {formatAmount(line.rateUsd, 'USD')}
                              </td>
                              <td className="py-2.5 pl-2 text-right font-mono tabular-nums font-medium text-ink whitespace-nowrap">
                                {formatAmount(line.amountDisplay, outcome.resultCurrency)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Charges, levies, arrears, and total summary rows */}
                <dl className="border-t border-line divide-y divide-line text-sm">
                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <dt className="text-ink-muted">Fixed charges</dt>
                    <dd className="text-right font-mono tabular-nums text-ink">
                      {outcome.fixedCharges.length === 0 ? (
                        <span className="font-sans text-xs text-ink-subtle">
                          Not configured (disabled)
                        </span>
                      ) : (
                        <div className="space-y-1">
                          {outcome.fixedCharges.map((c) => (
                            <div key={c.id}>
                              <span className="font-sans text-xs text-ink-subtle mr-2">
                                {c.label}
                              </span>
                              {formatAmount(c.amountDisplay, outcome.resultCurrency)}
                            </div>
                          ))}
                        </div>
                      )}
                    </dd>
                  </div>

                  {outcome.minimumAdjustment && (
                    <div className="py-2.5 flex items-baseline justify-between gap-4">
                      <dt>
                        <span className="text-ink">{outcome.minimumAdjustment.label}</span>
                        <span className="block text-xs text-ink-subtle">
                          {outcome.minimumAdjustment.detail}
                        </span>
                      </dt>
                      <dd className="font-mono tabular-nums text-ink whitespace-nowrap">
                        {formatAmount(
                          outcome.minimumAdjustment.amountDisplay,
                          outcome.resultCurrency
                        )}
                      </dd>
                    </div>
                  )}

                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <dt className="text-ink-muted">Levies</dt>
                    <dd className="text-right font-mono tabular-nums text-ink">
                      {outcome.levies.length === 0 ? (
                        <span className="font-sans text-xs text-ink-subtle">
                          Not configured (disabled)
                        </span>
                      ) : (
                        <div className="space-y-1">
                          {outcome.levies.map((l) => (
                            <div key={l.id}>
                              <span className="font-sans text-xs text-ink-subtle mr-2">
                                {l.label} ({l.detail})
                              </span>
                              {formatAmount(l.amountDisplay, outcome.resultCurrency)}
                            </div>
                          ))}
                        </div>
                      )}
                    </dd>
                  </div>

                  <div className="py-2.5 flex items-baseline justify-between gap-4 font-semibold">
                    <dt className="text-ink">Water subtotal</dt>
                    <dd className="font-mono tabular-nums text-ink whitespace-nowrap">
                      {formatAmount(outcome.subtotalDisplay, outcome.resultCurrency)}
                    </dd>
                  </div>

                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <dt>
                      <span className="text-ink-muted">Outstanding arrears</span>
                      {outcome.arrearsOriginal > 0 &&
                        outcome.arrearsCurrency !== outcome.resultCurrency && (
                          <span className="block text-xs text-ink-subtle">
                            Converted from{' '}
                            {formatAmount(outcome.arrearsOriginal, outcome.arrearsCurrency)}
                          </span>
                        )}
                    </dt>
                    <dd className="font-mono tabular-nums text-ink whitespace-nowrap">
                      {formatAmount(outcome.arrearsDisplay, outcome.resultCurrency)}
                    </dd>
                  </div>

                  <div className="py-3 flex items-baseline justify-between gap-4 text-base font-bold">
                    <dt className="text-ink">Estimated total ({outcome.resultCurrency})</dt>
                    <dd className="font-mono tabular-nums text-brand whitespace-nowrap">
                      {formatAmount(outcome.totalDisplay, outcome.resultCurrency)}
                    </dd>
                  </div>
                </dl>

                {/* Currency & tariff reference note */}
                <div className="pt-2 border-t border-line text-xs text-ink-subtle space-y-1 leading-relaxed">
                  <p>
                    Tariff version: <span className="text-ink-muted">{outcome.tariffVersion}</span>{' '}
                    · Effective date:{' '}
                    <span className="text-ink-muted">{outcome.tariffEffectiveDate}</span>
                  </p>
                  {outcome.exchangeRate?.zigPerUsd ? (
                    <p>
                      Exchange rate:{' '}
                      <span className="font-mono tabular-nums text-ink-muted">
                        ZiG {formatNumber(outcome.exchangeRate.zigPerUsd, 4)} = US$1.00
                      </span>
                      {outcome.exchangeRate.source ? ` · Source: ${outcome.exchangeRate.source}` : ''}
                      {outcome.exchangeRate.effectiveDate
                        ? ` · Date: ${outcome.exchangeRate.effectiveDate}`
                        : ''}
                    </p>
                  ) : (
                    <p>Currency conversion: Not applied (showing USD reference rates).</p>
                  )}
                  <p>
                    This is an independent estimate based on the published 1 June 2023 reference
                    schedule. It is not confirmed as the current December 2026 rate and is not an
                    official ZINWA bill.
                  </p>
                </div>

                {/* Actions */}
                <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={handleSave}
                    className="flex-1 inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 text-sm font-semibold text-white bg-brand hover:bg-brand-hover rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {savedNotice ? (
                      <>
                        <Check className="w-4 h-4" />
                        Saved to Test Log
                      </>
                    ) : (
                      <>
                        <BookmarkPlus className="w-4 h-4" />
                        Save to Test Log
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleCopySummary}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 text-sm font-semibold text-ink bg-white border border-line-strong hover:bg-surface-subtle rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {copied ? (
                      <>
                        <Check className="w-4 h-4 text-ok" />
                        Copied Summary
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        Copy Text Summary
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
