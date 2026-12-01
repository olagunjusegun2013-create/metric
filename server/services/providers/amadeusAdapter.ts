import crypto from 'node:crypto';
import { z } from 'zod';
import type {
  AirportOption,
  CabinClass,
  CurrencyCode,
  FlexibleDateFare,
  FlightLegSummary,
  FlightOffer,
  FlightSearchParams,
  RevalidatedOfferResponse,
} from '../../../src/types/flight.ts';
import { AIRLINE_WEBSITES, AIRPORT_MAP, searchAirportsLocal } from '../../data/airports.ts';
import {
  fetchWithTimeoutAndRetry,
  getCached,
  recordApiMetric,
  setCached,
} from '../cacheAndRateLimit.ts';
import type { FareProviderAdapter, FareSearchOptions, FareSearchResult } from './fareProvider.ts';
import { UpstreamApiError } from './ignavService.ts';

export type AmadeusEnvironment = 'test' | 'production';

interface AmadeusTokenState {
  token: string;
  expiresAt: number;
}

interface StoredAmadeusRawOffer {
  rawOffer: unknown;
  env: AmadeusEnvironment;
  expiresAt: number;
}

const tokenCacheByEnv = new Map<AmadeusEnvironment, AmadeusTokenState>();
const inFlightTokenByEnv = new Map<AmadeusEnvironment, Promise<string>>();
const rawOfferStore = new Map<string, StoredAmadeusRawOffer>();
const RAW_OFFER_TTL_MS = 30 * 60 * 1000;

export function resetAmadeusInternalStateForTests(): void {
  tokenCacheByEnv.clear();
  inFlightTokenByEnv.clear();
  rawOfferStore.clear();
}

const AmadeusErrorSchema = z.object({
  error: z.string().optional(),
  error_description: z.string().optional(),
  errors: z
    .array(
      z.object({
        code: z.union([z.number(), z.string()]).optional(),
        status: z.number().optional(),
        title: z.string().optional(),
        detail: z.string().optional(),
      })
    )
    .optional(),
});

const AmadeusSegmentSchema = z.object({
  carrierCode: z.string(),
  number: z.string(),
  departure: z.object({
    iataCode: z.string(),
    at: z.string(),
  }),
  arrival: z.object({
    iataCode: z.string(),
    at: z.string(),
  }),
  duration: z.string().optional(),
});

const AmadeusItinerarySchema = z.object({
  duration: z.string().optional(),
  segments: z.array(AmadeusSegmentSchema).min(1),
});

const AmadeusPriceSchema = z.object({
  currency: z.string(),
  total: z.union([z.string(), z.number()]),
  grandTotal: z.union([z.string(), z.number()]).optional(),
  base: z.union([z.string(), z.number()]).optional(),
  fees: z
    .array(
      z.object({
        amount: z.union([z.string(), z.number()]).optional(),
        type: z.string().optional(),
      })
    )
    .optional(),
});

const AmadeusFlightOfferSchema = z
  .object({
    id: z.string(),
    type: z.string().optional(),
    numberOfBookableSeats: z.number().optional(),
    lastTicketingDate: z.string().optional(),
    itineraries: z.array(AmadeusItinerarySchema).min(1),
    price: AmadeusPriceSchema,
    validatingAirlineCodes: z.array(z.string()).optional(),
    travelerPricings: z
      .array(
        z.object({
          travelerId: z.string().optional(),
          fareOption: z.string().optional(),
          travelerType: z.string().optional(),
          price: z
            .object({
              currency: z.string().optional(),
              total: z.union([z.string(), z.number()]).optional(),
              base: z.union([z.string(), z.number()]).optional(),
              taxes: z
                .array(
                  z.object({
                    amount: z.union([z.string(), z.number()]).optional(),
                    code: z.string().optional(),
                  })
                )
                .optional(),
            })
            .optional(),
          fareDetailsBySegment: z
            .array(
              z.object({
                cabin: z.string().optional(),
                includedCheckedBags: z
                  .object({
                    quantity: z.number().optional(),
                    weight: z.number().optional(),
                    weightUnit: z.string().optional(),
                  })
                  .optional(),
              })
            )
            .optional(),
        })
      )
      .optional(),
  })
  .passthrough();

const AmadeusSearchResponseSchema = z.object({
  data: z.array(AmadeusFlightOfferSchema).default([]),
  dictionaries: z
    .object({
      carriers: z.record(z.string(), z.string()).optional(),
    })
    .optional(),
});

const AmadeusPricingResponseSchema = z.object({
  data: z.object({
    type: z.string().optional(),
    flightOffers: z.array(AmadeusFlightOfferSchema).default([]),
  }),
  dictionaries: z
    .object({
      carriers: z.record(z.string(), z.string()).optional(),
    })
    .optional(),
});

function parseIsoDurationToMinutes(iso?: string): number {
  if (!iso) return 120;
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?/);
  if (!match) return 120;
  const hours = Number(match[1] || 0);
  const mins = Number(match[2] || 0);
  return hours * 60 + mins;
}

function formatDuration(minutes: number): string {
  const safeMins = Math.max(0, Math.round(minutes));
  const h = Math.floor(safeMins / 60);
  const m = safeMins % 60;
  return `${h}h ${m.toString().padStart(2, '0')}m`;
}

function mapCabinToAmadeus(
  cabin: CabinClass
): 'ECONOMY' | 'PREMIUM_ECONOMY' | 'BUSINESS' | 'FIRST' {
  switch (cabin) {
    case 'Premium Economy':
      return 'PREMIUM_ECONOMY';
    case 'Business':
      return 'BUSINESS';
    case 'First':
      return 'FIRST';
    default:
      return 'ECONOMY';
  }
}

function parseAmadeusItinerary(
  itin: z.infer<typeof AmadeusItinerarySchema>,
  carriers: Record<string, string>
): FlightLegSummary {
  const segments = itin.segments;
  const firstSeg = segments[0];
  const lastSeg = segments[segments.length - 1];
  const carrierCode = firstSeg.carrierCode;
  const airlineName =
    carriers[carrierCode] || AIRLINE_WEBSITES[carrierCode]?.name || carrierCode;
  const durationMinutes = itin.duration
    ? parseIsoDurationToMinutes(itin.duration)
    : segments.reduce((acc, s) => acc + parseIsoDurationToMinutes(s.duration), 0);
  const stopAirports = segments.slice(0, -1).map((s) => s.arrival.iataCode);

  return {
    airline: airlineName,
    airlineCode: carrierCode,
    flightNumber: `${carrierCode}${firstSeg.number}`,
    origin: firstSeg.departure.iataCode,
    destination: lastSeg.arrival.iataCode,
    departureDate: firstSeg.departure.at.slice(0, 10),
    departureTime: firstSeg.departure.at.slice(11, 16),
    arrivalTime: lastSeg.arrival.at.slice(11, 16),
    duration: formatDuration(durationMinutes),
    durationMinutes,
    stops: Math.max(0, segments.length - 1),
    stopAirports,
  };
}

function extractPriceBreakdown(
  offer: z.infer<typeof AmadeusFlightOfferSchema>
): { total: number; base?: number; taxesAndFees?: number } {
  const totalRaw = Number(offer.price.grandTotal ?? offer.price.total);
  const total = Math.round(Number.isFinite(totalRaw) ? totalRaw : 0);

  const baseRaw = offer.price.base !== undefined ? Number(offer.price.base) : NaN;
  const base = Number.isFinite(baseRaw) ? Math.round(baseRaw) : undefined;

  let taxesAndFees: number | undefined;
  if (typeof base === 'number') {
    taxesAndFees = Math.max(0, total - base);
  } else if (Array.isArray(offer.travelerPricings) && offer.travelerPricings.length > 0) {
    let summedTaxes = 0;
    for (const tp of offer.travelerPricings) {
      for (const tax of tp.price?.taxes ?? []) {
        const val = Number(tax.amount ?? 0);
        if (Number.isFinite(val)) summedTaxes += val;
      }
    }
    if (summedTaxes > 0) {
      taxesAndFees = Math.round(summedTaxes);
    }
  }

  return { total, base, taxesAndFees };
}

function extractBaggageSummary(
  offer: z.infer<typeof AmadeusFlightOfferSchema>
): string {
  const firstSegmentDetails = offer.travelerPricings?.[0]?.fareDetailsBySegment?.[0];
  const checked = firstSegmentDetails?.includedCheckedBags;
  if (!checked) return 'Check airline baggage policy';
  if (typeof checked.quantity === 'number') {
    return checked.quantity === 0
      ? '0 checked bags (carry-on rules apply)'
      : `${checked.quantity} checked bag${checked.quantity > 1 ? 's' : ''}`;
  }
  if (typeof checked.weight === 'number') {
    return `${checked.weight} ${checked.weightUnit || 'kg'} checked`;
  }
  return 'Check airline baggage policy';
}

function pruneRawOfferStore(): void {
  const now = Date.now();
  for (const [k, entry] of rawOfferStore.entries()) {
    if (now > entry.expiresAt) {
      rawOfferStore.delete(k);
    }
  }
  if (rawOfferStore.size > 500) {
    const excess = rawOfferStore.size - 500;
    let removed = 0;
    for (const k of rawOfferStore.keys()) {
      rawOfferStore.delete(k);
      removed += 1;
      if (removed >= excess) break;
    }
  }
}

function storeRawOffer(rawOffer: unknown, env: AmadeusEnvironment): string {
  pruneRawOfferStore();
  const key = crypto.randomUUID();
  rawOfferStore.set(key, {
    rawOffer,
    env,
    expiresAt: Date.now() + RAW_OFFER_TTL_MS,
  });
  return key;
}

async function parseAmadeusError(
  response: Response
): Promise<{ code?: string; detail: string }> {
  const raw = await response.json().catch(() => ({}));
  const parsed = AmadeusErrorSchema.safeParse(raw);
  if (parsed.success) {
    const first = parsed.data.errors?.[0];
    const code = first?.code !== undefined ? String(first.code) : parsed.data.error;
    const detail =
      first?.detail ||
      first?.title ||
      parsed.data.error_description ||
      parsed.data.error ||
      `HTTP ${response.status}`;
    return { code, detail };
  }
  return { detail: `HTTP ${response.status}` };
}

export class AmadeusAdapter implements FareProviderAdapter {
  readonly id = 'amadeus' as const;
  readonly name = 'Amadeus Fare Adapter';

  isConfigured(): boolean {
    return Boolean(
      process.env.AMADEUS_CLIENT_ID?.trim() && process.env.AMADEUS_CLIENT_SECRET?.trim()
    );
  }

  getEnvironment(): AmadeusEnvironment {
    return process.env.AMADEUS_ENV?.trim().toLowerCase() === 'production'
      ? 'production'
      : 'test';
  }

  getBaseUrl(): string {
    return this.getEnvironment() === 'production'
      ? 'https://api.amadeus.com'
      : 'https://test.api.amadeus.com';
  }

  private clearTokenCache(env: AmadeusEnvironment): void {
    tokenCacheByEnv.delete(env);
  }

  async getAccessToken(forceRefresh = false): Promise<string> {
    if (!this.isConfigured()) {
      throw new UpstreamApiError(
        503,
        'Amadeus API credentials (AMADEUS_CLIENT_ID / AMADEUS_CLIENT_SECRET) are not configured on the server.'
      );
    }

    const env = this.getEnvironment();
    const cached = tokenCacheByEnv.get(env);
    if (!forceRefresh && cached && Date.now() < cached.expiresAt - 60_000) {
      return cached.token;
    }

    const existingPromise = !forceRefresh ? inFlightTokenByEnv.get(env) : undefined;
    if (existingPromise) {
      return existingPromise;
    }

    const baseUrl = this.getBaseUrl();
    const started = Date.now();

    const tokenPromise = (async () => {
      const body = new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: process.env.AMADEUS_CLIENT_ID!.trim(),
        client_secret: process.env.AMADEUS_CLIENT_SECRET!.trim(),
      });

      const response = await fetchWithTimeoutAndRetry(
        `${baseUrl}/v1/security/oauth2/token`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: body.toString(),
        },
        8000,
        1
      );

      const latency = Date.now() - started;

      if (!response.ok) {
        const { detail } = await parseAmadeusError(response);
        recordApiMetric(
          'amadeus',
          '/v1/security/oauth2/token',
          response.status,
          latency,
          false,
          detail
        );
        if (response.status === 429) {
          throw new UpstreamApiError(
            429,
            `Amadeus authentication rate limit exceeded (${detail}). Please retry shortly.`
          );
        }
        if (response.status === 401 || response.status === 403) {
          throw new UpstreamApiError(
            401,
            `Amadeus OAuth2 authentication failed (${detail}). Check AMADEUS_CLIENT_ID, AMADEUS_CLIENT_SECRET, and AMADEUS_ENV.`
          );
        }
        throw new UpstreamApiError(503, `Amadeus OAuth2 service error (${detail}).`);
      }

      const data = (await response.json()) as { access_token?: string; expires_in?: number };
      if (!data.access_token) {
        throw new UpstreamApiError(503, 'Amadeus OAuth2 response missing access_token.');
      }

      const expiresInSec = typeof data.expires_in === 'number' && data.expires_in > 0 ? data.expires_in : 1799;
      tokenCacheByEnv.set(env, {
        token: data.access_token,
        expiresAt: Date.now() + expiresInSec * 1000,
      });
      recordApiMetric(
        'amadeus',
        '/v1/security/oauth2/token',
        response.status,
        latency,
        true,
        `OAuth2 token acquired (${env})`
      );
      return data.access_token;
    })();

    inFlightTokenByEnv.set(env, tokenPromise);
    try {
      return await tokenPromise;
    } finally {
      inFlightTokenByEnv.delete(env);
    }
  }

  private async fetchAmadeusWithAuthRetry(
    url: string,
    init: Omit<RequestInit, 'headers'> & { headers?: Record<string, string> },
    timeoutMs = 12000,
    maxRetries = 2
  ): Promise<Response> {
    const env = this.getEnvironment();
    let token = await this.getAccessToken(false);

    let response = await fetchWithTimeoutAndRetry(
      url,
      {
        ...init,
        headers: {
          ...(init.headers || {}),
          Authorization: `Bearer ${token}`,
        },
      },
      timeoutMs,
      maxRetries
    );

    if (response.status === 401) {
      this.clearTokenCache(env);
      token = await this.getAccessToken(true);
      response = await fetchWithTimeoutAndRetry(
        url,
        {
          ...init,
          headers: {
            ...(init.headers || {}),
            Authorization: `Bearer ${token}`,
          },
        },
        timeoutMs,
        1
      );
    }

    return response;
  }

  async searchFlights(
    params: FlightSearchParams,
    options?: FareSearchOptions
  ): Promise<FareSearchResult> {
    const nowIso = new Date().toISOString();
    if (!this.isConfigured()) {
      return {
        offers: [],
        provider: 'Amadeus (Not Configured)',
        priceSource: 'live',
        isCached: false,
        isSampleData: false,
        retrievedAt: nowIso,
        observedAt: nowIso,
      };
    }

    const env = this.getEnvironment();
    const adults = Math.max(1, Math.min(9, params.adults ?? params.passengers ?? 1));
    const children = Math.max(0, Math.min(8, params.children ?? 0));
    const infants = Math.max(0, Math.min(adults, params.infants ?? 0));

    if (adults + children > 9) {
      throw new UpstreamApiError(
        400,
        'Amadeus allows at most 9 seated passengers (adults + children) per search.'
      );
    }

    const cacheKey = `amadeus:search:${env}:${JSON.stringify({
      ...params,
      adults,
      children,
      infants,
    })}`;
    const cached = getCached<FareSearchResult>(cacheKey);

    const baseUrl = this.getBaseUrl();
    const started = Date.now();

    try {
      const qs = new URLSearchParams({
        originLocationCode: params.origin,
        destinationLocationCode: params.destination,
        departureDate: params.departureDate,
        adults: String(adults),
        travelClass: mapCabinToAmadeus(params.cabinClass),
        currencyCode: params.currency,
        max: '25',
      });
      if (children > 0) qs.set('children', String(children));
      if (infants > 0) qs.set('infants', String(infants));
      if (params.nonStopOnly) qs.set('nonStop', 'true');
      if (params.tripType === 'round-trip' && params.returnDate) {
        qs.set('returnDate', params.returnDate);
      }

      const response = await this.fetchAmadeusWithAuthRetry(
        `${baseUrl}/v2/shopping/flight-offers?${qs.toString()}`,
        { method: 'GET' },
        14000,
        2
      );

      const latency = Date.now() - started;

      if (!response.ok) {
        const { detail } = await parseAmadeusError(response);
        recordApiMetric(
          'amadeus',
          '/v2/shopping/flight-offers',
          response.status,
          latency,
          false,
          detail
        );

        if (response.status === 400) {
          throw new UpstreamApiError(400, `Amadeus rejected search parameters: ${detail}`);
        }
        if (response.status === 401 || response.status === 403) {
          throw new UpstreamApiError(401, `Amadeus authentication error: ${detail}`);
        }

        const isRateLimit = response.status === 429;
        if (!options?.forceRefresh && cached) {
          return {
            ...cached.value,
            offers: cached.value.offers.map((o) => ({
              ...o,
              priceSource: 'cached',
              isCached: true,
              isStale: true,
            })),
            priceSource: 'cached',
            isCached: true,
            isStale: true,
            notice: `Amadeus live API unavailable (${detail}). Showing previously cached fares from ${cached.storedAt} — these are not live prices.`,
          };
        }

        throw new UpstreamApiError(
          isRateLimit ? 429 : 503,
          isRateLimit
            ? `Amadeus rate limit reached (${detail}). Please wait briefly and try again.`
            : `Amadeus live flight search error: ${detail}`
        );
      }

      const raw = await response.json();
      const parsed = AmadeusSearchResponseSchema.parse(raw);
      const carriers = parsed.dictionaries?.carriers ?? {};
      const retrievedAt = new Date().toISOString();

      const offers: FlightOffer[] = parsed.data.map((offer) => {
        const outboundItin = offer.itineraries[0];
        const inboundItin = offer.itineraries[1];
        const outboundSummary = parseAmadeusItinerary(outboundItin, carriers);
        const inboundSummary = inboundItin ? parseAmadeusItinerary(inboundItin, carriers) : null;
        const priceInfo = extractPriceBreakdown(offer);
        const baggageAllowance = extractBaggageSummary(offer);
        const amadeusOfferKey = storeRawOffer(offer, env);

        return {
          id: `amadeus-${offer.id}-${amadeusOfferKey.slice(0, 8)}`,
          amadeusOfferKey,
          airline: outboundSummary.airline,
          airlineCode: outboundSummary.airlineCode,
          flightNumber: outboundSummary.flightNumber,
          origin: outboundSummary.origin || params.origin,
          originCity: AIRPORT_MAP.get(params.origin)?.city ?? params.origin,
          destination: outboundSummary.destination || params.destination,
          destinationCity: AIRPORT_MAP.get(params.destination)?.city ?? params.destination,
          departureDate: params.departureDate,
          returnDate: params.returnDate,
          departureTime: outboundSummary.departureTime,
          arrivalTime: outboundSummary.arrivalTime,
          duration: outboundSummary.duration,
          durationMinutes: outboundSummary.durationMinutes,
          stops: outboundSummary.stops,
          stopAirports: outboundSummary.stopAirports,
          inbound: inboundSummary,
          baggageAllowance,
          cabinClass: params.cabinClass,
          fareAmount: priceInfo.total,
          baseFareAmount: priceInfo.base,
          taxesAndFeesAmount: priceInfo.taxesAndFees,
          currency: (offer.price.currency as CurrencyCode) || params.currency,
          seatsAvailable: offer.numberOfBookableSeats,
          lastTicketingDate: offer.lastTicketingDate,
          priceStatus: 'verified' as const,
          priceSource: 'live' as const,
          provider: 'Amadeus',
          bookingProviderName: `${outboundSummary.airline} Official Website`,
          airlineWebsiteUrl:
            AIRLINE_WEBSITES[outboundSummary.airlineCode]?.url ??
            'https://www.google.com/travel/flights',
          isSampleData: false,
          isCached: false,
          retrievedAt,
          observedAt: retrievedAt,
        };
      });

      const sortedOffers = offers.sort((a, b) => a.fareAmount - b.fareAmount);
      recordApiMetric(
        'amadeus',
        '/v2/shopping/flight-offers',
        response.status,
        latency,
        true,
        `Returned ${sortedOffers.length} live offers (${env})`
      );

      const result: FareSearchResult = {
        offers: sortedOffers,
        provider: 'Amadeus',
        priceSource: 'live',
        isCached: false,
        isSampleData: false,
        retrievedAt,
        observedAt: retrievedAt,
      };
      setCached(cacheKey, result);
      return result;
    } catch (err) {
      if (err instanceof UpstreamApiError) {
        throw err;
      }
      const latency = Date.now() - started;
      const msg = err instanceof Error ? err.message : 'Amadeus network error';
      recordApiMetric('amadeus', '/v2/shopping/flight-offers', 502, latency, false, msg);

      if (!options?.forceRefresh && cached) {
        return {
          ...cached.value,
          offers: cached.value.offers.map((o) => ({
            ...o,
            priceSource: 'cached',
            isCached: true,
            isStale: true,
          })),
          priceSource: 'cached',
          isCached: true,
          isStale: true,
          notice: `Showing cached Amadeus fares from ${cached.storedAt} (${msg}) — these are not live prices.`,
        };
      }
      throw new UpstreamApiError(503, `Amadeus live flight search error: ${msg}`);
    }
  }

  async priceOffer(input: {
    amadeusOfferKey?: string;
    previousFareAmount: number;
    currency: CurrencyCode;
  }): Promise<RevalidatedOfferResponse> {
    if (!this.isConfigured()) {
      throw new UpstreamApiError(
        503,
        'Amadeus API credentials are not configured on the server.'
      );
    }

    const nowIso = new Date().toISOString();
    const env = this.getEnvironment();
    const entry = input.amadeusOfferKey ? rawOfferStore.get(input.amadeusOfferKey) : undefined;

    if (!entry || entry.env !== env || Date.now() > entry.expiresAt) {
      if (input.amadeusOfferKey) rawOfferStore.delete(input.amadeusOfferKey);
      return {
        status: 'expired',
        previousFareAmount: input.previousFareAmount,
        latestFareAmount: null,
        currency: input.currency,
        priceDelta: null,
        priceSource: 'live',
        provider: 'Amadeus',
        retrievedAt: nowIso,
        message:
          'This Amadeus flight offer session has expired. Refresh search results to fetch live pricing.',
        links: [],
      };
    }

    const baseUrl = this.getBaseUrl();
    const started = Date.now();

    try {
      const response = await this.fetchAmadeusWithAuthRetry(
        `${baseUrl}/v1/shopping/flight-offers/pricing`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            data: {
              type: 'flight-offers-pricing',
              flightOffers: [entry.rawOffer],
            },
          }),
        },
        14000,
        1
      );

      const latency = Date.now() - started;

      if (!response.ok) {
        const { code, detail } = await parseAmadeusError(response);
        recordApiMetric(
          'amadeus',
          '/v1/shopping/flight-offers/pricing',
          response.status,
          latency,
          false,
          detail
        );

        if (response.status === 429) {
          throw new UpstreamApiError(
            429,
            `Amadeus rate limit reached while verifying fare (${detail}). Please try again shortly.`
          );
        }
        if (response.status === 401 || response.status === 403) {
          throw new UpstreamApiError(
            401,
            `Amadeus authentication failed during price verification (${detail}).`
          );
        }

        const expiredOrUnavailableCodes = new Set(['4926', '38196', '34651', '10661', '141', '37200']);
        if (
          response.status === 400 ||
          response.status === 404 ||
          response.status === 422 ||
          (code && expiredOrUnavailableCodes.has(code))
        ) {
          const isSeatLoss =
            code === '38196' ||
            code === '34651' ||
            /no seats|sold out|unavailable/i.test(detail);
          return {
            status: isSeatLoss ? 'unavailable' : 'expired',
            previousFareAmount: input.previousFareAmount,
            latestFareAmount: null,
            currency: input.currency,
            priceDelta: null,
            priceSource: 'live',
            provider: 'Amadeus',
            retrievedAt: new Date().toISOString(),
            message: isSeatLoss
              ? `Flight seats are no longer available (${detail}). Refresh search results to see current options.`
              : `This offer is no longer valid (${detail}). Refresh search results to fetch current fares.`,
            links: [],
          };
        }

        throw new UpstreamApiError(503, `Amadeus price verification error: ${detail}`);
      }

      const raw = await response.json();
      const parsed = AmadeusPricingResponseSchema.parse(raw);
      const pricedOffer = parsed.data.flightOffers[0];

      if (!pricedOffer) {
        return {
          status: 'unavailable',
          previousFareAmount: input.previousFareAmount,
          latestFareAmount: null,
          currency: input.currency,
          priceDelta: null,
          priceSource: 'live',
          provider: 'Amadeus',
          retrievedAt: new Date().toISOString(),
          message:
            'Amadeus returned no purchasable itinerary for this flight. Refresh search results to view updated availability.',
          links: [],
        };
      }

      const retrievedAt = new Date().toISOString();
      const priceInfo = extractPriceBreakdown(pricedOffer);
      const latestFareAmount = priceInfo.total;
      const currency = (pricedOffer.price.currency as CurrencyCode) || input.currency;
      const priceDelta = latestFareAmount - input.previousFareAmount;
      const changed = priceDelta !== 0;

      // Refresh stored raw offer with the latest verified offer
      if (input.amadeusOfferKey) {
        rawOfferStore.set(input.amadeusOfferKey, {
          rawOffer: pricedOffer,
          env,
          expiresAt: Date.now() + RAW_OFFER_TTL_MS,
        });
      }

      recordApiMetric(
        'amadeus',
        '/v1/shopping/flight-offers/pricing',
        response.status,
        latency,
        true,
        changed
          ? `Price updated (${input.previousFareAmount} -> ${latestFareAmount} ${currency})`
          : `Price confirmed (${latestFareAmount} ${currency})`
      );

      return {
        status: changed ? 'price_changed' : 'confirmed',
        previousFareAmount: input.previousFareAmount,
        latestFareAmount,
        baseFareAmount: priceInfo.base,
        taxesAndFeesAmount: priceInfo.taxesAndFees,
        seatsAvailable: pricedOffer.numberOfBookableSeats,
        lastTicketingDate: pricedOffer.lastTicketingDate,
        currency,
        priceDelta,
        priceStatus: 'verified',
        priceSource: 'live',
        provider: 'Amadeus',
        retrievedAt,
        message: changed
          ? priceDelta > 0
            ? 'Amadeus verified an updated fare with taxes and fees (price increased since search).'
            : 'Amadeus verified an updated fare with taxes and fees (price dropped since search).'
          : 'Live fare, taxes, and seat availability confirmed via Amadeus Pricing.',
        links: [],
      };
    } catch (err) {
      if (err instanceof UpstreamApiError) {
        throw err;
      }
      const latency = Date.now() - started;
      const msg = err instanceof Error ? err.message : 'Amadeus pricing network error';
      recordApiMetric('amadeus', '/v1/shopping/flight-offers/pricing', 502, latency, false, msg);
      throw new UpstreamApiError(503, `Unable to complete Amadeus price verification: ${msg}`);
    }
  }

  async searchFlexibleDates(
    _origin: string,
    _destination: string,
    _centerDate: string,
    _cabinClass: CabinClass,
    _currency: CurrencyCode
  ): Promise<{ dates: FlexibleDateFare[]; isSampleData: boolean; provider: string }> {
    return { dates: [], isSampleData: false, provider: 'Amadeus' };
  }

  async lookupAirports(query: string): Promise<AirportOption[]> {
    return searchAirportsLocal(query);
  }
}
