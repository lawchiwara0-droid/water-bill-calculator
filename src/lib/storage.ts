import {
  createDefaultExchangeRate,
  createDefaultTariffSchedule,
} from '../data/defaultTariffs';
import { ExchangeRateConfig, TariffSchedule, TestLogEntry } from '../types';

const KEYS = {
  activeSchedule: 'zinwa_assistant_active_schedule_v1',
  scheduleHistory: 'zinwa_assistant_schedule_history_v1',
  exchangeRate: 'zinwa_assistant_exchange_rate_v1',
  exchangeHistory: 'zinwa_assistant_exchange_history_v1',
  testLog: 'zinwa_assistant_test_log_v1',
} as const;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage quota or unavailable — keep state working in memory.
  }
}

export function loadActiveSchedule(): TariffSchedule {
  const defaultSchedule = createDefaultTariffSchedule();
  const saved = readJson<TariffSchedule | null>(KEYS.activeSchedule, null);
  if (!saved || !Array.isArray(saved.standardCategories) || !Array.isArray(saved.rawWaterCategories)) {
    return defaultSchedule;
  }
  return saved;
}

export function saveActiveSchedule(schedule: TariffSchedule): void {
  writeJson(KEYS.activeSchedule, schedule);
}

export function loadScheduleHistory(): TariffSchedule[] {
  const saved = readJson<TariffSchedule[] | null>(KEYS.scheduleHistory, null);
  if (!saved || !Array.isArray(saved) || saved.length === 0) {
    return [createDefaultTariffSchedule()];
  }
  return saved;
}

export function saveScheduleHistory(history: TariffSchedule[]): void {
  writeJson(KEYS.scheduleHistory, history);
}

export function loadExchangeRate(): ExchangeRateConfig {
  const saved = readJson<ExchangeRateConfig | null>(KEYS.exchangeRate, null);
  if (!saved) return createDefaultExchangeRate();
  return saved;
}

export function saveExchangeRate(rate: ExchangeRateConfig): void {
  writeJson(KEYS.exchangeRate, rate);
}

export function loadExchangeHistory(): ExchangeRateConfig[] {
  return readJson<ExchangeRateConfig[]>(KEYS.exchangeHistory, []);
}

export function saveExchangeHistory(history: ExchangeRateConfig[]): void {
  writeJson(KEYS.exchangeHistory, history);
}

export function loadTestLog(): TestLogEntry[] {
  const saved = readJson<TestLogEntry[]>(KEYS.testLog, []);
  return Array.isArray(saved) ? saved : [];
}

export function saveTestLog(entries: TestLogEntry[]): void {
  writeJson(KEYS.testLog, entries);
}
