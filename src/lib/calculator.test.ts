import { describe, expect, it } from 'vitest';
import {
  calculateRawWaterBill,
  calculateStandardBill,
  exportTestLogToCsv,
} from './calculator';
import { createDefaultExchangeRate, createDefaultTariffSchedule } from '../data/defaultTariffs';
import { isValidSchedule } from './storage';
import { CalculationResult, Currency, TariffSchedule, TestLogEntry } from '../types';

const fx = { ...createDefaultExchangeRate(), zigPerUsd: 27, source: 'test', effectiveDate: '2026-12-19' };

function run(
  cons: number,
  opts: Partial<Parameters<typeof calculateStandardBill>[0]> & { schedule?: TariffSchedule } = {}
) {
  const out = calculateStandardBill({
    schedule: createDefaultTariffSchedule(),
    exchangeRate: fx,
    categoryId: 'domestic',
    previousReading: 100,
    currentReading: 100 + cons,
    resultCurrency: 'USD',
    arrearsAmount: 0,
    arrearsCurrency: 'USD',
    ...opts,
  });
  return out;
}
function ok(cons: number, opts = {}): CalculationResult {
  const out = run(cons, opts);
  if (!out.ok) throw new Error(out.error);
  return out;
}
function withCharges(patch: (s: TariffSchedule) => void): TariffSchedule {
  const s = createDefaultTariffSchedule();
  patch(s);
  return s;
}

describe('domestic progressive tariff (2023 reference)', () => {
  it('zero consumption costs nothing', () => expect(ok(0).totalDisplay).toBe(0));
  it('8 m³ = 8 x 1.04', () => expect(ok(8).totalDisplay).toBe(8.32));
  it('25 m³ = 10x1.04 + 10x1.66 + 5x1.80 = 36.00', () => expect(ok(25).totalDisplay).toBe(36));
  it('60 m³ spans every band', () => {
    // 10.40 + 16.60 + 18.00 + 19.40 + 20.80 + 21.50 (10 m³ above 50 at 2.15)
    expect(ok(60).totalDisplay).toBe(106.7);
  });
  it('ZiG result converts every line at the configured rate', () => {
    const r = ok(25, { resultCurrency: 'ZiG' as Currency });
    expect(r.totalDisplay).toBe(972);
    expect(r.bandLines.map((l) => l.amountDisplay)).toEqual([280.8, 448.2, 243]);
  });
  it('decimal readings do not leak float noise', () => {
    expect(ok(0.2, { previousReading: 0.1, currentReading: 0.3 }).consumption).toBe(0.2);
  });
});

describe('rounding: displayed lines always add up to the displayed total', () => {
  it('holds across categories, currencies and fractional consumption', () => {
    const s = withCharges((x) => {
      x.globalCharges.fixedChargeEnabled = true;
      x.globalCharges.fixedChargeUsd = 2.95;
      x.globalCharges.levies = [
        { id: 'l', name: 'Levy', description: '', enabled: true, appliesTo: 'standard', type: 'percentage', value: 4 },
      ];
    });
    let checked = 0;
    for (const cur of ['USD', 'ZiG'] as Currency[]) {
      for (const cat of ['domestic', 'government', 'business', 'institutions']) {
        for (let c = 0.1; c < 120; c += 0.37) {
          const r = ok(Math.round(c * 100) / 100, { schedule: s, categoryId: cat, resultCurrency: cur });
          const sum =
            r.bandLines.reduce((t, l) => t + l.amountDisplay, 0) +
            r.fixedCharges.reduce((t, l) => t + l.amountDisplay, 0) +
            r.levies.reduce((t, l) => t + l.amountDisplay, 0);
          expect(Math.round(sum * 100) / 100).toBe(r.totalDisplay);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
  });
  it('the case that used to disagree (51.9 m³) now adds up', () => {
    const r = ok(51.9);
    const sum = r.bandLines.reduce((t, l) => t + l.amountDisplay, 0);
    expect(Math.round(sum * 100) / 100).toBe(r.totalDisplay);
  });
});

describe('whole-band method', () => {
  it('charges all consumption at the rate of the band reached', () => {
    const s = withCharges((x) => (x.standardCategories[0].method = 'whole-band'));
    expect(ok(25, { schedule: s }).totalDisplay).toBe(45); // 25 x 1.80
  });
});

describe('fixed charges', () => {
  it('monthly charge scales with months on the bill', () => {
    const s = withCharges((x) => {
      x.globalCharges.fixedChargeEnabled = true;
      x.globalCharges.fixedChargeUsd = 3;
    });
    expect(ok(0, { schedule: s, billingMonths: 3 }).totalDisplay).toBe(9);
  });
  it('annual charge is prorated by months', () => {
    const s = withCharges((x) => {
      x.globalCharges.fixedChargeEnabled = true;
      x.globalCharges.fixedChargeUsd = 36;
      x.globalCharges.fixedChargePeriod = 'per-year';
    });
    expect(ok(0, { schedule: s, billingMonths: 1 }).totalDisplay).toBe(3);
    expect(ok(0, { schedule: s, billingMonths: 12 }).totalDisplay).toBe(36);
  });
  it('per-bill charge ignores months', () => {
    const s = withCharges((x) => {
      x.globalCharges.fixedChargeEnabled = true;
      x.globalCharges.fixedChargeUsd = 3;
      x.globalCharges.fixedChargePeriod = 'per-bill';
    });
    expect(ok(0, { schedule: s, billingMonths: 3 }).totalDisplay).toBe(3);
  });
  it('warns when a global and a category charge are both applied', () => {
    const s = withCharges((x) => {
      x.globalCharges.fixedChargeEnabled = true;
      x.globalCharges.fixedChargeUsd = 3;
      x.standardCategories[0].fixedChargeEnabled = true;
      x.standardCategories[0].fixedChargeUsd = 3;
    });
    const r = ok(0, { schedule: s });
    expect(r.totalDisplay).toBe(6);
    expect(r.warnings.join(' ')).toMatch(/global and a category/);
  });
  it('rejects zero or negative billing months', () => {
    expect(run(5, { billingMonths: 0 }).ok).toBe(false);
    expect(run(5, { billingMonths: -1 }).ok).toBe(false);
  });
});

describe('minimum charge and levies', () => {
  it('tops up to the minimum (water only by default)', () => {
    const s = withCharges((x) => {
      x.globalCharges.minimumChargeEnabled = true;
      x.globalCharges.minimumChargeUsd = 10;
    });
    const r = ok(2, { schedule: s });
    expect(r.minimumAdjustment?.amountUsd).toBe(7.92);
    expect(r.totalDisplay).toBe(10);
  });
  it('minimum can be compared against water + fixed instead', () => {
    const s = withCharges((x) => {
      x.globalCharges.minimumChargeEnabled = true;
      x.globalCharges.minimumChargeUsd = 10;
      x.globalCharges.minimumChargeBasis = 'water-fixed';
      x.globalCharges.fixedChargeEnabled = true;
      x.globalCharges.fixedChargeUsd = 4;
    });
    expect(ok(2, { schedule: s }).totalDisplay).toBe(10); // 2.08 + 4 + top-up 3.92
  });
  const levy = (base?: 'water' | 'water-fixed' | 'water-fixed-minimum') =>
    withCharges((x) => {
      x.globalCharges.fixedChargeEnabled = true;
      x.globalCharges.fixedChargeUsd = 5;
      x.globalCharges.levies = [
        { id: 'l', name: 'Levy', description: '', enabled: true, appliesTo: 'standard', type: 'percentage', value: 10, base },
      ];
    });
  it('levy base: water only', () => expect(ok(10, { schedule: levy('water') }).levies[0].amountUsd).toBe(1.04));
  it('levy base: water + fixed', () => expect(ok(10, { schedule: levy('water-fixed') }).levies[0].amountUsd).toBe(1.54));
  it('levy base defaults to the original behaviour', () =>
    expect(ok(10, { schedule: levy() }).levies[0].amountUsd).toBe(1.54));
});

describe('currencies and arrears', () => {
  it('ZiG arrears are converted into a USD bill', () => {
    expect(ok(0, { arrearsAmount: 270, arrearsCurrency: 'ZiG' as Currency }).totalDisplay).toBe(10);
  });
  it('USD arrears are converted into a ZiG bill', () => {
    expect(ok(0, { arrearsAmount: 10, resultCurrency: 'ZiG' as Currency }).totalDisplay).toBe(270);
  });
  it('refuses ZiG output without an exchange rate', () => {
    const r = run(5, { exchangeRate: createDefaultExchangeRate(), resultCurrency: 'ZiG' as Currency });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.requiresExchangeRate).toBe(true);
  });
  it('does not need an exchange rate for a USD bill', () => {
    expect(run(5, { exchangeRate: createDefaultExchangeRate() }).ok).toBe(true);
  });
});

describe('validation and cross-checks', () => {
  it('refuses current below previous', () => expect(run(-5).ok).toBe(false));
  it('refuses NaN readings', () => expect(run(5, { previousReading: NaN }).ok).toBe(false));
  it('refuses negative arrears', () => expect(run(5, { arrearsAmount: -1 }).ok).toBe(false));
  it('flags a bill-consumption mismatch', () => {
    expect(ok(8, { printedConsumption: 9 }).warnings.join(' ')).toMatch(/bill shows 9 m³/);
    expect(ok(8, { printedConsumption: 8 }).warnings).toEqual([]);
  });
  it('raw water: volume x rate', () => {
    const out = calculateRawWaterBill({
      schedule: createDefaultTariffSchedule(),
      exchangeRate: fx,
      categoryId: 'raw-communal',
      volumeMl: 3,
      resultCurrency: 'USD',
      arrearsAmount: 0,
      arrearsCurrency: 'USD',
    });
    expect(out.ok && out.totalDisplay).toBe(6.45);
  });
});

describe('CSV export', () => {
  const entry = (over: Partial<TestLogEntry>): TestLogEntry => ({
    id: '1', createdAt: '2026-12-19', waterType: 'standard', categoryName: 'Domestic',
    previousReading: 0, currentReading: 8, consumption: 8, unit: 'm³', resultCurrency: 'USD',
    estimatedAmount: 9.36, estimatedUsd: 9.36, estimatedZig: null, arrearsOriginal: 0, arrearsCurrency: 'USD',
    tariffVersion: 'v1', tariffEffectiveDate: '2023-06-01', tariffReferenceLabel: '', methodUsed: 'progressive',
    exchangeRateSnapshot: null, actualAmount: 10, actualBillDate: '', notes: '',
    breakdownSnapshot: { bandLines: [], fixedCharges: [], minimumAdjustment: null, levies: [], subtotalBeforeArrearsUsd: 0, waterChargeUsd: 0, arrearsUsd: 0, rawRateUsdPerMl: null },
    ...over,
  });
  it('neutralises formulas typed into notes', () => {
    const csv = exportTestLogToCsv([entry({ notes: '=HYPERLINK("http://x")' })]);
    expect(csv).toContain(`"'=HYPERLINK(""http://x"")"`);
  });
  it('leaves negative numbers numeric', () => {
    const csv = exportTestLogToCsv([entry({})]);
    expect(csv).toContain(',-0.64,'); // estimate 9.36 - actual 10, no apostrophe
    expect(csv).not.toContain("'-0.64");
  });
});

describe('saved-schedule validation', () => {
  it('accepts the defaults', () => expect(isValidSchedule(createDefaultTariffSchedule())).toBe(true));
  it('rejects garbage and broken bands', () => {
    expect(isValidSchedule(null)).toBe(false);
    expect(isValidSchedule({ standardCategories: [], rawWaterCategories: [] })).toBe(false);
    const s = createDefaultTariffSchedule();
    s.standardCategories[0].bands = [];
    expect(isValidSchedule(s)).toBe(false);
  });
});
