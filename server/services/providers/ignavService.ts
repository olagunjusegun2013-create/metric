import { z } from 'zod';
import type {
  AirportOption,
  BookingLinkOption,
  CabinClass,
  CurrencyCode,
  FlexibleDateFare,
  FlightLegSummary,
  FlightOffer,
  FlightSearchParams,
  RevalidatedOfferResponse,
} from '../../../src/types/flight.ts';
import { AIRLINE_WEBSITES, AIRPORT_MAP } from '../../data/airports.ts';
import {
  fetchWithTimeoutAndRetry,
  getCached,
  recordApiMetric,
  setCached,
} from '../cacheAndRateLimit.ts';
import type { FareProviderAdapter, FareSearchOptions, FareSearchResult } from './fareProvider.ts';

export class UpstreamApiError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = 'UpstreamApiError';
    this.statusCode = statusCode;
  }
}

const IgnavSegmentSchema = z.object({
  marketing_carrier_code: z.string().nullable().optional(),
  flight_number: z.string().nullable().optional(),
  operating_carrier_name: z.string().nullable().optional(),
  departure_airport: z.string(),
  departure_time_local: z.string(),
  arrival_airport: z.string(),
  arrival_time_local: z.string(),
  duration_minutes: z.number(),
  aircraft: z.string().nullable().optional(),
});

const IgnavLegSchema = z.object({
  carrier: z.string().nullable().optional(),
  duration_minutes: z.number().nullable().optional(),
  segments: z.array(IgnavSegmentSchema).default([]),
});

const IgnavPriceSchema = z.object({
  amount: z.number(),
  currency: z.string(),
  status: z.enum(['verified', 'unverified']).optional(),
});

const IgnavItinerarySchema = z.object({
  ignav_id: z.string(),
  price: IgnavPriceSchema,
  outbound: IgnavLegSchema,
  inbound: IgnavLegSchema.nullable().optional(),
  cabin_class: z.string().nullable().optional(),
  bags: z
    .object({
      carry_on: z.number().nullable().optional(),
      checked: z.number().nullable().optional(),
    })
    .nullable()
    .optional(),
});

const IgnavFareSearchResponseSchema = z.object({
  origin: z.string(),
  destination: z.string(),
  departure_date: z.string(),
  return_date: z.string().nullable().optional(),
  itineraries: z.array(IgnavItinerarySchema).default([]),
  observed_at: z.string().nullable().optional(),
});

const IgnavCheapestDatesResponseSchema = z.object({
  origin: z.string(),
  destination: z.string(),
  dates: z
    .array(
      z.object({
        departure_date: z.string(),
        return_date: z.string().nullable().optional(),
        price: IgnavPriceSchema.nullable().optional(),
        status: z.enum(['priced', 'no_price']),
      })
    )
    .default([]),
  observed_at: z.string().nullable().optional(),
});

const IgnavBookingLinksResponseSchema = z.object({
  itinerary: z
    .object({
      price: IgnavPriceSchema,
      outbound: IgnavLegSchema,
      inbound: IgnavLegSchema.nullable().optional(),
      cabin_class: z.string().nullable().optional(),
    })
    .optional(),
  booking_options: z
    .array(
      z.object({
        legs: z.array(z.string()).default([]),
        links: z
          .array(
            z.object({
              provider_name: z.string(),
              provider_type: z.enum(['airline', 'third_party']).nullable().optional(),
              specificity: z.enum(['exact_flight', 'search_results']).nullable().optional(),
              fare_name: z.string().nullable().optional(),
              price: IgnavPriceSchema.nullable().optional(),
              url: z.string(),
            })
          )
          .default([]),
      })
    )
    .default([]),
});

const IgnavAirportModelSchema = z.array(
  z.object({
    code: z.string(),
    name: z.string(),
    city: z.string(),
    country: z.string(),
  })
);

function mapCabinToIgnav(cabin: CabinClass): 'economy' | 'premium_economy' | 'business' | 'first' {
  switch (cabin) {
    case 'Premium Economy':
      return 'premium_economy';
    case 'Business':
      return 'business';
    case 'First':
      return 'first';
    default:
      return 'economy';
  }
}

function mapCurrencyToIgnavMarket(currency: CurrencyCode): string {
  switch (currency) {
    case 'NGN':
      return 'NG';
    case 'GBP':
      return 'GB';
    case 'EUR':
      return 'DE';
    case 'KES':
      return 'KE';
    case 'ZAR':
      return 'ZA';
    case 'GHS':
      return 'GH';
    default:
      return 'US';
  }
}

function extractTimeHhMm(localIsoOrTime: string): string {
  if (!localIsoOrTime) return '--:--';
  const tIndex = localIsoOrTime.indexOf('T');
  if (tIndex !== -1 && localIsoOrTime.length >= tIndex + 6) {
    return localIsoOrTime.slice(tIndex + 1, tIndex + 6);
  }
  if (/^\d{2}:\d{2}/.test(localIsoOrTime)) {
    return localIsoOrTime.slice(0, 5);
  }
  return localIsoOrTime;
}

function formatDuration(minutes: number): string {
  const safeMins = Math.max(0, Math.round(minutes));
  const h = Math.floor(safeMins / 60);
  const m = safeMins % 60;
  return `${h}h ${m.toString().padStart(2, '0')}m`;
}

function parseLegSummary(
  leg: z.infer<typeof IgnavLegSchema>,
  fallbackOrigin: string,
  fallbackDestination: string,
  idx: number
): FlightLegSummary {
  const segments = leg.segments;
  const firstSeg = segments[0];
  const lastSeg = segments[segments.length - 1];

  const carrierCode =
    firstSeg?.marketing_carrier_code ||
    leg.carrier?.slice(0, 2).toUpperCase() ||
    'IG';
  const airlineName =
    leg.carrier ||
    firstSeg?.operating_carrier_name ||
    AIRLINE_WEBSITES[carrierCode]?.name ||
    carrierCode;
  const flightNumber = firstSeg?.flight_number
    ? `${carrierCode}${firstSeg.flight_number.replace(new RegExp(`^${carrierCode}`, 'i'), '')}`
    : `${carrierCode}${100 + idx}`;

  const durationMinutes =
    leg.duration_minutes ??
    segments.reduce((acc, s) => acc + (s.duration_minutes || 0), 0);

  const stopAirports = segments
    .slice(0, -1)
    .map((s) => s.arrival_airport)
    .filter(Boolean);

  return {
    airline: airlineName,
    airlineCode: carrierCode,
    flightNumber,
    origin: firstSeg?.departure_airport || fallbackOrigin,
    destination: lastSeg?.arrival_airport || fallbackDestination,
    departureDate: firstSeg?.departure_time_local ? firstSeg.departure_time_local.slice(0, 10) : undefined,
    departureTime: firstSeg ? extractTimeHhMm(firstSeg.departure_time_local) : '--:--',
    arrivalTime: lastSeg ? extractTimeHhMm(lastSeg.arrival_time_local) : '--:--',
    duration: formatDuration(durationMinutes),
    durationMinutes,
    stops: Math.max(0, segments.length - 1),
    stopAirports,
  };
}

async function parseIgnavError(response: Response): Promise<{ code?: string; detail: string }> {
  const errBody = (await response.json().catch(() => ({}))) as {
    error?: { message?: string; code?: string; type?: string };
    detail?: string;
    message?: string;
  };
  const code = errBody?.error?.code;
  const detail =
    errBody?.error?.message || errBody?.detail || errBody?.message || `HTTP ${response.status}`;
  return { code, detail };
}

export interface RevalidateOfferInput {
  ignavId?: string;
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
}

export class IgnavService implements FareProviderAdapter {
  readonly id = 'ignav' as const;
  readonly name = 'Ignav Flight Discovery';

  isConfigured(): boolean {
    return Boolean(process.env.IGNAV_API_KEY && process.env.IGNAV_API_KEY.trim().length > 0);
  }

  private getBaseUrl(): string {
    const configured = process.env.IGNAV_BASE_URL?.trim();
    if (configured && !configured.includes('api.ignav.io')) {
      try {
        const parsed = new URL(configured);
        if (parsed.hostname === 'ignav.com' || parsed.hostname === 'www.ignav.com') {
          return 'https://ignav.com';
        }
        return configured.replace(/\/(api|v1)\/?$/i, '').replace(/\/$/, '');
      } catch {
        // fallback to default Ignav origin
      }
    }
    return 'https://ignav.com';
  }

  async searchFlights(
    params: FlightSearchParams,
    options?: FareSearchOptions
  ): Promise<FareSearchResult> {
    if (!this.isConfigured()) {
      throw new UpstreamApiError(
        503,
        'Live flight discovery API credentials (IGNAV_API_KEY) are not configured on the server.'
      );
    }

    const cacheKey = `ignav:search:${JSON.stringify(params)}`;
    const cached = getCached<FareSearchResult>(cacheKey);

    const baseUrl = this.getBaseUrl();
    const isRoundTrip = params.tripType === 'round-trip' && Boolean(params.returnDate);
    const path = isRoundTrip ? '/api/fares/round-trip' : '/api/fares/one-way';
    const endpoint = `${baseUrl}${path}`;
    const started = Date.now();

    const adults = Math.max(1, Math.min(9, params.adults ?? params.passengers ?? 1));
    const children = Math.max(0, Math.min(8, params.children ?? 0));
    const infants = Math.max(0, Math.min(adults, params.infants ?? 0));

    const requestBody: Record<string, unknown> = {
      origin: params.origin,
      destination: params.destination,
      departure_date: params.departureDate,
      adults,
      cabin_class: mapCabinToIgnav(params.cabinClass),
      market: mapCurrencyToIgnavMarket(params.currency),
    };
    if (children > 0) {
      requestBody.children = children;
    }
    if (infants > 0) {
      requestBody.infants_on_lap = infants;
    }
    if (params.nonStopOnly) {
      requestBody.max_stops = 0;
    }
    if (isRoundTrip && params.returnDate) {
      requestBody.return_date = params.returnDate;
    }

    try {
      const response = await fetchWithTimeoutAndRetry(
        endpoint,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Api-Key': process.env.IGNAV_API_KEY!.trim(),
          },
          body: JSON.stringify(requestBody),
        },
        18000,
        2
      );

      const latency = Date.now() - started;

      if (!response.ok) {
        const { detail } = await parseIgnavError(response);
        const isRateLimit = response.status === 429;
        const msg = isRateLimit
          ? `Flight search rate limit reached (${detail}). Please wait briefly and try again.`
          : `Ignav live flight search responded with ${detail}`;
        recordApiMetric('ignav', path, response.status, latency, false, msg);

        if (!options?.forceRefresh && cached) {
          return {
            ...cached.value,
            offers: cached.value.offers.map((offer) => ({
              ...offer,
              priceSource: 'cached',
              isCached: true,
              isStale: true,
            })),
            priceSource: 'cached',
            isCached: true,
            isStale: true,
            notice: `Live API unavailable (${detail}). Showing previously cached fares from ${cached.storedAt} — these are not real-time prices.`,
          };
        }
        throw new UpstreamApiError(isRateLimit ? 429 : 503, msg);
      }

      const raw = await response.json();
      const parsed = IgnavFareSearchResponseSchema.parse(raw);
      const retrievedAt = new Date().toISOString();
      const observedAt = parsed.observed_at || retrievedAt;

      const offers: FlightOffer[] = parsed.itineraries.map((itin, idx) => {
        const outboundSummary = parseLegSummary(
          itin.outbound,
          parsed.origin || params.origin,
          parsed.destination || params.destination,
          idx
        );
        const inboundSummary = itin.inbound
          ? parseLegSummary(
              itin.inbound,
              parsed.destination || params.destination,
              parsed.origin || params.origin,
              idx
            )
          : null;

        const checkedCount = itin.bags?.checked;
        const carryOnCount = itin.bags?.carry_on;
        const baggageParts: string[] = [];
        if (typeof checkedCount === 'number') baggageParts.push(`${checkedCount} checked`);
        if (typeof carryOnCount === 'number') baggageParts.push(`${carryOnCount} carry-on`);
        const baggageAllowance =
          baggageParts.length > 0 ? baggageParts.join(', ') : 'Check airline fare rules';

        const originAirport = AIRPORT_MAP.get(parsed.origin) || AIRPORT_MAP.get(params.origin);
        const destAirport = AIRPORT_MAP.get(parsed.destination) || AIRPORT_MAP.get(params.destination);
        const airlineSite =
          AIRLINE_WEBSITES[outboundSummary.airlineCode]?.url ??
          'https://www.google.com/travel/flights';

        return {
          id: `ignav-${itin.ignav_id || idx}`,
          ignavId: itin.ignav_id,
          airline: outboundSummary.airline,
          airlineCode: outboundSummary.airlineCode,
          flightNumber: outboundSummary.flightNumber,
          origin: outboundSummary.origin,
          originCity: originAirport?.city ?? params.origin,
          destination: outboundSummary.destination,
          destinationCity: destAirport?.city ?? params.destination,
          departureDate: parsed.departure_date || params.departureDate,
          returnDate: parsed.return_date || params.returnDate,
          departureTime: outboundSummary.departureTime,
          arrivalTime: outboundSummary.arrivalTime,
          duration: outboundSummary.duration,
          durationMinutes: outboundSummary.durationMinutes,
          stops: outboundSummary.stops,
          stopAirports: outboundSummary.stopAirports,
          inbound: inboundSummary,
          baggageAllowance,
          cabinClass: params.cabinClass,
          fareAmount: Math.round(itin.price.amount),
          currency: (itin.price.currency as CurrencyCode) || params.currency,
          priceStatus: itin.price.status,
          priceSource: 'live',
          provider: 'Ignav',
          bookingProviderName: `${outboundSummary.airline} Official Website`,
          airlineWebsiteUrl: airlineSite,
          isSampleData: false,
          isCached: false,
          retrievedAt,
          observedAt,
        };
      });

      recordApiMetric(
        'ignav',
        path,
        response.status,
        latency,
        true,
        `Returned ${offers.length} live offers`
      );
      const result: FareSearchResult = {
        offers,
        provider: 'Ignav',
        priceSource: 'live',
        isCached: false,
        isSampleData: false,
        retrievedAt,
        observedAt,
      };
      setCached(cacheKey, result);
      return result;
    } catch (err) {
      if (err instanceof UpstreamApiError) {
        throw err;
      }
      const latency = Date.now() - started;
      const message = err instanceof Error ? err.message : 'Ignav connection error';
      recordApiMetric('ignav', path, 502, latency, false, message);

      if (!options?.forceRefresh && cached) {
        return {
          ...cached.value,
          offers: cached.value.offers.map((offer) => ({
            ...offer,
            priceSource: 'cached',
            isCached: true,
            isStale: true,
          })),
          priceSource: 'cached',
          isCached: true,
          isStale: true,
          notice: `Live Ignav API unavailable (${message}). Showing cached results from ${cached.storedAt} — these are not live prices.`,
        };
      }
      throw new UpstreamApiError(503, `Ignav Flight Discovery error: ${message}`);
    }
  }

  private mapBookingOptions(
    parsed: z.infer<typeof IgnavBookingLinksResponseSchema>
  ): BookingLinkOption[] {
    const links: BookingLinkOption[] = [];
    for (const option of parsed.booking_options) {
      for (const link of option.links) {
        if (link.url && link.url.startsWith('https://')) {
          links.push({
            providerName: link.provider_name,
            providerType: link.provider_type ?? null,
            specificity: link.specificity ?? null,
            fareName: link.fare_name ?? null,
            priceAmount: link.price?.amount,
            priceCurrency: link.price?.currency,
            priceStatus: link.price?.status,
            url: link.url,
          });
        }
      }
    }
    return links;
  }

  private async fetchLiveBookingLinksRaw(ignavId: string) {
    const baseUrl = this.getBaseUrl();
    const started = Date.now();
    const response = await fetchWithTimeoutAndRetry(
      `${baseUrl}/api/fares/booking-links`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Api-Key': process.env.IGNAV_API_KEY!.trim(),
        },
        body: JSON.stringify({ ignav_id: ignavId }),
      },
      18000,
      1
    );
    const latency = Date.now() - started;
    return { response, latency };
  }

  async revalidateOffer(input: RevalidateOfferInput): Promise<RevalidatedOfferResponse> {
    if (!this.isConfigured()) {
      throw new UpstreamApiError(
        503,
        'Live flight discovery API credentials (IGNAV_API_KEY) are not configured on the server.'
      );
    }

    const retrievedAt = new Date().toISOString();

    if (input.ignavId) {
      const { response, latency } = await this.fetchLiveBookingLinksRaw(input.ignavId);

      if (response.ok) {
        const raw = await response.json();
        const parsed = IgnavBookingLinksResponseSchema.parse(raw);
        const links = this.mapBookingOptions(parsed);
        const pricedLink = links.find((l) => typeof l.priceAmount === 'number');
        const itineraryPrice = parsed.itinerary?.price;

        const latestAmountRaw =
          itineraryPrice?.amount ?? pricedLink?.priceAmount ?? null;
        const latestFareAmount =
          typeof latestAmountRaw === 'number' ? Math.round(latestAmountRaw) : null;
        const priceCurrency =
          (itineraryPrice?.currency as CurrencyCode) ||
          (pricedLink?.priceCurrency as CurrencyCode) ||
          input.currency;
        const priceStatus = itineraryPrice?.status ?? pricedLink?.priceStatus;

        recordApiMetric(
          'ignav',
          '/api/fares/booking-links',
          response.status,
          latency,
          true,
          `Revalidated itinerary (${links.length} booking links)`
        );

        if (latestFareAmount === null) {
          return {
            status: links.length > 0 ? 'confirmed' : 'unavailable',
            previousFareAmount: input.previousFareAmount,
            latestFareAmount: null,
            currency: priceCurrency,
            priceDelta: null,
            priceStatus,
            priceSource: 'live',
            retrievedAt: new Date().toISOString(),
            message:
              links.length > 0
                ? 'Booking providers retrieved. Confirm final fare directly with the selected provider.'
                : 'No live booking links were returned for this flight.',
            links,
          };
        }

        const priceDelta = latestFareAmount - input.previousFareAmount;
        const changed = priceDelta !== 0;

        return {
          status: changed ? 'price_changed' : 'confirmed',
          previousFareAmount: input.previousFareAmount,
          latestFareAmount,
          currency: priceCurrency,
          priceDelta,
          priceStatus,
          priceSource: 'live',
          retrievedAt: new Date().toISOString(),
          message: changed
            ? priceDelta > 0
              ? 'Live airline fare increased since your search.'
              : 'Live airline fare dropped since your search.'
            : 'Live fare confirmed with provider.',
          links,
        };
      }

      const { code, detail } = await parseIgnavError(response);
      recordApiMetric(
        'ignav',
        '/api/fares/booking-links',
        response.status,
        latency,
        false,
        detail
      );

      if (response.status === 429) {
        throw new UpstreamApiError(
          429,
          `Rate limit reached while revalidating fare (${detail}). Please wait briefly and try again.`
        );
      }

      if (response.status !== 404 && response.status !== 400 && !code?.includes('expired')) {
        throw new UpstreamApiError(
          503,
          `Unable to revalidate live offer (${detail}). Please try again.`
        );
      }
    }

    // Offer ID missing or expired (HTTP 404/400): re-query live offers to check if flight still exists
    try {
      const liveSearch = await this.searchFlights(
        {
          origin: input.origin,
          destination: input.destination,
          departureDate: input.departureDate,
          returnDate: input.returnDate,
          tripType: input.tripType,
          passengers: input.passengers,
          adults: input.adults,
          children: input.children,
          infants: input.infants,
          nonStopOnly: input.nonStopOnly,
          cabinClass: input.cabinClass,
          currency: input.currency,
        },
        { forceRefresh: true }
      );

      const matchingOffer = liveSearch.offers.find(
        (offer) =>
          offer.flightNumber.toUpperCase() === input.flightNumber.toUpperCase() &&
          offer.departureTime === input.departureTime
      ) || liveSearch.offers.find(
        (offer) => offer.flightNumber.toUpperCase() === input.flightNumber.toUpperCase()
      );

      if (!matchingOffer) {
        return {
          status: 'expired',
          previousFareAmount: input.previousFareAmount,
          latestFareAmount: null,
          currency: input.currency,
          priceDelta: null,
          priceSource: 'live',
          retrievedAt: new Date().toISOString(),
          message:
            'This flight offer has expired or is no longer available from the carrier. Refresh search results to view current availability.',
          links: [],
        };
      }

      let freshLinks: BookingLinkOption[] = [];
      let latestFareAmount = matchingOffer.fareAmount;
      let priceStatus = matchingOffer.priceStatus;

      if (matchingOffer.ignavId) {
        try {
          const { response: linkRes } = await this.fetchLiveBookingLinksRaw(matchingOffer.ignavId);
          if (linkRes.ok) {
            const parsedLinks = IgnavBookingLinksResponseSchema.parse(await linkRes.json());
            freshLinks = this.mapBookingOptions(parsedLinks);
            if (typeof parsedLinks.itinerary?.price?.amount === 'number') {
              latestFareAmount = Math.round(parsedLinks.itinerary.price.amount);
              priceStatus = parsedLinks.itinerary.price.status;
            }
          }
        } catch {
          // keep matchingOffer fare even if deep link lookup timed out
        }
      }

      const priceDelta = latestFareAmount - input.previousFareAmount;
      return {
        status: priceDelta !== 0 ? 'price_changed' : 'confirmed',
        previousFareAmount: input.previousFareAmount,
        latestFareAmount,
        currency: matchingOffer.currency,
        priceDelta,
        priceStatus,
        priceSource: 'live',
        retrievedAt: new Date().toISOString(),
        updatedIgnavId: matchingOffer.ignavId,
        message:
          priceDelta !== 0
            ? 'Previous offer expired; revalidated against live carrier availability with an updated price.'
            : 'Previous offer reference refreshed; live price confirmed.',
        links: freshLinks,
      };
    } catch (err) {
      if (err instanceof UpstreamApiError && err.statusCode === 429) {
        throw err;
      }
      return {
        status: 'unavailable',
        previousFareAmount: input.previousFareAmount,
        latestFareAmount: null,
        currency: input.currency,
        priceDelta: null,
        priceSource: 'live',
        retrievedAt,
        message:
          err instanceof Error
            ? `Unable to verify current availability (${err.message}).`
            : 'This flight offer is currently unavailable.',
        links: [],
      };
    }
  }

  async searchFlexibleDates(
    origin: string,
    destination: string,
    centerDate: string,
    cabinClass: CabinClass,
    currency: CurrencyCode
  ): Promise<{ dates: FlexibleDateFare[]; isSampleData: boolean; provider: string }> {
    if (!this.isConfigured()) {
      return { dates: [], isSampleData: false, provider: 'Ignav' };
    }

    const base = new Date(`${centerDate}T00:00:00Z`);
    const startObj = new Date(base);
    startObj.setUTCDate(base.getUTCDate() - 3);
    const endObj = new Date(base);
    endObj.setUTCDate(base.getUTCDate() + 3);

    const todayStr = new Date().toISOString().slice(0, 10);
    const rawStart = startObj.toISOString().slice(0, 10);
    const startStr = rawStart < todayStr ? todayStr : rawStart;
    const endStr = endObj.toISOString().slice(0, 10);

    if (startStr > endStr) {
      return { dates: [], isSampleData: false, provider: 'Ignav' };
    }

    const cacheKey = `ignav:cheapest:${origin}:${destination}:${startStr}:${endStr}:${cabinClass}:${currency}`;
    const cached = getCached<{ dates: FlexibleDateFare[]; isSampleData: boolean; provider: string }>(
      cacheKey
    );
    if (cached && !cached.isStale) {
      return cached.value;
    }

    const baseUrl = this.getBaseUrl();
    const started = Date.now();
    try {
      const response = await fetchWithTimeoutAndRetry(
        `${baseUrl}/api/fares/cheapest-dates`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Api-Key': process.env.IGNAV_API_KEY!.trim(),
          },
          body: JSON.stringify({
            origin,
            destination,
            departure_date_range: { start: startStr, end: endStr },
            adults: 1,
            cabin_class: mapCabinToIgnav(cabinClass),
            market: mapCurrencyToIgnavMarket(currency),
          }),
        },
        15000,
        1
      );

      const latency = Date.now() - started;
      if (response.ok) {
        const raw = await response.json();
        const parsed = IgnavCheapestDatesResponseSchema.parse(raw);

        const priced = parsed.dates.filter(
          (d): d is typeof d & { price: { amount: number; currency: string } } =>
            d.status === 'priced' && Boolean(d.price && d.price.amount > 0)
        );

        const minAmount =
          priced.length > 0 ? Math.min(...priced.map((d) => d.price.amount)) : null;

        const dates: FlexibleDateFare[] = priced.map((d) => ({
          date: d.departure_date,
          fareAmount: Math.round(d.price.amount),
          currency: (d.price.currency as CurrencyCode) || currency,
          airline: 'Indicative Calendar Fare',
          stops: 0,
          isCheapest: minAmount !== null && d.price.amount === minAmount,
          isSampleData: false,
          provider: 'Ignav Calendar (Cached)',
        }));

        recordApiMetric(
          'ignav',
          '/api/fares/cheapest-dates',
          response.status,
          latency,
          true,
          `Returned ${dates.length} dates`
        );
        const resObj = { dates, isSampleData: false, provider: 'Ignav Calendar (Cached)' };
        setCached(cacheKey, resObj);
        return resObj;
      }
      recordApiMetric(
        'ignav',
        '/api/fares/cheapest-dates',
        response.status,
        latency,
        false,
        `HTTP ${response.status}`
      );
    } catch (err) {
      const latency = Date.now() - started;
      recordApiMetric(
        'ignav',
        '/api/fares/cheapest-dates',
        502,
        latency,
        false,
        err instanceof Error ? err.message : 'Cheapest dates error'
      );
    }
    return { dates: [], isSampleData: false, provider: 'Ignav' };
  }

  async getBookingLinks(ignavId: string): Promise<BookingLinkOption[]> {
    if (!this.isConfigured() || !ignavId) return [];

    try {
      const { response, latency } = await this.fetchLiveBookingLinksRaw(ignavId);
      if (!response.ok) {
        recordApiMetric(
          'ignav',
          '/api/fares/booking-links',
          response.status,
          latency,
          false,
          `HTTP ${response.status}`
        );
        return [];
      }
      const raw = await response.json();
      const parsed = IgnavBookingLinksResponseSchema.parse(raw);
      const links = this.mapBookingOptions(parsed);
      recordApiMetric(
        'ignav',
        '/api/fares/booking-links',
        response.status,
        latency,
        true,
        `Returned ${links.length} booking links`
      );
      return links;
    } catch (err) {
      recordApiMetric(
        'ignav',
        '/api/fares/booking-links',
        502,
        0,
        false,
        err instanceof Error ? err.message : 'Booking link lookup error'
      );
      return [];
    }
  }

  async lookupAirports(query: string): Promise<AirportOption[]> {
    if (!this.isConfigured() || query.trim().length < 2) return [];
    const baseUrl = this.getBaseUrl();
    try {
      const response = await fetchWithTimeoutAndRetry(
        `${baseUrl}/api/airports?q=${encodeURIComponent(query.trim())}&limit=10`,
        {
          method: 'GET',
          headers: { 'X-Api-Key': process.env.IGNAV_API_KEY!.trim() },
        },
        5000,
        0
      );
      if (!response.ok) return [];
      const raw = await response.json();
      const parsed = IgnavAirportModelSchema.parse(raw);
      return parsed.map((a) => ({
        iata: a.code.toUpperCase(),
        name: a.name,
        city: a.city,
        country: a.country,
        region: AIRPORT_MAP.get(a.code.toUpperCase())?.region ?? 'Europe',
        timezone: AIRPORT_MAP.get(a.code.toUpperCase())?.timezone ?? 'UTC',
      }));
    } catch {
      return [];
    }
  }
}
