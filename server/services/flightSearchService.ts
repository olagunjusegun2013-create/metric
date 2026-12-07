import type {
  CabinClass,
  CurrencyCode,
  DestinationDeal,
  FlexibleDateFare,
  FlightOffer,
  FlightSearchParams,
  ProviderStatus,
  RevalidatedOfferResponse,
} from '../../src/types/flight.ts';
import { AIRPORT_MAP } from '../data/airports.ts';
import {
  getPlatformSettings,
  getProviderStats,
  incrementSearchCounter,
} from './cacheAndRateLimit.ts';
import { getRouteObservations, recordServerObservation } from './priceMonitoringService.ts';
import { AmadeusAdapter } from './providers/amadeusAdapter.ts';
import type { FareSearchOptions, FareSearchResult } from './providers/fareProvider.ts';
import {
  IgnavService,
  UpstreamApiError,
  type RevalidateOfferInput,
} from './providers/ignavService.ts';

const ignavService = new IgnavService();
const amadeusAdapter = new AmadeusAdapter();

export interface AggregatedSearchResponse {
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

export async function searchFlightsAggregated(
  params: FlightSearchParams,
  options?: FareSearchOptions
): Promise<AggregatedSearchResponse> {
  incrementSearchCounter();
  const settings = getPlatformSettings();

  const ignavReady = settings.ignavEnabled && ignavService.isConfigured();
  const amadeusReady = settings.amadeusEnabled && amadeusAdapter.isConfigured();

  const tasks: Promise<FareSearchResult>[] = [];

  if (ignavReady) {
    tasks.push(ignavService.searchFlights(params, options));
  }

  if (amadeusReady) {
    tasks.push(amadeusAdapter.searchFlights(params, options));
  }

  if (tasks.length === 0) {
    if (!settings.ignavEnabled && !settings.amadeusEnabled) {
      throw new UpstreamApiError(
        503,
        'All flight discovery providers are currently disabled by platform settings.'
      );
    }
    throw new UpstreamApiError(
      503,
      'No live flight provider credentials are configured on this server. Add IGNAV_API_KEY (or AMADEUS_CLIENT_ID and AMADEUS_CLIENT_SECRET) in your hosting Environment Variables (e.g., Vercel Project Settings) and redeploy.'
    );
  }

  const settled = await Promise.allSettled(tasks);
  const allOffers: FlightOffer[] = [];
  const providersUsed: string[] = [];
  const notices: string[] = [];
  let isSampleData = false;
  let isCached = false;
  let isStale = false;
  let hasLiveOffers = false;
  let retrievedAt = new Date().toISOString();
  let observedAt = retrievedAt;
  let firstErrorStatus = 503;

  for (const res of settled) {
    if (res.status === 'fulfilled') {
      allOffers.push(...res.value.offers);
      providersUsed.push(res.value.provider);
      if (res.value.isSampleData) isSampleData = true;
      if (res.value.isCached || res.value.priceSource === 'cached') {
        isCached = true;
      } else {
        hasLiveOffers = true;
      }
      if (res.value.isStale) isStale = true;
      if (res.value.notice) notices.push(res.value.notice);
      if (res.value.retrievedAt) retrievedAt = res.value.retrievedAt;
      if (res.value.observedAt) observedAt = res.value.observedAt;
    } else {
      if (
        res.reason instanceof UpstreamApiError &&
        (res.reason.statusCode === 400 ||
          res.reason.statusCode === 401 ||
          res.reason.statusCode === 429)
      ) {
        firstErrorStatus = res.reason.statusCode;
      }
      notices.push(res.reason instanceof Error ? res.reason.message : 'Provider query failed');
    }
  }

  if (allOffers.length === 0 && notices.length > 0 && providersUsed.length === 0) {
    throw new UpstreamApiError(firstErrorStatus, notices.join(' | '));
  }

  // Strictly sort cheapest-first using actual retrieved prices
  const sortedOffers = [...allOffers].sort((a, b) => a.fareAmount - b.fareAmount);
  const overallPriceSource: 'live' | 'cached' =
    hasLiveOffers ? 'live' : isCached ? 'cached' : 'live';

  // Record the lowest observed fare into the server observation log for Price Intelligence
  if (sortedOffers.length > 0) {
    const cheapest = sortedOffers[0];
    recordServerObservation({
      route: `${params.origin}-${params.destination}`,
      origin: params.origin,
      destination: params.destination,
      travelDate: params.departureDate,
      observedPrice: cheapest.fareAmount,
      currency: cheapest.currency,
      airline: cheapest.airline,
      provider: cheapest.provider,
      isSampleData: cheapest.isSampleData,
    });
  }

  return {
    offers: sortedOffers,
    providersUsed,
    priceSource: overallPriceSource,
    isCached: overallPriceSource === 'cached',
    isSampleData,
    isStale,
    retrievedAt,
    observedAt,
    notices,
  };
}

export async function revalidateFlightOffer(
  input: RevalidateOfferInput & { amadeusOfferKey?: string; provider?: string }
): Promise<RevalidatedOfferResponse> {
  if (input.amadeusOfferKey || input.provider === 'Amadeus') {
    return amadeusAdapter.priceOffer({
      amadeusOfferKey: input.amadeusOfferKey,
      previousFareAmount: input.previousFareAmount,
      currency: input.currency,
    });
  }
  if (!ignavService.isConfigured()) {
    if (amadeusAdapter.isConfigured()) {
      return amadeusAdapter.priceOffer({
        amadeusOfferKey: input.amadeusOfferKey,
        previousFareAmount: input.previousFareAmount,
        currency: input.currency,
      });
    }
    throw new UpstreamApiError(
      503,
      'No live flight provider credentials are configured on this server. Add IGNAV_API_KEY (or AMADEUS_CLIENT_ID and AMADEUS_CLIENT_SECRET) in your hosting Environment Variables and redeploy.'
    );
  }
  return ignavService.revalidateOffer(input);
}

export async function searchFlexibleDatesAggregated(
  origin: string,
  destination: string,
  centerDate: string,
  cabinClass: CabinClass,
  currency: CurrencyCode
): Promise<{ dates: FlexibleDateFare[]; isSampleData: boolean; provider: string }> {
  const settings = getPlatformSettings();
  if (settings.ignavEnabled && ignavService.isConfigured()) {
    return ignavService.searchFlexibleDates(origin, destination, centerDate, cabinClass, currency);
  }
  if (settings.amadeusEnabled && amadeusAdapter.isConfigured()) {
    return amadeusAdapter.searchFlexibleDates(origin, destination, centerDate, cabinClass, currency);
  }
  return { dates: [], isSampleData: false, provider: 'None' };
}

export async function getBookingLinksForItinerary(ignavId: string) {
  return ignavService.getBookingLinks(ignavId);
}

export async function lookupAirportsWithProvider(query: string) {
  const settings = getPlatformSettings();
  if (settings.ignavEnabled && ignavService.isConfigured()) {
    return ignavService.lookupAirports(query);
  }
  if (settings.amadeusEnabled && amadeusAdapter.isConfigured()) {
    return amadeusAdapter.lookupAirports(query);
  }
  return [];
}

export function getDestinationHighlights(
  originIata: string,
  currency: CurrencyCode
): { deals: DestinationDeal[]; isSampleData: boolean } {
  const curated: Array<{
    iata: string;
    origin: string;
    airline: string;
    duration: string;
    stops: number;
    category: DestinationDeal['category'];
    continent: string;
    imageUrl?: string;
    tagline: string;
  }> = [
    {
      iata: 'CDG',
      origin: originIata || 'LOS',
      airline: 'Air France / Royal Air Maroc',
      duration: '6h 40m',
      stops: 0,
      category: 'International',
      continent: 'Europe',
      imageUrl: '/src/assets/images/hero_paris_editorial_1796040099913.jpg',
      tagline: 'Golden boulevards along the Seine, timeless galleries, and twilight dining',
    },
    {
      iata: 'DXB',
      origin: originIata || 'LOS',
      airline: 'Emirates / Ethiopian Airlines',
      duration: '7h 45m',
      stops: 0,
      category: 'International',
      continent: 'Middle East',
      imageUrl: '/src/assets/images/dest_dubai_dusk_1796035502637.jpg',
      tagline: 'Gulf transit gateway and direct West Africa widebody service',
    },
    {
      iata: 'JTR',
      origin: originIata || 'LOS',
      airline: 'Lufthansa / Aegean Connections',
      duration: '9h 25m',
      stops: 1,
      category: 'International',
      continent: 'Europe',
      imageUrl: '/src/assets/images/hero_santorini_caldera_1796040100818.jpg',
      tagline: 'Cliffside Cycladic calm suspended above the Aegean caldera',
    },
    {
      iata: 'HND',
      origin: originIata || 'LOS',
      airline: 'Qatar Airways / Emirates',
      duration: '16h 20m',
      stops: 1,
      category: 'International',
      continent: 'Asia',
      imageUrl: '/src/assets/images/hero_tokyo_twilight_1796040102503.jpg',
      tagline: 'Architectural skylines at dusk framed by serene gardens and Mount Fuji',
    },
    {
      iata: 'MLE',
      origin: originIata || 'LOS',
      airline: 'Qatar Airways / Emirates',
      duration: '12h 10m',
      stops: 1,
      category: 'International',
      continent: 'Asia',
      imageUrl: '/src/assets/images/hero_maldives_atoll_1796040100724.jpg',
      tagline: 'Coral-ringed turquoise lagoons and quiet overwater sanctuary',
    },
    {
      iata: 'CPT',
      origin: 'JNB',
      airline: 'South African Airways',
      duration: '2h 10m',
      stops: 0,
      category: 'Domestic Africa',
      continent: 'Africa',
      imageUrl: '/src/assets/images/dest_cape_town_coast_1796035502802.jpg',
      tagline: 'Coastal Cape corridor with high daily departure frequency',
    },
    {
      iata: 'LHR',
      origin: originIata || 'LOS',
      airline: 'British Airways / Air Peace',
      duration: '6h 35m',
      stops: 0,
      category: 'International',
      continent: 'Europe',
      imageUrl: '/src/assets/images/dest_london_morning_1796035501630.jpg',
      tagline: 'Direct overnight departures from Lagos & Abuja to Heathrow',
    },
    {
      iata: 'NBO',
      origin: originIata || 'LOS',
      airline: 'Kenya Airways / RwandAir',
      duration: '5h 15m',
      stops: 0,
      category: 'Regional Africa',
      continent: 'Africa',
      imageUrl: '/src/assets/images/dest_nairobi_skyline_1796035501922.jpg',
      tagline: 'East African commercial hub with seamless weekday connections',
    },
    {
      iata: 'JFK',
      origin: originIata || 'LOS',
      airline: 'Delta Air Lines / United',
      duration: '11h 15m',
      stops: 0,
      category: 'International',
      continent: 'North America',
      imageUrl: '/src/assets/images/hero_newyork_editorial_1796040102290.jpg',
      tagline: 'Transatlantic non-stop and 1-stop fare comparisons',
    },
    {
      iata: 'ABV',
      origin: 'LOS',
      airline: 'Ibom Air / Air Peace',
      duration: '1h 15m',
      stops: 0,
      category: 'Cheapest',
      continent: 'Africa',
      tagline: 'Nigeria’s highest-frequency domestic capital shuttle',
    },
    {
      iata: 'ACC',
      origin: 'LOS',
      airline: 'Africa World Airlines',
      duration: '1h 05m',
      stops: 0,
      category: 'Cheapest',
      continent: 'Africa',
      tagline: 'Short-hop West African coastal business corridor',
    },
  ];

  const deals: DestinationDeal[] = curated.map((item, idx) => {
    const airport = AIRPORT_MAP.get(item.iata);
    const routeStats = getRouteObservations(item.origin, item.iata, currency);
    const verifiedPrices = routeStats.observations
      .filter((obs) => !obs.isSampleData && obs.observedPrice > 0)
      .map((obs) => obs.observedPrice);
    const lowestVerifiedFare = verifiedPrices.length > 0 ? Math.min(...verifiedPrices) : null;

    return {
      id: `deal-${item.origin}-${item.iata}-${idx}`,
      city: airport?.city ?? item.iata,
      country: airport?.country ?? '',
      continent: item.continent,
      iata: item.iata,
      originIata: item.origin,
      lowestFare: lowestVerifiedFare,
      currency,
      airline: item.airline,
      duration: item.duration,
      stops: item.stops,
      category: item.category,
      imageUrl: item.imageUrl,
      tagline: item.tagline,
      isSampleData: false,
    };
  });

  return { deals, isSampleData: false };
}

export function getProvidersHealth(): ProviderStatus[] {
  const settings = getPlatformSettings();
  const stats = getProviderStats();

  const ignavConfigured = ignavService.isConfigured();
  const amadeusConfigured = amadeusAdapter.isConfigured();

  return [
    {
      id: 'ignav',
      name: ignavService.name,
      role: 'Primary Discovery',
      configured: ignavConfigured,
      enabled: settings.ignavEnabled,
      status: !settings.ignavEnabled
        ? 'disabled'
        : ignavConfigured
          ? stats.ignav.lastError && !stats.ignav.lastSuccessAt
            ? 'error'
            : 'live'
          : 'sample_mode',
      lastSuccessAt: stats.ignav.lastSuccessAt,
      requestCount: stats.ignav.requestCount,
      errorCount: stats.ignav.errorCount,
      lastError: stats.ignav.lastError,
    },
    {
      id: 'amadeus',
      name: amadeusAdapter.name,
      role: 'Secondary Adapter',
      configured: amadeusConfigured,
      enabled: settings.amadeusEnabled,
      environment: amadeusAdapter.getEnvironment(),
      baseUrl: amadeusAdapter.getBaseUrl(),
      status: !settings.amadeusEnabled
        ? 'disabled'
        : amadeusConfigured
          ? stats.amadeus.lastError && !stats.amadeus.lastSuccessAt
            ? 'error'
            : 'live'
          : 'disabled',
      lastSuccessAt: stats.amadeus.lastSuccessAt,
      requestCount: stats.amadeus.requestCount,
      errorCount: stats.amadeus.errorCount,
      lastError: stats.amadeus.lastError,
    },
  ];
}
