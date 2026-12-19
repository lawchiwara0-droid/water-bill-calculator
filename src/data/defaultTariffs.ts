import { ExchangeRateConfig, StandardCategory, TariffSchedule } from '../types';

export const PUBLISHED_REFERENCE_VERSION = '2023-06-01 Reference';
export const PUBLISHED_REFERENCE_EFFECTIVE_DATE = '2023-06-01';
export const PUBLISHED_REFERENCE_LABEL =
  'Published 1 June 2023 ZINWA reference tariff schedule (not confirmed current December 2026 rates)';

const GOVERNMENT_BANDS = [
  { id: 'gov-1', blockSize: 10, rateUsd: 1.66 },
  { id: 'gov-2', blockSize: 10, rateUsd: 1.80 },
  { id: 'gov-3', blockSize: 10, rateUsd: 1.94 },
  { id: 'gov-4', blockSize: 10, rateUsd: 2.08 },
  { id: 'gov-5', blockSize: 10, rateUsd: 2.15 },
  { id: 'gov-6', blockSize: null, rateUsd: 2.21 },
];

export function createDefaultStandardCategories(): StandardCategory[] {
  return [
    {
      id: 'domestic',
      name: 'Domestic',
      description: 'Residential households',
      active: true,
      method: 'progressive',
      fixedChargeEnabled: false,
      fixedChargeUsd: 0,
      minimumChargeEnabled: false,
      minimumChargeUsd: 0,
      bands: [
        { id: 'dom-1', blockSize: 10, rateUsd: 1.04 },
        { id: 'dom-2', blockSize: 10, rateUsd: 1.66 },
        { id: 'dom-3', blockSize: 10, rateUsd: 1.80 },
        { id: 'dom-4', blockSize: 10, rateUsd: 1.94 },
        { id: 'dom-5', blockSize: 10, rateUsd: 2.08 },
        { id: 'dom-6', blockSize: null, rateUsd: 2.15 },
      ],
    },
    {
      id: 'government',
      name: 'Government',
      description: 'Ministries and government departments',
      active: true,
      method: 'progressive',
      fixedChargeEnabled: false,
      fixedChargeUsd: 0,
      minimumChargeEnabled: false,
      minimumChargeUsd: 0,
      bands: GOVERNMENT_BANDS.map((band) => ({ ...band })),
    },
    {
      id: 'parastatals',
      name: 'Parastatals',
      description: 'Uses the same bands and rates as Government',
      active: true,
      method: 'progressive',
      fixedChargeEnabled: false,
      fixedChargeUsd: 0,
      minimumChargeEnabled: false,
      minimumChargeUsd: 0,
      bands: GOVERNMENT_BANDS.map((band) => ({
        ...band,
        id: band.id.replace('gov-', 'par-'),
      })),
    },
    {
      id: 'business',
      name: 'Business',
      description: 'Commercial premises and shops',
      active: true,
      method: 'progressive',
      fixedChargeEnabled: false,
      fixedChargeUsd: 0,
      minimumChargeEnabled: false,
      minimumChargeUsd: 0,
      bands: [
        { id: 'bus-1', blockSize: 25, rateUsd: 1.52 },
        { id: 'bus-2', blockSize: 25, rateUsd: 1.66 },
        { id: 'bus-3', blockSize: 50, rateUsd: 2.08 },
        { id: 'bus-4', blockSize: null, rateUsd: 2.77 },
      ],
    },
    {
      id: 'industry',
      name: 'Industry',
      description: 'All consumption charged at $2.77 per m³',
      active: true,
      method: 'progressive',
      fixedChargeEnabled: false,
      fixedChargeUsd: 0,
      minimumChargeEnabled: false,
      minimumChargeUsd: 0,
      bands: [{ id: 'ind-1', blockSize: null, rateUsd: 2.77 }],
    },
    {
      id: 'institutions',
      name: 'Institutions, Schools and Churches',
      description: 'Non-commercial public institutions',
      active: true,
      method: 'progressive',
      fixedChargeEnabled: false,
      fixedChargeUsd: 0,
      minimumChargeEnabled: false,
      minimumChargeUsd: 0,
      bands: [
        { id: 'ins-1', blockSize: 25, rateUsd: 1.52 },
        { id: 'ins-2', blockSize: 25, rateUsd: 1.66 },
        { id: 'ins-3', blockSize: 50, rateUsd: 2.08 },
        { id: 'ins-4', blockSize: null, rateUsd: 2.21 },
      ],
    },
    {
      id: 'mines',
      name: 'Mines',
      description: 'All consumption charged at $2.77 per m³',
      active: true,
      method: 'progressive',
      fixedChargeEnabled: false,
      fixedChargeUsd: 0,
      minimumChargeEnabled: false,
      minimumChargeUsd: 0,
      bands: [{ id: 'min-1', blockSize: null, rateUsd: 2.77 }],
    },
  ];
}

export function createDefaultTariffSchedule(): TariffSchedule {
  return {
    version: PUBLISHED_REFERENCE_VERSION,
    effectiveDate: PUBLISHED_REFERENCE_EFFECTIVE_DATE,
    referenceLabel: PUBLISHED_REFERENCE_LABEL,
    notes:
      'Rates reflect the published 1 June 2023 ZINWA reference schedule. Fixed charges, minimum charges, and levies are left disabled by default until verified against actual ZINWA bills.',
    savedAt: new Date().toISOString(),
    standardCategories: createDefaultStandardCategories(),
    rawWaterCategories: [
      { id: 'raw-industry', name: 'Industry', active: true, rateUsdPerMl: 14.35 },
      {
        id: 'raw-estates',
        name: 'Commercial Agriculture (Estates)',
        active: true,
        rateUsdPerMl: 14.35,
      },
      {
        id: 'raw-a2',
        name: 'Commercial Agriculture (A2)',
        active: true,
        rateUsdPerMl: 10.76,
      },
      { id: 'raw-a1', name: 'A1 Farmers', active: true, rateUsdPerMl: 2.73 },
      {
        id: 'raw-local-authorities',
        name: 'Local Authorities',
        active: true,
        rateUsdPerMl: 14.35,
      },
      { id: 'raw-communal', name: 'Communal', active: true, rateUsdPerMl: 2.15 },
      { id: 'raw-mines', name: 'Mines', active: true, rateUsdPerMl: 80.0 },
    ],
    globalCharges: {
      fixedChargeEnabled: false,
      fixedChargeName: 'Fixed Charge',
      fixedChargeUsd: 0,
      minimumChargeEnabled: false,
      minimumChargeName: 'Minimum Charge',
      minimumChargeUsd: 0,
      levies: [],
    },
  };
}

/**
 * Exchange rate starts unset so the app never presents an invented
 * December 2026 RBZ exchange rate. Administrators must enter the
 * applicable RBZ rate (ZiG per US$1) with its source and effective date.
 */
export function createDefaultExchangeRate(): ExchangeRateConfig {
  return {
    zigPerUsd: null,
    source: '',
    effectiveDate: '',
    updatedAt: '',
  };
}

export const SAMPLE_CONSUMPTIONS_M3 = [5, 10, 15, 25, 50, 75, 120] as const;
