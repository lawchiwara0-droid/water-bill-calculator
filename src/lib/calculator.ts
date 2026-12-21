import {
  BandBreakdownLine,
  CalculationOutcome,
  CalculationResult,
  ChargeLine,
  Currency,
  ExchangeRateConfig,
  FixedChargePeriod,
  LevyBase,
  TariffBand,
  TariffSchedule,
  TestLogEntry,
} from '../types';

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function roundVolume(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

export function formatAmount(amount: number, currency: Currency): string {
  const formatted = amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return currency === 'USD' ? `US$${formatted}` : `ZiG ${formatted}`;
}

export function formatNumber(value: number, maxDecimals = 2): string {
  return value.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  });
}

export function getBandRangeLabel(
  fromM3: number,
  blockSize: number | null,
  index: number,
  totalBands: number
): string {
  if (blockSize === null || index === totalBands - 1) {
    if (fromM3 === 0) return 'All consumption';
    return `Above ${formatNumber(fromM3)} m³`;
  }
  const toM3 = fromM3 + blockSize;
  if (fromM3 === 0) return `First ${formatNumber(blockSize)} m³ (0–${formatNumber(toM3)})`;
  return `Next ${formatNumber(blockSize)} m³ (${formatNumber(fromM3)}–${formatNumber(toM3)})`;
}

export function hasValidExchangeRate(
  rate: ExchangeRateConfig | null | undefined
): rate is ExchangeRateConfig & { zigPerUsd: number } {
  return Boolean(
    rate &&
      typeof rate.zigPerUsd === 'number' &&
      Number.isFinite(rate.zigPerUsd) &&
      rate.zigPerUsd > 0
  );
}

function convertFromUsd(amountUsd: number, currency: Currency, zigPerUsd: number | null): number {
  const roundedUsd = roundMoney(amountUsd);
  if (currency === 'USD') return roundedUsd;
  if (!zigPerUsd || zigPerUsd <= 0) return 0;
  return roundMoney(roundedUsd * zigPerUsd);
}

function convertArrearsToUsd(
  amount: number,
  arrearsCurrency: Currency,
  zigPerUsd: number | null
): number {
  if (amount <= 0) return 0;
  if (arrearsCurrency === 'USD') return roundMoney(amount);
  if (!zigPerUsd || zigPerUsd <= 0) return 0;
  return roundMoney(amount / zigPerUsd);
}

export interface StandardCalculationInput {
  schedule: TariffSchedule;
  exchangeRate: ExchangeRateConfig;
  categoryId: string;
  previousReading: number;
  currentReading: number;
  resultCurrency: Currency;
  arrearsAmount: number;
  arrearsCurrency: Currency;
  otherChargesUsd?: number;
  printedConsumption?: number | null;
  /** Months covered by this bill. Scales per-month / per-year fixed charges. Defaults to 1. */
  billingMonths?: number;
  customerName?: string;
  accountNumber?: string;
}

export function calculateBandCharges(
  consumption: number,
  bands: TariffBand[],
  method: 'progressive' | 'whole-band',
  resultCurrency: Currency,
  zigPerUsd: number | null
): { bandLines: BandBreakdownLine[]; waterChargeUsd: number; waterChargeDisplay: number } {
  if (bands.length === 0 || consumption <= 0) {
    return { bandLines: [], waterChargeUsd: 0, waterChargeDisplay: 0 };
  }

  const lines: BandBreakdownLine[] = [];
  let cursor = 0;

  if (method === 'whole-band') {
    let chosenIndex = bands.length - 1;
    let chosenFrom = 0;

    for (let i = 0; i < bands.length; i++) {
      const band = bands[i];
      const isLast = i === bands.length - 1 || band.blockSize === null;
      const upper = isLast ? Infinity : cursor + band.blockSize!;
      if (consumption <= upper) {
        chosenIndex = i;
        chosenFrom = cursor;
        break;
      }
      cursor = upper;
    }

    const chosen = bands[chosenIndex];
    const amountUsd = roundMoney(consumption * chosen.rateUsd);
    const amountDisplay = convertFromUsd(amountUsd, resultCurrency, zigPerUsd);
    lines.push({
      bandId: chosen.id,
      label: `${getBandRangeLabel(chosenFrom, chosen.blockSize, chosenIndex, bands.length)} (whole-band rate)`,
      fromM3: chosenFrom,
      toM3: chosen.blockSize === null ? null : chosenFrom + chosen.blockSize,
      unitsM3: roundVolume(consumption),
      rateUsd: chosen.rateUsd,
      amountUsd,
      amountDisplay,
    });

    return { bandLines: lines, waterChargeUsd: amountUsd, waterChargeDisplay: amountDisplay };
  }

  // Progressive stepped bands — round each charge line to cents before summing
  let remaining = consumption;
  for (let i = 0; i < bands.length; i++) {
    const band = bands[i];
    const isLast = i === bands.length - 1 || band.blockSize === null;
    if (remaining <= 0) break;

    const unitsInBand = roundVolume(isLast ? remaining : Math.min(remaining, band.blockSize!));
    if (unitsInBand <= 0) break;

    const fromM3 = cursor;
    const toM3 = isLast ? null : cursor + band.blockSize!;
    const amountUsd = roundMoney(unitsInBand * band.rateUsd);
    const amountDisplay = convertFromUsd(amountUsd, resultCurrency, zigPerUsd);

    lines.push({
      bandId: band.id,
      label: getBandRangeLabel(fromM3, band.blockSize, i, bands.length),
      fromM3,
      toM3,
      unitsM3: unitsInBand,
      rateUsd: band.rateUsd,
      amountUsd,
      amountDisplay,
    });

    remaining = roundVolume(remaining - unitsInBand);
    cursor = isLast ? cursor + unitsInBand : cursor + band.blockSize!;
  }

  const waterChargeUsd = roundMoney(lines.reduce((sum, line) => sum + line.amountUsd, 0));
  const waterChargeDisplay = roundMoney(lines.reduce((sum, line) => sum + line.amountDisplay, 0));

  return { bandLines: lines, waterChargeUsd, waterChargeDisplay };
}

export function calculateStandardBill(input: StandardCalculationInput): CalculationOutcome {
  const {
    schedule,
    exchangeRate,
    categoryId,
    previousReading,
    currentReading,
    resultCurrency,
    arrearsAmount,
    arrearsCurrency,
    otherChargesUsd = 0,
    printedConsumption = null,
    billingMonths = 1,
    customerName = '',
    accountNumber = '',
  } = input;

  if (!Number.isFinite(previousReading) || previousReading < 0) {
    return { ok: false, error: 'Readings must be zero or more.' };
  }
  if (!Number.isFinite(currentReading) || currentReading < 0) {
    return { ok: false, error: 'Readings must be zero or more.' };
  }
  if (currentReading < previousReading) {
    return {
      ok: false,
      error:
        'Your current reading is lower than the previous one. Check for a typing slip, or a replaced or reset meter.',
    };
  }
  if (!Number.isFinite(arrearsAmount) || arrearsAmount < 0) {
    return { ok: false, error: 'Arrears must be 0 or a positive number.' };
  }
  if (!Number.isFinite(otherChargesUsd)) {
    return { ok: false, error: 'Other charges must be a valid number.' };
  }
  if (!Number.isFinite(billingMonths) || billingMonths <= 0) {
    return { ok: false, error: 'Months covered by the bill must be a number above zero.' };
  }

  const category = schedule.standardCategories.find((c) => c.id === categoryId);
  if (!category) {
    return { ok: false, error: 'Please select a customer category.' };
  }
  if (category.bands.length === 0) {
    return {
      ok: false,
      error: `No tariff bands are configured for ${category.name}. Add at least one band in Admin.`,
    };
  }

  const needsRate = resultCurrency === 'ZiG' || (arrearsAmount > 0 && arrearsCurrency === 'ZiG');
  if (needsRate && !hasValidExchangeRate(exchangeRate)) {
    return {
      ok: false,
      requiresExchangeRate: true,
      error: 'Enter the ZiG exchange rate to see the estimate in ZiG.',
    };
  }

  const zigPerUsd = hasValidExchangeRate(exchangeRate) ? exchangeRate.zigPerUsd : null;
  const consumption = roundVolume(currentReading - previousReading);

  const { bandLines, waterChargeUsd, waterChargeDisplay } = calculateBandCharges(
    consumption,
    category.bands,
    category.method,
    resultCurrency,
    zigPerUsd
  );

  // Fixed charges (global and category-specific — disabled by default).
  // Period is configurable because ZINWA's real basis is not yet verified.
  const periodFactor = (p: FixedChargePeriod) =>
    p === 'per-bill' ? 1 : p === 'per-year' ? billingMonths / 12 : billingMonths;
  const periodDetail = (p: FixedChargePeriod) =>
    p === 'per-bill'
      ? 'Charged once per bill'
      : p === 'per-year'
        ? `Annual charge, ${formatNumber(billingMonths, 3)}/12 applied`
        : `Monthly charge × ${formatNumber(billingMonths, 3)} month(s)`;
  const fixedCharges: ChargeLine[] = [];
  if (schedule.globalCharges.fixedChargeEnabled && schedule.globalCharges.fixedChargeUsd > 0) {
    const period = schedule.globalCharges.fixedChargePeriod ?? 'per-month';
    const amountUsd = roundMoney(schedule.globalCharges.fixedChargeUsd * periodFactor(period));
    fixedCharges.push({
      id: 'global-fixed',
      label: schedule.globalCharges.fixedChargeName || 'Fixed Charge',
      detail: `Global charge. ${periodDetail(period)}`,
      amountUsd,
      amountDisplay: convertFromUsd(amountUsd, resultCurrency, zigPerUsd),
    });
  }
  if (category.fixedChargeEnabled && category.fixedChargeUsd > 0) {
    const period = category.fixedChargePeriod ?? 'per-month';
    const amountUsd = roundMoney(category.fixedChargeUsd * periodFactor(period));
    fixedCharges.push({
      id: `cat-fixed-${category.id}`,
      label: `${category.name} Fixed Charge`,
      detail: `Category charge. ${periodDetail(period)}`,
      amountUsd,
      amountDisplay: convertFromUsd(amountUsd, resultCurrency, zigPerUsd),
    });
  }
  const fixedPreUsd = roundMoney(fixedCharges.reduce((sum, ch) => sum + ch.amountUsd, 0));

  // Minimum charge adjustment (disabled by default)
  let minimumAdjustment: ChargeLine | null = null;
  const applicableMinUsd = Math.max(
    schedule.globalCharges.minimumChargeEnabled ? schedule.globalCharges.minimumChargeUsd : 0,
    category.minimumChargeEnabled ? category.minimumChargeUsd : 0
  );
  const minimumBasisUsd =
    waterChargeUsd + (schedule.globalCharges.minimumChargeBasis === 'water-fixed' ? fixedPreUsd : 0);
  if (applicableMinUsd > 0 && minimumBasisUsd < applicableMinUsd) {
    const topUpUsd = roundMoney(applicableMinUsd - minimumBasisUsd);
    minimumAdjustment = {
      id: 'min-adjustment',
      label: schedule.globalCharges.minimumChargeName || 'Minimum Charge Adjustment',
      detail: `Top-up to reach configured minimum of ${formatAmount(applicableMinUsd, 'USD')}`,
      amountUsd: topUpUsd,
      amountDisplay: convertFromUsd(topUpUsd, resultCurrency, zigPerUsd),
    };
  }

  const fixedSumUsd = roundMoney(fixedCharges.reduce((sum, c) => sum + c.amountUsd, 0));
  const fixedSumDisplay = roundMoney(fixedCharges.reduce((sum, c) => sum + c.amountDisplay, 0));
  const minUsd = minimumAdjustment ? minimumAdjustment.amountUsd : 0;
  const minDisplay = minimumAdjustment ? minimumAdjustment.amountDisplay : 0;
  const baseForLeviesUsd = roundMoney(waterChargeUsd + fixedSumUsd + minUsd);

  // Levies (disabled by default). Percentage levies use their configured base.
  const levyBaseLabel: Record<LevyBase, string> = {
    water: 'water charges',
    'water-fixed': 'water & fixed charges',
    'water-fixed-minimum': 'water, fixed & minimum charges',
  };
  const levies: ChargeLine[] = schedule.globalCharges.levies
    .filter(
      (levy) =>
        levy.enabled &&
        (levy.appliesTo === 'standard' || levy.appliesTo === 'both') &&
        levy.value > 0
    )
    .map((levy) => {
      const base: LevyBase = levy.base ?? 'water-fixed-minimum';
      const levyBaseUsd =
        base === 'water'
          ? waterChargeUsd
          : base === 'water-fixed'
            ? roundMoney(waterChargeUsd + fixedSumUsd)
            : baseForLeviesUsd;
      const amountUsd = roundMoney(
        levy.type === 'percentage' ? levyBaseUsd * (levy.value / 100) : levy.value
      );
      return {
        id: levy.id,
        label: levy.name,
        detail:
          levy.type === 'percentage'
            ? `${formatNumber(levy.value)}% of ${levyBaseLabel[base]}`
            : `Fixed amount (${formatAmount(levy.value, 'USD')})`,
        amountUsd,
        amountDisplay: convertFromUsd(amountUsd, resultCurrency, zigPerUsd),
      };
    });

  const leviesSumUsd = roundMoney(levies.reduce((sum, l) => sum + l.amountUsd, 0));
  const leviesSumDisplay = roundMoney(levies.reduce((sum, l) => sum + l.amountDisplay, 0));

  const subtotalBeforeArrearsUsd = roundMoney(baseForLeviesUsd + leviesSumUsd);
  const subtotalDisplay = roundMoney(waterChargeDisplay + fixedSumDisplay + minDisplay + leviesSumDisplay);

  const arrearsUsd = convertArrearsToUsd(arrearsAmount, arrearsCurrency, zigPerUsd);
  const arrearsDisplay =
    arrearsCurrency === resultCurrency
      ? roundMoney(arrearsAmount)
      : convertFromUsd(arrearsUsd, resultCurrency, zigPerUsd);

  const roundedOtherUsd = roundMoney(otherChargesUsd);
  const otherChargesDisplay = convertFromUsd(roundedOtherUsd, resultCurrency, zigPerUsd);

  const totalUsd = roundMoney(subtotalBeforeArrearsUsd + arrearsUsd + roundedOtherUsd);
  const totalZig = zigPerUsd
    ? roundMoney(
        resultCurrency === 'ZiG'
          ? subtotalDisplay + arrearsDisplay + otherChargesDisplay
          : totalUsd * zigPerUsd
      )
    : null;
  const totalDisplay = roundMoney(subtotalDisplay + arrearsDisplay + otherChargesDisplay);

  const warnings: string[] = [];
  if (
    printedConsumption !== null &&
    Number.isFinite(printedConsumption) &&
    Math.abs(printedConsumption - consumption) > 0.0005
  ) {
    warnings.push(
      `Your bill shows ${printedConsumption} m³ but your readings give ${consumption} m³. Check the readings first; the difference is not a tariff issue.`
    );
  }
  if (consumption > 100) {
    warnings.push(
      'That is a lot of water for one bill. Double-check both readings, and look for leaks.'
    );
  }
  if (category.method === 'whole-band') {
    warnings.push(
      'Whole-band billing mode is active for this category. Confirm against actual ZINWA bills.'
    );
  }

  if (fixedCharges.length > 1) {
    warnings.push('Both a global and a category fixed charge are applied. Check this is intended.');
  }

  return {
    ok: true,
    waterType: 'standard',
    categoryId: category.id,
    categoryName: category.name,
    tariffVersion: schedule.version,
    tariffEffectiveDate: schedule.effectiveDate,
    tariffReferenceLabel: schedule.referenceLabel,
    methodUsed: category.method,
    previousReading,
    currentReading,
    consumption,
    unit: 'm³',
    billingMonths,
    resultCurrency,
    exchangeRate: zigPerUsd ? { ...exchangeRate } : null,
    bandLines,
    rawRateUsdPerMl: null,
    waterChargeUsd,
    fixedCharges,
    minimumAdjustment,
    levies,
    subtotalBeforeArrearsUsd,
    arrearsOriginal: roundMoney(arrearsAmount),
    arrearsCurrency,
    arrearsUsd,
    otherChargesUsd: roundedOtherUsd,
    otherChargesDisplay,
    customerName: customerName.trim() || undefined,
    accountNumber: accountNumber.trim() || undefined,
    totalUsd,
    totalZig,
    subtotalDisplay,
    arrearsDisplay,
    totalDisplay,
    warnings,
  };
}

export interface RawWaterCalculationInput {
  schedule: TariffSchedule;
  exchangeRate: ExchangeRateConfig;
  categoryId: string;
  volumeMl: number;
  resultCurrency: Currency;
  arrearsAmount: number;
  arrearsCurrency: Currency;
}

export function calculateRawWaterBill(input: RawWaterCalculationInput): CalculationOutcome {
  const {
    schedule,
    exchangeRate,
    categoryId,
    volumeMl,
    resultCurrency,
    arrearsAmount,
    arrearsCurrency,
  } = input;

  if (!Number.isFinite(volumeMl) || volumeMl < 0) {
    return { ok: false, error: 'Enter a valid water volume in million litres (0 or higher).' };
  }
  if (!Number.isFinite(arrearsAmount) || arrearsAmount < 0) {
    return { ok: false, error: 'Arrears must be 0 or a positive number.' };
  }

  const category = schedule.rawWaterCategories.find((c) => c.id === categoryId);
  if (!category) {
    return { ok: false, error: 'Please select a raw water category.' };
  }

  const needsRate = resultCurrency === 'ZiG' || (arrearsAmount > 0 && arrearsCurrency === 'ZiG');
  if (needsRate && !hasValidExchangeRate(exchangeRate)) {
    return {
      ok: false,
      requiresExchangeRate: true,
      error: 'Enter the ZiG exchange rate to see the estimate in ZiG.',
    };
  }

  const zigPerUsd = hasValidExchangeRate(exchangeRate) ? exchangeRate.zigPerUsd : null;
  const waterChargeUsd = roundMoney(volumeMl * category.rateUsdPerMl);
  const waterChargeDisplay = convertFromUsd(waterChargeUsd, resultCurrency, zigPerUsd);

  const fixedCharges: ChargeLine[] = [];
  if (schedule.globalCharges.fixedChargeEnabled && schedule.globalCharges.fixedChargeUsd > 0) {
    const amountUsd = roundMoney(schedule.globalCharges.fixedChargeUsd);
    fixedCharges.push({
      id: 'global-fixed-raw',
      label: schedule.globalCharges.fixedChargeName || 'Fixed Charge',
      detail: 'Global configured charge',
      amountUsd,
      amountDisplay: convertFromUsd(amountUsd, resultCurrency, zigPerUsd),
    });
  }

  const fixedSumUsd = roundMoney(fixedCharges.reduce((sum, c) => sum + c.amountUsd, 0));
  const fixedSumDisplay = roundMoney(fixedCharges.reduce((sum, c) => sum + c.amountDisplay, 0));
  const baseForLeviesUsd = roundMoney(waterChargeUsd + fixedSumUsd);

  const levies: ChargeLine[] = schedule.globalCharges.levies
    .filter(
      (levy) =>
        levy.enabled && (levy.appliesTo === 'raw' || levy.appliesTo === 'both') && levy.value > 0
    )
    .map((levy) => {
      const amountUsd = roundMoney(
        levy.type === 'percentage' ? baseForLeviesUsd * (levy.value / 100) : levy.value
      );
      return {
        id: levy.id,
        label: levy.name,
        detail:
          levy.type === 'percentage'
            ? `${formatNumber(levy.value)}% of raw water & fixed charges`
            : `Fixed amount (${formatAmount(levy.value, 'USD')})`,
        amountUsd,
        amountDisplay: convertFromUsd(amountUsd, resultCurrency, zigPerUsd),
      };
    });

  const leviesSumUsd = roundMoney(levies.reduce((sum, l) => sum + l.amountUsd, 0));
  const leviesSumDisplay = roundMoney(levies.reduce((sum, l) => sum + l.amountDisplay, 0));

  const subtotalBeforeArrearsUsd = roundMoney(baseForLeviesUsd + leviesSumUsd);
  const subtotalDisplay = roundMoney(waterChargeDisplay + fixedSumDisplay + leviesSumDisplay);

  const arrearsUsd = convertArrearsToUsd(arrearsAmount, arrearsCurrency, zigPerUsd);
  const arrearsDisplay =
    arrearsCurrency === resultCurrency
      ? roundMoney(arrearsAmount)
      : convertFromUsd(arrearsUsd, resultCurrency, zigPerUsd);

  const totalUsd = roundMoney(subtotalBeforeArrearsUsd + arrearsUsd);
  const totalZig = zigPerUsd
    ? roundMoney(resultCurrency === 'ZiG' ? subtotalDisplay + arrearsDisplay : totalUsd * zigPerUsd)
    : null;
  const totalDisplay = roundMoney(subtotalDisplay + arrearsDisplay);

  const warnings: string[] = [];
  if (volumeMl === 0) {
    warnings.push('Volume is 0 ML. Only configured fixed charges and arrears apply.');
  }

  return {
    ok: true,
    waterType: 'raw',
    categoryId: category.id,
    categoryName: category.name,
    tariffVersion: schedule.version,
    tariffEffectiveDate: schedule.effectiveDate,
    tariffReferenceLabel: schedule.referenceLabel,
    methodUsed: 'flat-ml',
    previousReading: null,
    currentReading: null,
    consumption: roundVolume(volumeMl),
    unit: 'ML',
    resultCurrency,
    exchangeRate: zigPerUsd ? { ...exchangeRate } : null,
    bandLines: [],
    rawRateUsdPerMl: category.rateUsdPerMl,
    waterChargeUsd,
    fixedCharges,
    minimumAdjustment: null,
    levies,
    subtotalBeforeArrearsUsd,
    arrearsOriginal: roundMoney(arrearsAmount),
    arrearsCurrency,
    arrearsUsd,
    totalUsd,
    totalZig,
    subtotalDisplay,
    arrearsDisplay,
    totalDisplay,
    warnings,
  };
}

export function buildTextSummary(result: CalculationResult): string {
  const lines: string[] = [
    'ZINWA Water Bill Assistant — Independent Estimate',
    `Type: ${result.waterType === 'standard' ? 'Standard Water' : 'Raw Water'}`,
    `Category: ${result.categoryName}`,
  ];

  if (
    result.waterType === 'standard' &&
    result.previousReading !== null &&
    result.currentReading !== null
  ) {
    lines.push(
      `Readings: ${formatNumber(result.previousReading, 3)} m³ → ${formatNumber(result.currentReading, 3)} m³`
    );
    lines.push(`Consumption: ${formatNumber(result.consumption, 3)} m³`);
    lines.push(
      `Method: ${result.methodUsed === 'progressive' ? 'Progressive bands' : 'Whole-band rate'}`
    );
    for (const band of result.bandLines) {
      lines.push(
        `• ${band.label}: ${formatNumber(band.unitsM3, 3)} m³ × ${formatAmount(band.rateUsd, 'USD')} = ${formatAmount(band.amountDisplay, result.resultCurrency)}`
      );
    }
  } else {
    lines.push(`Volume: ${formatNumber(result.consumption, 3)} ML`);
    if (result.rawRateUsdPerMl !== null) {
      lines.push(`Rate: ${formatAmount(result.rawRateUsdPerMl, 'USD')} per million litres`);
    }
  }

  for (const charge of result.fixedCharges) {
    lines.push(`• ${charge.label}: ${formatAmount(charge.amountDisplay, result.resultCurrency)}`);
  }
  if (result.minimumAdjustment) {
    lines.push(
      `• ${result.minimumAdjustment.label}: ${formatAmount(result.minimumAdjustment.amountDisplay, result.resultCurrency)}`
    );
  }
  for (const levy of result.levies) {
    lines.push(`• ${levy.label}: ${formatAmount(levy.amountDisplay, result.resultCurrency)}`);
  }

  lines.push(`Water Subtotal: ${formatAmount(result.subtotalDisplay, result.resultCurrency)}`);

  if (result.arrearsOriginal > 0) {
    lines.push(`Arrears: ${formatAmount(result.arrearsDisplay, result.resultCurrency)}`);
  }
  if (result.otherChargesDisplay && result.otherChargesDisplay !== 0) {
    lines.push(
      `Other charges: ${formatAmount(result.otherChargesDisplay, result.resultCurrency)}`
    );
  }

  lines.push(`Estimated Total: ${formatAmount(result.totalDisplay, result.resultCurrency)}`);
  lines.push(`Tariff Reference: ${result.tariffVersion} (${result.tariffEffectiveDate})`);
  lines.push('Note: Independent estimate only — not an official ZINWA bill.');

  return lines.join('\n');
}

/** Text typed by a person: neutralise spreadsheet formulas (=, +, -, @). Never use on numeric columns. */
function textCell(value: string | null | undefined): string {
  const str = value ?? '';
  return /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportTestLogToCsv(entries: TestLogEntry[]): string {
  const headers = [
    'Date',
    'Water Type',
    'Category',
    'Previous Reading (m3)',
    'Current Reading (m3)',
    'Consumption',
    'Unit',
    'Currency',
    'Estimated Amount',
    'Actual Amount',
    'Difference (Est - Act)',
    'Percentage Difference (%)',
    'Tariff Version',
    'Tariff Effective Date',
    'Calculation Method',
    'Arrears Original',
    'Arrears Currency',
    'RBZ Rate (ZiG per USD)',
    'Exchange Rate Source',
    'Exchange Rate Date',
    'Actual Bill Date',
    'Notes',
  ];

  const rows = entries.map((entry) => {
    const hasActual = entry.actualAmount !== null && Number.isFinite(entry.actualAmount);
    const diff = hasActual ? roundMoney(entry.estimatedAmount - entry.actualAmount!) : null;
    const pctDiff =
      hasActual && entry.actualAmount !== 0
        ? Math.round(
            (((entry.estimatedAmount - entry.actualAmount!) / entry.actualAmount!) * 100 +
              Number.EPSILON) *
              100
          ) / 100
        : null;

    return [
      entry.createdAt,
      entry.waterType === 'standard' ? 'Standard Water' : 'Raw Water',
      textCell(entry.categoryName),
      entry.previousReading,
      entry.currentReading,
      entry.consumption,
      entry.unit,
      entry.resultCurrency,
      entry.estimatedAmount.toFixed(2),
      hasActual ? entry.actualAmount!.toFixed(2) : '',
      diff !== null ? diff.toFixed(2) : '',
      pctDiff !== null ? pctDiff.toFixed(2) : '',
      textCell(entry.tariffVersion),
      entry.tariffEffectiveDate,
      entry.methodUsed === 'progressive'
        ? 'Progressive bands'
        : entry.methodUsed === 'whole-band'
          ? 'Whole-band rate'
          : 'Flat rate per ML',
      entry.arrearsOriginal.toFixed(2),
      entry.arrearsCurrency,
      entry.exchangeRateSnapshot?.zigPerUsd ?? '',
      textCell(entry.exchangeRateSnapshot?.source),
      entry.exchangeRateSnapshot?.effectiveDate ?? '',
      entry.actualBillDate,
      textCell(entry.notes),
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
}
