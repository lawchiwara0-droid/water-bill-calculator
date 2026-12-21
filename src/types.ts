export type Currency = 'USD' | 'ZiG';

export type TariffMethod = 'progressive' | 'whole-band';

export type LevyType = 'percentage' | 'fixed';

/** How often a fixed charge applies. Unverified against real ZINWA bills, so configurable. */
export type FixedChargePeriod = 'per-month' | 'per-year' | 'per-bill';

/** What a percentage levy is calculated on. */
export type LevyBase = 'water' | 'water-fixed' | 'water-fixed-minimum';

export type WaterType = 'standard' | 'raw';

export type AppView = 'calculator' | 'raw-water' | 'test-log' | 'admin';

export interface TariffBand {
  id: string;
  /** Size of this band in m³. `null` represents an open-ended final band ("Above X m³"). */
  blockSize: number | null;
  /** Rate in USD per cubic metre (m³). */
  rateUsd: number;
}

export interface StandardCategory {
  id: string;
  name: string;
  description: string;
  active: boolean;
  /** Configurable calculation method pending verification against actual ZINWA bills. */
  method: TariffMethod;
  /** Optional category-specific monthly fixed charge in USD (disabled by default). */
  fixedChargeEnabled: boolean;
  fixedChargeUsd: number;
  /** Defaults to 'per-month' when absent (saved schedules from earlier versions). */
  fixedChargePeriod?: FixedChargePeriod;
  /** Optional category-specific minimum water charge in USD (disabled by default). */
  minimumChargeEnabled: boolean;
  minimumChargeUsd: number;
  bands: TariffBand[];
}

export interface RawWaterCategory {
  id: string;
  name: string;
  active: boolean;
  /** Rate in USD per million litres (ML). */
  rateUsdPerMl: number;
}

export interface LevyConfig {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  appliesTo: 'standard' | 'raw' | 'both';
  type: LevyType;
  /** Percentage (e.g. 5 for 5%) or fixed USD amount depending on `type`. */
  value: number;
  /** Percentage levies only. Defaults to 'water-fixed-minimum' (the original behaviour). */
  base?: LevyBase;
}

export interface GlobalChargesConfig {
  fixedChargeEnabled: boolean;
  fixedChargeName: string;
  fixedChargeUsd: number;
  fixedChargePeriod?: FixedChargePeriod;
  minimumChargeEnabled: boolean;
  minimumChargeName: string;
  minimumChargeUsd: number;
  /** Whether the minimum is compared with the water charge alone (default) or water + fixed. */
  minimumChargeBasis?: 'water' | 'water-fixed';
  levies: LevyConfig[];
}

export interface TariffSchedule {
  version: string;
  effectiveDate: string;
  referenceLabel: string;
  notes: string;
  savedAt: string;
  standardCategories: StandardCategory[];
  rawWaterCategories: RawWaterCategory[];
  globalCharges: GlobalChargesConfig;
}

export interface ExchangeRateConfig {
  /** Number of ZiG per US$1. `null` when not yet configured by the administrator. */
  zigPerUsd: number | null;
  source: string;
  effectiveDate: string;
  updatedAt: string;
}

export interface BandBreakdownLine {
  bandId: string;
  label: string;
  fromM3: number;
  toM3: number | null;
  unitsM3: number;
  rateUsd: number;
  amountUsd: number;
  amountDisplay: number;
}

export interface ChargeLine {
  id: string;
  label: string;
  detail: string;
  amountUsd: number;
  amountDisplay: number;
}

export interface CalculationResult {
  ok: true;
  waterType: WaterType;
  categoryId: string;
  categoryName: string;
  tariffVersion: string;
  tariffEffectiveDate: string;
  tariffReferenceLabel: string;
  methodUsed: TariffMethod | 'flat-ml';
  previousReading: number | null;
  currentReading: number | null;
  consumption: number;
  unit: 'm³' | 'ML';
  /** Months covered by the bill (standard water only). */
  billingMonths?: number;
  resultCurrency: Currency;
  exchangeRate: ExchangeRateConfig | null;
  bandLines: BandBreakdownLine[];
  rawRateUsdPerMl: number | null;
  waterChargeUsd: number;
  fixedCharges: ChargeLine[];
  minimumAdjustment: ChargeLine | null;
  levies: ChargeLine[];
  subtotalBeforeArrearsUsd: number;
  arrearsOriginal: number;
  arrearsCurrency: Currency;
  arrearsUsd: number;
  otherChargesUsd?: number;
  otherChargesDisplay?: number;
  customerName?: string;
  accountNumber?: string;
  totalUsd: number;
  totalZig: number | null;
  subtotalDisplay: number;
  arrearsDisplay: number;
  totalDisplay: number;
  warnings: string[];
}

export interface CalculationError {
  ok: false;
  error: string;
  requiresExchangeRate?: boolean;
}

export type CalculationOutcome = CalculationResult | CalculationError;

export interface TestLogEntry {
  id: string;
  createdAt: string;
  waterType: WaterType;
  categoryName: string;
  customerName?: string;
  accountNumber?: string;
  previousReading: number | null;
  currentReading: number | null;
  consumption: number;
  unit: 'm³' | 'ML';
  resultCurrency: Currency;
  estimatedAmount: number;
  estimatedUsd: number;
  estimatedZig: number | null;
  arrearsOriginal: number;
  arrearsCurrency: Currency;
  tariffVersion: string;
  tariffEffectiveDate: string;
  tariffReferenceLabel: string;
  methodUsed: TariffMethod | 'flat-ml';
  exchangeRateSnapshot: ExchangeRateConfig | null;
  actualAmount: number | null;
  actualBillDate: string;
  notes: string;
  /** Full frozen snapshot of the calculation breakdown for auditability. */
  breakdownSnapshot: {
    bandLines: BandBreakdownLine[];
    fixedCharges: ChargeLine[];
    minimumAdjustment: ChargeLine | null;
    levies: ChargeLine[];
    subtotalBeforeArrearsUsd: number;
    waterChargeUsd: number;
    arrearsUsd: number;
    rawRateUsdPerMl: number | null;
  };
}
