import { useMemo, useState } from 'react';
import { AlertCircle, ArrowRight, BookmarkPlus, Check, Copy } from 'lucide-react';
import {
  buildTextSummary,
  calculateRawWaterBill,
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

interface RawWaterCalculatorProps {
  schedule: TariffSchedule;
  exchangeRate: ExchangeRateConfig;
  onSaveEstimate: (result: CalculationResult) => void;
  onGoToExchangeRate: () => void;
}

export function RawWaterCalculator({
  schedule,
  exchangeRate,
  onSaveEstimate,
  onGoToExchangeRate,
}: RawWaterCalculatorProps) {
  const activeCategories = useMemo(
    () => schedule.rawWaterCategories.filter((c) => c.active),
    [schedule.rawWaterCategories]
  );

  const [categoryId, setCategoryId] = useState<string>(
    activeCategories[0]?.id ?? schedule.rawWaterCategories[0]?.id ?? 'raw-industry'
  );
  const [volumeInput, setVolumeInput] = useState<string>('10');
  const [resultCurrency, setResultCurrency] = useState<Currency>('USD');
  const [arrearsInput, setArrearsInput] = useState<string>('0');
  const [arrearsCurrency, setArrearsCurrency] = useState<Currency>('USD');
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const resolvedCategoryId = activeCategories.some((c) => c.id === categoryId)
    ? categoryId
    : activeCategories[0]?.id ?? '';

  const outcome = useMemo(() => {
    const volumeMl = volumeInput.trim() === '' ? NaN : Number(volumeInput);
    const arrears = arrearsInput.trim() === '' ? 0 : Number(arrearsInput);
    return calculateRawWaterBill({
      schedule,
      exchangeRate,
      categoryId: resolvedCategoryId,
      volumeMl,
      resultCurrency,
      arrearsAmount: arrears,
      arrearsCurrency,
    });
  }, [
    schedule,
    exchangeRate,
    resolvedCategoryId,
    volumeInput,
    resultCurrency,
    arrearsInput,
    arrearsCurrency,
  ]);

  const rateReady = hasValidExchangeRate(exchangeRate);

  const handleSave = () => {
    if (!outcome.ok) return;
    onSaveEstimate(outcome);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2200);
  };

  const handleCopy = async () => {
    if (!outcome.ok) return;
    try {
      await navigator.clipboard.writeText(buildTextSummary(outcome));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">
            Raw Water Calculator
          </h1>
          <p className="text-sm sm:text-base text-ink-muted mt-1.5 max-w-2xl">
            Separate calculator for raw water measured in million litres (ML), using published
            1 June 2023 reference rates.
          </p>
        </div>
        <div className="text-xs text-ink-subtle shrink-0">
          <span>{schedule.version}</span>
          <span className="mx-1.5" aria-hidden="true">·</span>
          <span>Effective {schedule.effectiveDate}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form */}
        <section
          aria-label="Raw water inputs"
          className="lg:col-span-5 bg-surface border border-line rounded-xl p-5 sm:p-6 space-y-5"
        >
          <div>
            <label htmlFor="raw-category" className="block text-sm font-semibold text-ink mb-1.5">
              Raw water category
            </label>
            <select
              id="raw-category"
              value={resolvedCategoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-surface border border-line-strong rounded-lg text-ink"
            >
              {activeCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name} ({formatAmount(cat.rateUsdPerMl, 'USD')} / ML)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="raw-volume" className="block text-sm font-semibold text-ink mb-1.5">
              Water volume (million litres)
            </label>
            <input
              id="raw-volume"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={volumeInput}
              onChange={(e) => setVolumeInput(e.target.value)}
              placeholder="e.g. 10"
              className="w-full min-h-[44px] px-3.5 py-2.5 text-sm font-mono tabular-nums bg-surface border border-line-strong rounded-lg text-ink"
            />
            <p className="text-xs text-ink-subtle mt-1.5">
              1 million litres (ML) equals 1,000 m³.
            </p>
          </div>

          <div className="pt-4 border-t border-line">
            <span className="block text-sm font-semibold text-ink mb-2">
              Preferred result currency
            </span>
            <div className="grid grid-cols-2 gap-1 p-1 bg-surface-subtle rounded-lg">
              {(['USD', 'ZiG'] as Currency[]).map((currency) => (
                <button
                  key={currency}
                  type="button"
                  onClick={() => setResultCurrency(currency)}
                  className={`min-h-[40px] px-3 py-2 text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    resultCurrency === currency
                      ? 'bg-surface text-brand shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {currency === 'USD' ? 'USD (US$)' : 'ZiG'}
                </button>
              ))}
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
          </div>

          <div className="pt-4 border-t border-line">
            <label htmlFor="raw-arrears" className="block text-sm font-semibold text-ink mb-1.5">
              Outstanding arrears (optional)
            </label>
            <div className="flex gap-2">
              <input
                id="raw-arrears"
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={arrearsInput}
                onChange={(e) => setArrearsInput(e.target.value)}
                placeholder="0.00"
                className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2.5 text-sm font-mono tabular-nums bg-surface border border-line-strong rounded-lg text-ink"
              />
              <select
                aria-label="Raw water arrears currency"
                value={arrearsCurrency}
                onChange={(e) => setArrearsCurrency(e.target.value as Currency)}
                className="w-28 min-h-[44px] px-3 py-2.5 text-sm font-medium bg-surface border border-line-strong rounded-lg text-ink"
              >
                <option value="USD">USD</option>
                <option value="ZiG">ZiG</option>
              </select>
            </div>
          </div>
        </section>

        {/* Result + Rate Reference Table */}
        <div className="lg:col-span-7 space-y-6">
          <section
            aria-label="Raw water estimate"
            aria-live="polite"
            className="bg-surface border border-line rounded-xl overflow-hidden"
          >
            {!outcome.ok ? (
              <div className="p-6 space-y-4">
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
                <div className="p-5 sm:p-6 bg-brand-soft/60 border-b border-line">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-xs font-semibold text-brand">
                      Independent raw water estimate · Not an official ZINWA bill
                    </p>
                    <p className="text-xs text-ink-muted font-mono tabular-nums">
                      {outcome.categoryName} · {formatNumber(outcome.consumption, 3)} ML
                    </p>
                  </div>
                  <div className="mt-3 flex flex-wrap items-baseline justify-between gap-4">
                    <div>
                      <p className="text-xs text-ink-muted">
                        Estimated total ({outcome.resultCurrency})
                      </p>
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
                </div>

                <div className="p-5 sm:p-6 space-y-4">
                  <dl className="divide-y divide-line text-sm">
                    <div className="py-2.5 flex items-baseline justify-between gap-4">
                      <dt className="text-ink-muted">
                        {formatNumber(outcome.consumption, 3)} ML ×{' '}
                        {formatAmount(outcome.rawRateUsdPerMl ?? 0, 'USD')} per ML
                      </dt>
                      <dd className="font-mono tabular-nums font-medium text-ink whitespace-nowrap">
                        {formatAmount(outcome.waterChargeUsd, 'USD')}
                      </dd>
                    </div>

                    {outcome.fixedCharges.map((c) => (
                      <div key={c.id} className="py-2.5 flex items-baseline justify-between gap-4">
                        <dt className="text-ink-muted">{c.label}</dt>
                        <dd className="font-mono tabular-nums text-ink whitespace-nowrap">
                          {formatAmount(c.amountDisplay, outcome.resultCurrency)}
                        </dd>
                      </div>
                    ))}

                    {outcome.levies.map((l) => (
                      <div key={l.id} className="py-2.5 flex items-baseline justify-between gap-4">
                        <dt className="text-ink-muted">
                          {l.label} ({l.detail})
                        </dt>
                        <dd className="font-mono tabular-nums text-ink whitespace-nowrap">
                          {formatAmount(l.amountDisplay, outcome.resultCurrency)}
                        </dd>
                      </div>
                    ))}

                    <div className="py-2.5 flex items-baseline justify-between gap-4 font-semibold">
                      <dt className="text-ink">Raw water subtotal</dt>
                      <dd className="font-mono tabular-nums text-ink whitespace-nowrap">
                        {formatAmount(outcome.subtotalDisplay, outcome.resultCurrency)}
                      </dd>
                    </div>

                    <div className="py-2.5 flex items-baseline justify-between gap-4">
                      <dt className="text-ink-muted">Outstanding arrears</dt>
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

                  <p className="text-xs text-ink-subtle leading-relaxed pt-2 border-t border-line">
                    Tariff version: {outcome.tariffVersion} · Effective {outcome.tariffEffectiveDate}.
                    Published 1 June 2023 reference rates — not confirmed December 2026 rates.
                  </p>

                  <div className="flex flex-col sm:flex-row gap-2.5">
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
                      onClick={handleCopy}
                      className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 text-sm font-semibold text-ink bg-surface border border-line-strong hover:bg-surface-subtle rounded-lg transition-colors cursor-pointer whitespace-nowrap"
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

          {/* Compact active raw water rate schedule */}
          <section className="bg-surface border border-line rounded-xl p-5 sm:p-6">
            <h2 className="text-sm font-semibold text-ink mb-3">
              Active raw water rate table (USD per million litres)
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs font-medium text-ink-subtle">
                    <th className="py-2 pr-4">Category</th>
                    <th className="py-2 text-right whitespace-nowrap">USD / ML</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {activeCategories.map((cat) => (
                    <tr
                      key={cat.id}
                      onClick={() => setCategoryId(cat.id)}
                      className={`cursor-pointer transition-colors ${
                        cat.id === resolvedCategoryId
                          ? 'bg-brand-soft/60'
                          : 'hover:bg-surface-subtle'
                      }`}
                    >
                      <td className="py-2.5 pr-4 text-ink font-medium">{cat.name}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-ink whitespace-nowrap">
                        {formatAmount(cat.rateUsdPerMl, 'USD')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
