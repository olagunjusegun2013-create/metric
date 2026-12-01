import type { CurrencyCode, PriceObservationPoint } from '../../src/types/flight.ts';
import { convertFromUsd, CURRENCY_RATES_FROM_USD } from '../data/airports.ts';

const observations: PriceObservationPoint[] = [];
const MAX_OBSERVATIONS = 500;

// Track alert evaluation timestamps in memory for server-side duplicate & cooldown protection
const alertCooldownMap = new Map<string, { lastPrice: number; lastNotifiedAt: number }>();
const COOLDOWN_MS = 6 * 60 * 60 * 1000; // 6 hours cooldown

let lastMonitorRunAt: string | null = null;
let totalAlertsTriggered = 0;

export function recordServerObservation(input: {
  route: string;
  origin: string;
  destination: string;
  travelDate: string;
  observedPrice: number;
  currency: CurrencyCode;
  airline: string;
  provider: string;
  isSampleData: boolean;
}): PriceObservationPoint {
  const entry: PriceObservationPoint = {
    id: `obs-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    route: input.route,
    origin: input.origin,
    destination: input.destination,
    travelDate: input.travelDate,
    observedPrice: input.observedPrice,
    currency: input.currency,
    airline: input.airline,
    provider: input.provider,
    isSampleData: input.isSampleData,
    observedAt: new Date().toISOString(),
  };

  observations.push(entry);
  if (observations.length > MAX_OBSERVATIONS) {
    observations.shift();
  }
  return entry;
}

export function getRouteObservations(
  origin: string,
  destination: string,
  targetCurrency: CurrencyCode
): {
  observations: PriceObservationPoint[];
  summary: {
    count: number;
    lowestFare: number | null;
    highestFare: number | null;
    latestFare: number | null;
    trend: 'down' | 'up' | 'stable' | 'insufficient_data';
    currency: CurrencyCode;
  };
} {
  const routeKey = `${origin}-${destination}`;
  const matching = observations
    .filter((o) => o.route === routeKey)
    .map((o) => {
      if (o.currency === targetCurrency) return o;
      const usdRate = CURRENCY_RATES_FROM_USD[o.currency] || 1;
      const usdVal = o.observedPrice / usdRate;
      return {
        ...o,
        observedPrice: convertFromUsd(usdVal, targetCurrency),
        currency: targetCurrency,
      };
    });

  if (matching.length === 0) {
    return {
      observations: [],
      summary: {
        count: 0,
        lowestFare: null,
        highestFare: null,
        latestFare: null,
        trend: 'insufficient_data',
        currency: targetCurrency,
      },
    };
  }

  const prices = matching.map((m) => m.observedPrice);
  const lowestFare = Math.min(...prices);
  const highestFare = Math.max(...prices);
  const latestFare = prices[prices.length - 1];

  let trend: 'down' | 'up' | 'stable' | 'insufficient_data' = 'insufficient_data';
  if (prices.length >= 2) {
    const prev = prices[prices.length - 2];
    if (latestFare < prev * 0.98) trend = 'down';
    else if (latestFare > prev * 1.02) trend = 'up';
    else trend = 'stable';
  }

  return {
    observations: matching,
    summary: {
      count: matching.length,
      lowestFare,
      highestFare,
      latestFare,
      trend,
      currency: targetCurrency,
    },
  };
}

export function shouldTriggerAlertNotification(
  alertId: string,
  currentFare: number,
  targetPrice: number,
  lastNotifiedAtIso?: string
): { trigger: boolean; reason: string } {
  if (currentFare > targetPrice) {
    return { trigger: false, reason: 'Above target price' };
  }

  const now = Date.now();
  const cached = alertCooldownMap.get(alertId);
  const previousNotifiedMs = lastNotifiedAtIso ? Date.parse(lastNotifiedAtIso) : cached?.lastNotifiedAt;

  if (cached && cached.lastPrice === currentFare && previousNotifiedMs && now - previousNotifiedMs < COOLDOWN_MS) {
    return { trigger: false, reason: 'Unchanged fare within cooldown window' };
  }

  if (previousNotifiedMs && now - previousNotifiedMs < COOLDOWN_MS && (!cached || currentFare >= cached.lastPrice)) {
    return { trigger: false, reason: 'Cooldown active' };
  }

  alertCooldownMap.set(alertId, { lastPrice: currentFare, lastNotifiedAt: now });
  totalAlertsTriggered += 1;
  return { trigger: true, reason: 'Target fare reached' };
}

export function markMonitorRun(): string {
  lastMonitorRunAt = new Date().toISOString();
  return lastMonitorRunAt;
}

export function getMonitorTelemetry() {
  return {
    totalObservations: observations.length,
    totalAlertsTriggered,
    lastMonitorRunAt,
  };
}
