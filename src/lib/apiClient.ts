import { searchAirportsLocal } from '../data/airports';
import type {
  AirportOption,
  ApiLogEntry,
  BookingLinkOption,
  CabinClass,
  CurrencyCode,
  DestinationDeal,
  FlexibleDateFare,
  FlightOffer,
  FlightSearchParams,
  PlatformSettingsState,
  PriceObservationPoint,
  ProviderStatus,
  RevalidatedOfferResponse,
} from '../types/flight';

async function parseJsonSafe<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: unknown = null;

  if (text.trim().length > 0) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const errObj = data && typeof data === 'object' ? (data as { error?: unknown }) : null;
    if (typeof errObj?.error === 'string' && errObj.error.trim().length > 0) {
      throw new Error(errObj.error);
    }
    if (res.status === 404) {
      throw new Error(
        'Flight API endpoint could not be reached (404). Please verify the backend server is running.'
      );
    }
    throw new Error(`Request failed (${res.status})`);
  }

  if (data === null || typeof data !== 'object') {
    throw new Error('Unexpected response format received from flight discovery server.');
  }

  return data as T;
}

export async function fetchAirports(query: string): Promise<AirportOption[]> {
  const localAirports = searchAirportsLocal(query, 12);
  try {
    const res = await fetch(`/api/airports?q=${encodeURIComponent(query)}`);
    const data = await parseJsonSafe<{ airports?: AirportOption[] }>(res);
    const remote = Array.isArray(data.airports) ? data.airports : [];
    if (remote.length === 0) {
      return localAirports;
    }
    const seen = new Set(remote.map((a) => a.iata));
    const merged = [...remote];
    for (const local of localAirports) {
      if (!seen.has(local.iata)) {
        seen.add(local.iata);
        merged.push(local);
      }
    }
    return merged.slice(0, 12);
  } catch {
    return localAirports;
  }
}

export interface SearchFlightsResponse {
  offers: FlightOffer[];
  providersUsed: string[];
  priceSource: 'live' | 'cached';
  isCached: boolean;
  isSampleData: boolean;
  isStale: boolean;
  retrievedAt: string;
  observedAt: string;
  notices: string[];
}

export async function searchFlightsApi(
  params: FlightSearchParams,
  options?: { forceRefresh?: boolean }
): Promise<SearchFlightsResponse> {
  const res = await fetch('/api/flights/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...params,
      forceRefresh: Boolean(options?.forceRefresh),
    }),
  });
  const raw = await parseJsonSafe<Partial<SearchFlightsResponse>>(res);
  const retrievedAt =
    typeof raw.retrievedAt === 'string' && raw.retrievedAt.length > 0
      ? raw.retrievedAt
      : new Date().toISOString();
  const observedAt =
    typeof raw.observedAt === 'string' && raw.observedAt.length > 0
      ? raw.observedAt
      : retrievedAt;
  const priceSource: 'live' | 'cached' =
    raw.priceSource === 'cached' || raw.isCached ? 'cached' : 'live';

  const normalizedOffers = Array.isArray(raw.offers)
    ? raw.offers.map((offer) => ({
        ...offer,
        stopAirports: Array.isArray(offer.stopAirports) ? offer.stopAirports : [],
        amadeusOfferKey:
          typeof offer.amadeusOfferKey === 'string' ? offer.amadeusOfferKey : undefined,
        baseFareAmount:
          typeof offer.baseFareAmount === 'number' ? offer.baseFareAmount : undefined,
        taxesAndFeesAmount:
          typeof offer.taxesAndFeesAmount === 'number' ? offer.taxesAndFeesAmount : undefined,
        seatsAvailable:
          typeof offer.seatsAvailable === 'number' ? offer.seatsAvailable : undefined,
        lastTicketingDate:
          typeof offer.lastTicketingDate === 'string' ? offer.lastTicketingDate : undefined,
        priceSource: offer.priceSource === 'cached' || offer.isCached ? ('cached' as const) : priceSource,
        isCached: Boolean(offer.isCached || priceSource === 'cached'),
        retrievedAt: offer.retrievedAt || retrievedAt,
        observedAt: offer.observedAt || observedAt,
      }))
    : [];

  return {
    offers: normalizedOffers,
    providersUsed: Array.isArray(raw.providersUsed) ? raw.providersUsed : [],
    priceSource,
    isCached: priceSource === 'cached',
    isSampleData: Boolean(raw.isSampleData),
    isStale: Boolean(raw.isStale),
    retrievedAt,
    observedAt,
    notices: Array.isArray(raw.notices)
      ? raw.notices.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      : [],
  };
}

export async function revalidateFlightOfferApi(payload: {
  ignavId?: string;
  amadeusOfferKey?: string;
  provider?: string;
  origin: string;
  destination: string;
  departureDate: string;
  returnDate?: string;
  tripType: 'one-way' | 'round-trip';
  passengers: number;
  adults?: number;
  children?: number;
  infants?: number;
  nonStopOnly?: boolean;
  cabinClass: CabinClass;
  currency: CurrencyCode;
  airlineCode: string;
  flightNumber: string;
  departureTime: string;
  previousFareAmount: number;
}): Promise<RevalidatedOfferResponse> {
  const res = await fetch('/api/flights/revalidate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const raw = await parseJsonSafe<Partial<RevalidatedOfferResponse>>(res);
  return {
    status: raw.status ?? 'unavailable',
    previousFareAmount:
      typeof raw.previousFareAmount === 'number'
        ? raw.previousFareAmount
        : payload.previousFareAmount,
    latestFareAmount: typeof raw.latestFareAmount === 'number' ? raw.latestFareAmount : null,
    baseFareAmount: typeof raw.baseFareAmount === 'number' ? raw.baseFareAmount : undefined,
    taxesAndFeesAmount:
      typeof raw.taxesAndFeesAmount === 'number' ? raw.taxesAndFeesAmount : undefined,
    seatsAvailable: typeof raw.seatsAvailable === 'number' ? raw.seatsAvailable : undefined,
    lastTicketingDate:
      typeof raw.lastTicketingDate === 'string' ? raw.lastTicketingDate : undefined,
    currency: raw.currency ?? payload.currency,
    priceDelta: typeof raw.priceDelta === 'number' ? raw.priceDelta : null,
    priceStatus: raw.priceStatus,
    priceSource: raw.priceSource === 'cached' ? 'cached' : 'live',
    provider: typeof raw.provider === 'string' ? raw.provider : undefined,
    retrievedAt:
      typeof raw.retrievedAt === 'string' && raw.retrievedAt.length > 0
        ? raw.retrievedAt
        : new Date().toISOString(),
    message: typeof raw.message === 'string' ? raw.message : '',
    updatedIgnavId: typeof raw.updatedIgnavId === 'string' ? raw.updatedIgnavId : undefined,
    links: Array.isArray(raw.links) ? raw.links : [],
  };
}

export async function fetchBookingLinksApi(ignavId: string): Promise<BookingLinkOption[]> {
  const res = await fetch('/api/flights/booking-links', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ignavId }),
  });
  const raw = await parseJsonSafe<{ links?: BookingLinkOption[] }>(res);
  return Array.isArray(raw.links) ? raw.links : [];
}

export async function searchFlexibleDatesApi(params: {
  origin: string;
  destination: string;
  centerDate: string;
  cabinClass: CabinClass;
  currency: CurrencyCode;
}): Promise<{ dates: FlexibleDateFare[]; isSampleData: boolean; provider: string }> {
  const res = await fetch('/api/flights/flexible-dates', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const raw = await parseJsonSafe<{
    dates?: FlexibleDateFare[];
    isSampleData?: boolean;
    provider?: string;
  }>(res);
  return {
    dates: Array.isArray(raw.dates) ? raw.dates : [],
    isSampleData: Boolean(raw.isSampleData),
    provider: typeof raw.provider === 'string' ? raw.provider : 'Ignav',
  };
}

export async function fetchDestinationHighlights(
  origin: string,
  currency: CurrencyCode
): Promise<{ deals: DestinationDeal[]; isSampleData: boolean }> {
  const res = await fetch(
    `/api/destinations/highlights?origin=${encodeURIComponent(origin)}&currency=${encodeURIComponent(currency)}`
  );
  const raw = await parseJsonSafe<{ deals?: DestinationDeal[]; isSampleData?: boolean }>(res);
  return {
    deals: Array.isArray(raw.deals) ? raw.deals : [],
    isSampleData: Boolean(raw.isSampleData),
  };
}

export async function fetchPriceIntelligence(
  origin: string,
  destination: string,
  currency: CurrencyCode
): Promise<{
  route: string;
  observations: PriceObservationPoint[];
  summary: {
    count: number;
    lowestFare: number | null;
    highestFare: number | null;
    latestFare: number | null;
    trend: 'down' | 'up' | 'stable' | 'insufficient_data';
    currency: CurrencyCode;
  };
}> {
  const res = await fetch(
    `/api/price-intelligence?origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}&currency=${encodeURIComponent(currency)}`
  );
  const raw = await parseJsonSafe<{
    route?: string;
    observations?: PriceObservationPoint[];
    summary?: {
      count: number;
      lowestFare: number | null;
      highestFare: number | null;
      latestFare: number | null;
      trend: 'down' | 'up' | 'stable' | 'insufficient_data';
      currency: CurrencyCode;
    };
  }>(res);
  return {
    route: typeof raw.route === 'string' ? raw.route : `${origin}-${destination}`,
    observations: Array.isArray(raw.observations) ? raw.observations : [],
    summary: raw.summary ?? {
      count: 0,
      lowestFare: null,
      highestFare: null,
      latestFare: null,
      trend: 'insufficient_data',
      currency,
    },
  };
}

export async function evaluatePriceAlertsApi(
  token: string,
  alerts: Array<{
    id: string;
    origin: string;
    destination: string;
    travelDate: string;
    cabinClass: CabinClass;
    targetPrice: number;
    currency: CurrencyCode;
    lastNotifiedAt?: string;
  }>
): Promise<{
  evaluations: Array<{
    alertId: string;
    observedPrice: number;
    currency: CurrencyCode;
    airline: string;
    triggered: boolean;
    reason: string;
    emailSent: boolean;
  }>;
  checkedAt: string;
}> {
  const res = await fetch('/api/price-alerts/evaluate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ alerts }),
  });
  const raw = await parseJsonSafe<{
    evaluations?: Array<{
      alertId: string;
      observedPrice: number;
      currency: CurrencyCode;
      airline: string;
      triggered: boolean;
      reason: string;
      emailSent: boolean;
    }>;
    checkedAt?: string;
  }>(res);
  return {
    evaluations: Array.isArray(raw.evaluations) ? raw.evaluations : [],
    checkedAt: typeof raw.checkedAt === 'string' ? raw.checkedAt : new Date().toISOString(),
  };
}

export async function fetchAdminOverview(token: string): Promise<{
  settings: PlatformSettingsState;
  providers: ProviderStatus[];
  totalSearches: number;
  monitor: {
    totalObservations: number;
    totalAlertsTriggered: number;
    lastMonitorRunAt: string | null;
  };
  apiLogs: ApiLogEntry[];
  notificationLogs: Array<{
    id: string;
    timestamp: string;
    route: string;
    channel: string;
    delivered: boolean;
    summary: string;
  }>;
}> {
  const res = await fetch('/api/admin/overview', {
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseJsonSafe(res);
}

export async function updateAdminSettingsApi(
  token: string,
  settings: Partial<PlatformSettingsState>
): Promise<{ settings: PlatformSettingsState }> {
  const res = await fetch('/api/admin/settings', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(settings),
  });
  return parseJsonSafe(res);
}

export async function runAdminMonitorSweep(token: string): Promise<{ recorded: number; runAt: string }> {
  const res = await fetch('/api/admin/run-monitor', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseJsonSafe(res);
}
