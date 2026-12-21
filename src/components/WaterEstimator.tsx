import { useEffect, useMemo, useRef, useState } from 'react';
import { BookmarkPlus, Check } from 'lucide-react';
import { calculateStandardBill, formatAmount, roundMoney } from '../lib/calculator';
import {
  CalculationResult,
  Currency,
  ExchangeRateConfig,
  TariffSchedule,
} from '../types';
import { PaySheet } from './PaySheet';

interface WaterEstimatorProps {
  schedule: TariffSchedule;
  exchangeRate: ExchangeRateConfig;
  onUpdateExchangeRate: (rate: ExchangeRateConfig) => void;
  onSaveEstimate: (result: CalculationResult) => void;
}

const PREFS_KEY = 'wbe_v1';

function loadPrefs(): { cat?: string; cur?: Currency; fx?: string } {
  try {
    return JSON.parse(window.localStorage.getItem(PREFS_KEY) || '{}');
  } catch {
    return {};
  }
}

function savePrefs(prefs: { cat: string; cur: Currency; fx: string }) {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export function WaterEstimator({
  schedule,
  exchangeRate,
  onUpdateExchangeRate,
  onSaveEstimate,
}: WaterEstimatorProps) {
  const activeCategories = useMemo(
    () => schedule.standardCategories.filter((c) => c.active),
    [schedule.standardCategories]
  );

  const initialPrefs = useMemo(() => loadPrefs(), []);

  const [categoryId, setCategoryId] = useState<string>(() => {
    if (initialPrefs.cat && activeCategories.some((c) => c.id === initialPrefs.cat || c.name === initialPrefs.cat)) {
      const match = activeCategories.find((c) => c.id === initialPrefs.cat || c.name === initialPrefs.cat);
      if (match) return match.id;
    }
    return activeCategories[0]?.id ?? 'domestic';
  });
  const [prevInput, setPrevInput] = useState<string>('');
  const [currInput, setCurrInput] = useState<string>('');
  const [currency, setCurrency] = useState<Currency>(
    initialPrefs.cur === 'ZiG' ? 'ZiG' : 'USD'
  );
  const [fxInput, setFxInput] = useState<string>(() => {
    if (exchangeRate.zigPerUsd !== null && exchangeRate.zigPerUsd > 0) {
      return String(exchangeRate.zigPerUsd);
    }
    return initialPrefs.fx ?? '';
  });
  const [arrearsInput, setArrearsInput] = useState<string>('');
  const [otherInput, setOtherInput] = useState<string>('');
  const [billConsInput, setBillConsInput] = useState<string>('');
  const [monthsInput, setMonthsInput] = useState<string>('1');
  const [customerNameInput, setCustomerNameInput] = useState<string>('');
  const [accountNumberInput, setAccountNumberInput] = useState<string>('');
  const [includeIdentityOnShare, setIncludeIdentityOnShare] = useState<boolean>(false);
  const [payOpen, setPayOpen] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // Sync when Admin updates the exchange rate
  useEffect(() => {
    if (exchangeRate.zigPerUsd !== null && exchangeRate.zigPerUsd > 0) {
      setFxInput(String(exchangeRate.zigPerUsd));
    }
  }, [exchangeRate.zigPerUsd]);

  const resolvedCategoryId = activeCategories.some((c) => c.id === categoryId)
    ? categoryId
    : activeCategories[0]?.id ?? '';

  const selectedCategory = activeCategories.find((c) => c.id === resolvedCategoryId);

  useEffect(() => {
    savePrefs({
      cat: resolvedCategoryId,
      cur: currency,
      fx: fxInput,
    });
  }, [resolvedCategoryId, currency, fxInput]);

  const effectiveRate: ExchangeRateConfig = useMemo(() => {
    const trimmed = fxInput.trim();
    const parsed = trimmed === '' ? null : Number(trimmed);
    if (parsed !== null && Number.isFinite(parsed) && parsed > 0) {
      return {
        zigPerUsd: parsed,
        source: exchangeRate.source || 'Entered in estimator',
        effectiveDate: exchangeRate.effectiveDate || new Date().toISOString().slice(0, 10),
        updatedAt: exchangeRate.updatedAt || new Date().toISOString(),
      };
    }
    return exchangeRate;
  }, [fxInput, exchangeRate]);

  const handleFxChange = (value: string) => {
    setFxInput(value);
    const trimmed = value.trim();
    const parsed = trimmed === '' ? null : Number(trimmed);
    if (parsed !== null && Number.isFinite(parsed) && parsed > 0) {
      onUpdateExchangeRate({
        zigPerUsd: parsed,
        source: exchangeRate.source || 'Entered in estimator',
        effectiveDate: exchangeRate.effectiveDate || new Date().toISOString().slice(0, 10),
        updatedAt: new Date().toISOString(),
      });
    }
  };

  const hasReadings = prevInput.trim() !== '' && currInput.trim() !== '';

  const outcome = useMemo(() => {
    if (!hasReadings) return null;
    const prev = Number(prevInput);
    const curr = Number(currInput);
    const arrears = arrearsInput.trim() === '' ? 0 : Number(arrearsInput);
    const other = otherInput.trim() === '' ? 0 : Number(otherInput);
    const printedCons = billConsInput.trim() === '' ? null : Number(billConsInput);
    const months = monthsInput.trim() === '' ? 1 : Number(monthsInput);

    return calculateStandardBill({
      schedule,
      exchangeRate: effectiveRate,
      categoryId: resolvedCategoryId,
      previousReading: prev,
      currentReading: curr,
      resultCurrency: currency,
      arrearsAmount: arrears,
      arrearsCurrency: 'USD',
      otherChargesUsd: other,
      printedConsumption: printedCons,
      billingMonths: months,
      customerName: customerNameInput,
      accountNumber: accountNumberInput,
    });
  }, [
    hasReadings,
    prevInput,
    currInput,
    arrearsInput,
    otherInput,
    billConsInput,
    monthsInput,
    customerNameInput,
    accountNumberInput,
    schedule,
    effectiveRate,
    resolvedCategoryId,
    currency,
  ]);

  // Animated count-up for total figure
  const [displayedTotal, setDisplayedTotal] = useState<number>(0);
  const prevShownRef = useRef<number>(0);

  useEffect(() => {
    if (!outcome || !outcome.ok) return;
    const target = outcome.totalDisplay;
    const startVal = prevShownRef.current;
    const diff = target - startVal;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || Math.abs(diff) < 0.01) {
      prevShownRef.current = target;
      setDisplayedTotal(target);
      return;
    }

    let frameId = 0;
    const startTime = performance.now();
    const duration = 450;

    const tick = (now: number) => {
      const k = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - k, 3);
      const current = startVal + diff * eased;
      prevShownRef.current = current;
      setDisplayedTotal(current);
      if (k < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        prevShownRef.current = target;
        setDisplayedTotal(target);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [outcome?.ok ? outcome.totalDisplay : null]);

  const handleSave = () => {
    if (!outcome || !outcome.ok) return;
    onSaveEstimate(outcome);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2200);
  };

  const maxBandAmount =
    outcome && outcome.ok
      ? Math.max(...outcome.bandLines.map((l) => l.amountDisplay), 0.01)
      : 0.01;

  const hasIdentity = Boolean(
    outcome && outcome.ok && (outcome.customerName || outcome.accountNumber)
  );

  const shareIdentityPrefix =
    includeIdentityOnShare && outcome && outcome.ok && hasIdentity
      ? `${[outcome.customerName, outcome.accountNumber ? `Acct ${outcome.accountNumber}` : '']
          .filter(Boolean)
          .join(' · ')} — `
      : '';

  const waHref =
    outcome && outcome.ok
      ? `https://wa.me/?text=${encodeURIComponent(
          `${shareIdentityPrefix}My estimated water bill (${outcome.categoryName}, ${outcome.consumption.toFixed(2)} m³): ${formatAmount(
            outcome.totalDisplay,
            currency
          )}. Independent estimate, not an official ZINWA bill.`
        )}`
      : '#';

  const shortCategoryLabel = (name: string) =>
    name === 'Institutions, Schools and Churches' ? 'Institutions' : name;

  return (
    <div className="w-full max-w-[560px] mx-auto px-4 -mt-16 relative z-[2] pb-6">
      {/* Main input card */}
      <section aria-labelledby="s1" className="wbe-card p-[18px] mb-4">
        <p id="s1" className="text-[12px] font-bold tracking-[0.6px] uppercase text-ink-muted mb-2">
          1 · Who is the bill for?
        </p>

        {/* Scrollable category chips */}
        <div
          className="flex gap-2 overflow-x-auto no-scrollbar -mx-1 px-1 pb-1"
          role="group"
          aria-label="Customer category"
        >
          {activeCategories.map((cat) => {
            const active = cat.id === resolvedCategoryId;
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={active}
                onClick={() => setCategoryId(cat.id)}
                className={`flex-none px-3.5 py-2.5 rounded-full text-[14px] font-semibold border-[1.5px] transition-all cursor-pointer whitespace-nowrap min-h-[44px] ${
                  active
                    ? 'wbe-chip-active'
                    : 'bg-transparent text-ink border-line hover:border-brand/50'
                }`}
              >
                {shortCategoryLabel(cat.name)}
              </button>
            );
          })}
        </div>

        {/* Meter reading inputs */}
        <div className="grid grid-cols-2 gap-3 mt-4">
          <div>
            <label htmlFor="prev-reading" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
              Previous reading (m³)
            </label>
            <input
              id="prev-reading"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={prevInput}
              onChange={(e) => setPrevInput(e.target.value)}
              placeholder="0"
              className="w-full min-h-[52px] px-3.5 py-3 text-[20px] font-bold font-mono tabular-nums bg-transparent border-[1.5px] border-line rounded-[14px] text-ink placeholder:text-ink-muted placeholder:font-medium"
            />
          </div>
          <div>
            <label htmlFor="curr-reading" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
              Current reading (m³)
            </label>
            <input
              id="curr-reading"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={currInput}
              onChange={(e) => setCurrInput(e.target.value)}
              placeholder="0"
              className="w-full min-h-[52px] px-3.5 py-3 text-[20px] font-bold font-mono tabular-nums bg-transparent border-[1.5px] border-line rounded-[14px] text-ink placeholder:text-ink-muted placeholder:font-medium"
            />
          </div>
        </div>

        {/* Currency segmented pill */}
        <div className="mt-4 flex items-center gap-3 flex-wrap">
          <span className="text-[12px] font-bold tracking-[0.6px] uppercase text-ink-muted">
            Show in
          </span>
          <div
            className="inline-flex bg-canvas border border-line rounded-full p-1"
            role="group"
            aria-label="Currency"
          >
            {(['USD', 'ZiG'] as Currency[]).map((c) => {
              const active = currency === c;
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCurrency(c)}
                  className={`border-0 px-[18px] py-2 rounded-full text-sm font-bold cursor-pointer transition-all min-h-[38px] ${
                    active ? 'bg-surface text-ink shadow-[0_2px_8px_rgba(0,0,0,0.12)]' : 'bg-transparent text-ink-muted'
                  }`}
                >
                  {c}
                </button>
              );
            })}
          </div>
        </div>

        {/* Exchange rate input when ZiG selected */}
        {currency === 'ZiG' && (
          <div className="mt-3">
            <label htmlFor="fx-rate" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
              Exchange rate: ZiG per US$1 (use today’s official rate)
            </label>
            <input
              id="fx-rate"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={fxInput}
              onChange={(e) => handleFxChange(e.target.value)}
              placeholder="e.g. enter current rate"
              className="w-full min-h-[46px] px-3.5 py-2.5 text-base font-semibold font-mono tabular-nums bg-transparent border-[1.5px] border-line rounded-[14px] text-ink placeholder:text-ink-muted placeholder:font-medium"
            />
          </div>
        )}

        {/* Collapsible More details */}
        <details className="mt-3.5 border-t border-dashed border-line pt-3">
          <summary className="cursor-pointer font-semibold text-brand text-sm select-none">
            More details (optional)
          </summary>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
            <div>
              <label htmlFor="cust-name" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
                Customer name (optional)
              </label>
              <input
                id="cust-name"
                type="text"
                autoComplete="name"
                value={customerNameInput}
                onChange={(e) => setCustomerNameInput(e.target.value)}
                placeholder="e.g. T. Moyo"
                className="w-full min-h-[44px] px-3 py-2.5 text-base font-semibold bg-transparent border-[1.5px] border-line rounded-[14px] text-ink placeholder:text-ink-muted placeholder:font-medium"
              />
            </div>
            <div>
              <label htmlFor="acct-num" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
                Account number (optional)
              </label>
              <input
                id="acct-num"
                type="text"
                inputMode="text"
                value={accountNumberInput}
                onChange={(e) => setAccountNumberInput(e.target.value)}
                placeholder="e.g. 12345678"
                className="w-full min-h-[44px] px-3 py-2.5 text-base font-semibold font-mono tabular-nums bg-transparent border-[1.5px] border-line rounded-[14px] text-ink placeholder:text-ink-muted placeholder:font-medium"
              />
            </div>
          </div>
          <p className="text-[12px] text-ink-muted mt-1.5">
            Stays on this device only — this tool does not look up ZINWA accounts.
          </p>

          <div className="grid grid-cols-2 gap-3 mt-3">
            <div>
              <label htmlFor="arr-usd" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
                Arrears (US$)
              </label>
              <input
                id="arr-usd"
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={arrearsInput}
                onChange={(e) => setArrearsInput(e.target.value)}
                placeholder="0.00"
                className="w-full min-h-[44px] px-3 py-2.5 text-base font-semibold font-mono tabular-nums bg-transparent border-[1.5px] border-line rounded-[14px] text-ink placeholder:text-ink-muted placeholder:font-medium"
              />
            </div>
            <div>
              <label htmlFor="oth-usd" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
                Other charges (US$)
              </label>
              <input
                id="oth-usd"
                type="number"
                inputMode="decimal"
                step="any"
                value={otherInput}
                onChange={(e) => setOtherInput(e.target.value)}
                placeholder="0.00"
                className="w-full min-h-[44px] px-3 py-2.5 text-base font-semibold font-mono tabular-nums bg-transparent border-[1.5px] border-line rounded-[14px] text-ink placeholder:text-ink-muted placeholder:font-medium"
              />
            </div>
          </div>
          <div className="mt-3">
            <label htmlFor="bc-cons" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
              Consumption printed on your bill (m³)
            </label>
            <input
              id="bc-cons"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={billConsInput}
              onChange={(e) => setBillConsInput(e.target.value)}
              placeholder="Optional cross-check"
              className="w-full min-h-[44px] px-3 py-2.5 text-base font-semibold font-mono tabular-nums bg-transparent border-[1.5px] border-line rounded-[14px] text-ink placeholder:text-ink-muted placeholder:font-medium"
            />
          </div>
          <div className="mt-3">
            <label htmlFor="bc-months" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
              Months covered by this bill
            </label>
            <input
              id="bc-months"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={monthsInput}
              onChange={(e) => setMonthsInput(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2.5 text-base font-semibold font-mono tabular-nums bg-transparent border-[1.5px] border-line rounded-[14px] text-ink"
            />
            <p className="text-xs text-ink-muted mt-1.5">Only affects fixed charges, if any are configured.</p>
          </div>
        </details>

        {/* Inline error */}
        {outcome && !outcome.ok && (
          <div
            role="alert"
            className="mt-3 rounded-xl bg-danger-bg text-danger px-3 py-2.5 text-sm font-medium"
          >
            {outcome.error}
          </div>
        )}
      </section>

      {/* Output section */}
      {outcome && outcome.ok && (
        <section aria-live="polite" className="space-y-4">
          {/* Gradient total card */}
          <div className="wbe-total p-[22px]">
            {hasIdentity && (
              <div className="text-[13px] font-semibold text-white/90 mb-2 truncate relative">
                {[
                  outcome.customerName,
                  outcome.accountNumber ? `Account ${outcome.accountNumber}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            )}
            <small className="block uppercase tracking-[0.5px] text-[12px] font-semibold opacity-80">
              Estimated total
            </small>
            <div className="text-[clamp(40px,12vw,56px)] font-extrabold leading-tight tracking-[-1px] font-mono tabular-nums my-0.5 relative">
              {formatAmount(roundMoney(displayedTotal), currency)}
            </div>
            <div className="flex flex-wrap gap-1.5 mt-1 relative">
              <span className="inline-block bg-white/15 rounded-full px-3 py-1 text-[13px] font-semibold tabular-nums">
                {outcome.consumption.toFixed(2)} m³ used
              </span>
              <span className="inline-block bg-white/15 rounded-full px-3 py-1 text-[13px] font-semibold">
                {shortCategoryLabel(selectedCategory?.name ?? outcome.categoryName)}
              </span>
            </div>
          </div>

          {/* Breakdown card */}
          <div className="wbe-card p-[18px]">
            <p className="text-[12px] font-bold tracking-[0.6px] uppercase text-ink-muted mb-3">
              How it’s worked out
            </p>

            {/* Band progress bars */}
            <div className="space-y-3 mb-4">
              {outcome.bandLines.length === 0 ? (
                <p className="text-sm text-ink-muted">No water used this period.</p>
              ) : (
                outcome.bandLines.map((line) => {
                  const pct = Math.max(4, (line.amountDisplay / maxBandAmount) * 100);
                  return (
                    <div key={line.bandId}>
                      <div className="flex justify-between gap-2 text-sm">
                        <span className="text-ink-muted tabular-nums">
                          {line.unitsM3.toFixed(2)} m³ at US${line.rateUsd.toFixed(2)}
                        </span>
                        <strong className="font-mono tabular-nums text-ink">
                          {formatAmount(line.amountDisplay, currency)}
                        </strong>
                      </div>
                      <div className="h-2 rounded-full bg-canvas mt-1.5 overflow-hidden">
                        <div className="h-full rounded-full wbe-bar-fill" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Summary lines */}
            <div className="text-[15px]">
              <div className="flex justify-between py-2 border-t border-line">
                <span>Water charges</span>
                <strong className="font-mono tabular-nums">
                  {formatAmount(
                    roundMoney(outcome.bandLines.reduce((s, l) => s + l.amountDisplay, 0)),
                    currency
                  )}
                </strong>
              </div>
              {outcome.fixedCharges.map((c) => (
                <div key={c.id} className="flex justify-between py-2 border-t border-line">
                  <span>{c.label}</span>
                  <strong className="font-mono tabular-nums">
                    {formatAmount(c.amountDisplay, currency)}
                  </strong>
                </div>
              ))}
              {outcome.minimumAdjustment && (
                <div className="flex justify-between py-2 border-t border-line">
                  <span>{outcome.minimumAdjustment.label}</span>
                  <strong className="font-mono tabular-nums">
                    {formatAmount(outcome.minimumAdjustment.amountDisplay, currency)}
                  </strong>
                </div>
              )}
              {outcome.levies.map((l) => (
                <div key={l.id} className="flex justify-between py-2 border-t border-line">
                  <span>{l.label}</span>
                  <strong className="font-mono tabular-nums">
                    {formatAmount(l.amountDisplay, currency)}
                  </strong>
                </div>
              ))}
              {outcome.arrearsDisplay > 0 && (
                <div className="flex justify-between py-2 border-t border-line">
                  <span>Arrears</span>
                  <strong className="font-mono tabular-nums">
                    {formatAmount(outcome.arrearsDisplay, currency)}
                  </strong>
                </div>
              )}
              {outcome.otherChargesDisplay !== undefined && outcome.otherChargesDisplay !== 0 && (
                <div className="flex justify-between py-2 border-t border-line">
                  <span>Other charges</span>
                  <strong className="font-mono tabular-nums">
                    {formatAmount(outcome.otherChargesDisplay, currency)}
                  </strong>
                </div>
              )}
            </div>

            {/* Warnings / notes */}
            {outcome.warnings.map((w) => (
              <div
                key={w}
                className="mt-2.5 rounded-xl bg-notice-bg text-notice-ink px-3 py-2.5 text-[13px]"
              >
                {w}
              </div>
            ))}
          </div>

          {/* Primary How to Pay CTA */}
          <button
            type="button"
            onClick={() => setPayOpen(true)}
            className="w-full min-h-[54px] border-0 rounded-2xl p-4 text-[17px] font-extrabold wbe-cta cursor-pointer active:scale-[0.98] transition-transform"
          >
            How do I pay my bill?
          </button>

          {/* Secondary actions */}
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="border-[1.5px] border-line bg-surface text-ink rounded-[14px] px-4 py-2.5 text-sm font-bold no-underline hover:border-brand/50 transition-colors"
            >
              Share on WhatsApp
            </a>
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 border-[1.5px] border-line bg-surface text-ink rounded-[14px] px-4 py-2.5 text-sm font-bold cursor-pointer hover:border-brand/50 transition-colors"
            >
              {savedNotice ? (
                <>
                  <Check className="w-4 h-4 text-ok" />
                  Saved to Test Log
                </>
              ) : (
                <>
                  <BookmarkPlus className="w-4 h-4" />
                  Save to Test Log
                </>
              )}
            </button>
          </div>

          {hasIdentity && (
            <label className="flex items-center justify-center gap-2 text-xs text-ink-muted cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeIdentityOnShare}
                onChange={(e) => setIncludeIdentityOnShare(e.target.checked)}
                className="w-3.5 h-3.5 accent-brand"
              />
              Include name &amp; account when sharing on WhatsApp (off by default for privacy)
            </label>
          )}
        </section>
      )}

      {/* Disclaimer */}
      <p className="text-[12px] text-ink-muted text-center mt-5 px-2 leading-relaxed">
        Independent estimate. Not an official ZINWA service, bill or balance. Rates are the
        published 1 June 2023 ZINWA schedule and may have changed. Fixed charges, levies and
        minimums are not included, so your real bill may differ.
      </p>

      <PaySheet
        open={payOpen}
        onClose={() => setPayOpen(false)}
        estimatedAmount={outcome && outcome.ok ? outcome.totalDisplay : undefined}
        currency={currency}
        categoryName={selectedCategory?.name ?? (outcome && outcome.ok ? outcome.categoryName : 'Domestic')}
        defaultAccountRef={accountNumberInput.trim()}
      />
    </div>
  );
}
