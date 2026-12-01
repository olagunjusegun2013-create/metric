import type { ApiLogEntry, PlatformSettingsState } from '../../src/types/flight.ts';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  storedAt: string;
}

const cacheStore = new Map<string, CacheEntry<unknown>>();
const apiLogs: ApiLogEntry[] = [];

const providerStats = {
  ignav: {
    requestCount: 0,
    errorCount: 0,
    lastSuccessAt: null as string | null,
    lastError: null as string | null,
  },
  amadeus: {
    requestCount: 0,
    errorCount: 0,
    lastSuccessAt: null as string | null,
    lastError: null as string | null,
  },
};

let totalSearchesCount = 0;

let platformSettings: PlatformSettingsState = {
  defaultCurrency: 'NGN',
  ignavEnabled: true,
  amadeusEnabled: true,
  demoFallbackEnabled: true,
  cacheTtlSeconds: 300,
};

export function getPlatformSettings(): PlatformSettingsState {
  return { ...platformSettings };
}

export function updatePlatformSettings(next: Partial<PlatformSettingsState>): PlatformSettingsState {
  platformSettings = {
    ...platformSettings,
    ...next,
  };
  return { ...platformSettings };
}

export function incrementSearchCounter(): void {
  totalSearchesCount += 1;
}

export function getTotalSearchesCount(): number {
  return totalSearchesCount;
}

export function getCached<T>(key: string): { value: T; storedAt: string; isStale: boolean } | null {
  const entry = cacheStore.get(key);
  if (!entry) return null;
  const now = Date.now();
  return {
    value: entry.value as T,
    storedAt: entry.storedAt,
    isStale: now > entry.expiresAt,
  };
}

export function setCached<T>(key: string, value: T, ttlSeconds = platformSettings.cacheTtlSeconds): void {
  cacheStore.set(key, {
    value,
    expiresAt: Date.now() + ttlSeconds * 1000,
    storedAt: new Date().toISOString(),
  });
}

export function recordApiMetric(
  provider: 'ignav' | 'amadeus',
  endpoint: string,
  statusCode: number,
  latencyMs: number,
  success: boolean,
  message: string
): void {
  const stats = providerStats[provider];
  stats.requestCount += 1;
  if (success) {
    stats.lastSuccessAt = new Date().toISOString();
  } else {
    stats.errorCount += 1;
    stats.lastError = message;
  }

  apiLogs.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: new Date().toISOString(),
    provider,
    endpoint,
    statusCode,
    latencyMs,
    success,
    message,
  });

  if (apiLogs.length > 100) {
    apiLogs.length = 100;
  }
}

export function getProviderStats() {
  return {
    ignav: { ...providerStats.ignav },
    amadeus: { ...providerStats.amadeus },
  };
}

export function getRecentApiLogs(limit = 40): ApiLogEntry[] {
  return apiLogs.slice(0, limit);
}

export async function fetchWithTimeoutAndRetry(
  url: string,
  options: RequestInit,
  timeoutMs = 8000,
  maxRetries = 2
): Promise<Response> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (response.status === 429 || response.status >= 500) {
        if (attempt < maxRetries) {
          const backoffMs = 250 * Math.pow(2, attempt);
          await new Promise((resolve) => setTimeout(resolve, backoffMs));
          continue;
        }
      }

      return response;
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      if (attempt < maxRetries) {
        const backoffMs = 250 * Math.pow(2, attempt);
        await new Promise((resolve) => setTimeout(resolve, backoffMs));
        continue;
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Upstream request failed after retries');
}
